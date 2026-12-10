// Unico punto di accesso ai dati per il resto dell'app.
// L'interfaccia `Dati` non dipende da IndexedDB: in futuro si potrà affiancare un'implementazione
// sincronizzata con un database online (es. Supabase) senza toccare pagine e componenti.

import { openDB, type IDBPDatabase } from 'idb';
import { controllaBackup, creaFileBackup, type DatiBackup } from '../logic/backup';
import { minutiSerata } from '../logic/date';
import {
  erroriEliminazione,
  erroriImpostazioni,
  erroriPrenotazione,
  erroriSala,
  erroriSerata,
  erroriTavolo,
  erroriUnione,
} from '../logic/validazione';
import { IMPOSTAZIONI_INIZIALI, PIANTINE_STANDARD } from './datiIniziali';
import { ErroreDatiPiuNuovi, salvaCopia, versioneSalvata } from './copieSicurezza';
import { applicaMigrazioni } from './migrazioni';
import { NOME_DATABASE, VERSIONE_SCHEMA, type SchemaDb } from './schema';
import { sedieSceltePer } from '../logic/sedie';
import { unisci, type DatiSincronia, type Unione as UnioneDati } from '../logic/sincronia';
import {
  chiaveEliminazione,
  VENUTI,
  type DisposizioneSerata,
  type Eliminazione,
  type Id,
  type Impostazioni,
  type Prenotazione,
  type Sala,
  type Serata,
  type Tavolo,
  type Unione,
} from './tipi';

export class ErroreValidazione extends Error {
  constructor(public readonly errori: string[]) {
    super(errori.join(' '));
    this.name = 'ErroreValidazione';
  }
}

/** Campi che l'utente inserisce per una nuova prenotazione. */
export type NuovaPrenotazione = Omit<Prenotazione, 'id' | 'stato' | 'creataIl' | 'modificataIl' | 'arrivatoAlle' | 'andatoViaAlle'> &
  Partial<Pick<Prenotazione, 'stato'>>;

export interface Dati {
  getSale(): Promise<Sala[]>;
  salvaSala(s: Sala): Promise<void>;

  getTavoli(salaId?: Id): Promise<Tavolo[]>;
  salvaTavolo(t: Tavolo): Promise<void>;
  impostaTavoloAttivo(id: Id, attivo: boolean): Promise<void>;
  /**
   * Elimina un tavolo mai usato in una prenotazione e non in un tavolo doppio (altrimenti va disattivato
   * o diviso). Le unioni frequenti che lo contengono vengono eliminate con lui.
   */
  eliminaTavolo(id: Id): Promise<void>;

  /**
   * Riporta una sala alla piantina standard: sala, tavoli e unioni come all'inizio. I tavoli aggiunti a mano
   * si eliminano, o si disattivano se sono già stati usati in una prenotazione. Restituisce quanti tavoli
   * aggiunti sono stati solo disattivati.
   */
  ripristinaPiantina(salaId: Id): Promise<{ disattivati: number }>;

  getUnioni(): Promise<Unione[]>;
  salvaUnione(u: Unione): Promise<void>;
  eliminaUnione(id: Id): Promise<void>;

  /** Prenotazioni di una data, ordinate per orario. */
  getPrenotazioni(data: string): Promise<Prenotazione[]>;
  /** Prenotazioni tra due date incluse (per le statistiche). */
  getPrenotazioniTra(da: string, a: string): Promise<Prenotazione[]>;
  /** Tutte le prenotazioni salvate (per riconoscere i clienti già noti). */
  getTuttePrenotazioni(): Promise<Prenotazione[]>;
  creaPrenotazione(campi: NuovaPrenotazione): Promise<Prenotazione>;
  /** Crea più prenotazioni insieme (importazione dall'agenda): o tutte o nessuna. */
  creaPrenotazioni(elenco: NuovaPrenotazione[]): Promise<Prenotazione[]>;
  salvaPrenotazione(p: Prenotazione): Promise<Prenotazione>;
  eliminaPrenotazione(id: Id): Promise<void>;

  /** Turni della serata: quelli salvati per quella data oppure quelli predefiniti. */
  getSerata(data: string): Promise<Serata>;
  salvaSerata(s: Serata): Promise<void>;
  /** Riporta la serata ai turni predefiniti. */
  ripristinaSerata(data: string): Promise<void>;
  /**
   * Disposizione di una sala solo per la serata (`null` = torna alla piantina di sempre). Le prenotazioni di
   * quella data che usano tavoli non più presenti tornano senza tavolo: restituisce i loro nomi.
   */
  salvaDisposizioneSerata(data: string, salaId: Id, disposizione: DisposizioneSerata | null): Promise<string[]>;
  /** Serate personalizzate tra due date incluse (per il calendario). */
  getSerateTra(da: string, a: string): Promise<Serata[]>;

  /** Prenotazioni, serate ed eliminazioni: quello che si passa a un altro dispositivo. */
  datiDaPassare(): Promise<DatiSincronia>;
  /**
   * Unisce i dati arrivati da un altro dispositivo (già controllati) a quelli di qui, in un'unica scrittura:
   * vince la versione modificata per ultima. Restituisce cosa è cambiato.
   */
  unisciDati(ricevuti: DatiSincronia): Promise<UnioneDati>;

  /** Tutti i dati, per il backup. */
  esporta(): Promise<DatiBackup>;
  /** Sostituisce tutti i dati con quelli di un backup (controllati di nuovo prima di scrivere). */
  importa(dati: DatiBackup): Promise<void>;

  getImpostazioni(): Promise<Impostazioni>;
  salvaImpostazioni(i: Impostazioni): Promise<void>;

  getVersioneSchema(): Promise<number>;
  chiudi(): void;
}

export function nuovoId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Fallback per contesti non sicuri (es. prova da tablet in rete locale via http).
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

function verifica(errori: string[]): void {
  if (errori.length > 0) throw new ErroreValidazione(errori);
}

/** Toglie spazi superflui e i campi facoltativi vuoti: si salva solo ciò che serve. */
function normalizzaPrenotazione(p: Prenotazione): Prenotazione {
  const out: Prenotazione = { ...p, nome: p.nome.trim() };
  if (!p.seggioloni) delete out.seggioloni; // 0 seggioloni = campo assente
  const tel = p.telefono?.trim();
  const note = p.note?.trim();
  if (tel) out.telefono = tel;
  else delete out.telefono;
  if (note) out.note = note;
  else delete out.note;
  // Orario di arrivo solo per chi è venuto; orario in cui se ne sono andati solo per chi è andato via.
  if (!VENUTI.includes(out.stato)) delete out.arrivatoAlle;
  else out.arrivatoAlle ??= new Date().toISOString();
  if (out.stato !== 'andato_via') delete out.andatoViaAlle;
  else out.andatoViaAlle ??= new Date().toISOString();
  if (out.tavoliIds.length > 0 || !out.salaId) delete out.salaId;
  // "Tutta la sera" ha senso solo al 1° turno: chi passa al 2° lo perde.
  if (out.tuttaSera !== true || out.turno !== 1) delete out.tuttaSera;
  // Sedie scelte a mano: valgono solo per i tavoli, le persone e i seggioloni di quando si sono scelte.
  if (out.sedie && !sedieSceltePer(out)) delete out.sedie;
  // Tag: niente elenco vuoto; il motivo solo per chi è da non riprendere.
  if (!out.tag?.length) delete out.tag;
  const motivo = out.motivoBlocco?.trim();
  if (motivo && out.tag?.includes('da-non-riprendere')) out.motivoBlocco = motivo;
  else delete out.motivoBlocco;
  return out;
}

export async function apriDatabase(nome: string = NOME_DATABASE): Promise<IDBPDatabase<SchemaDb>> {
  const salvata = await versioneSalvata(nome);
  // Dati di una versione più nuova dell'app (si è tornati indietro): non si possono aprire.
  if (salvata > VERSIONE_SCHEMA) throw new ErroreDatiPiuNuovi(salvata);
  if (salvata > 0 && salvata < VERSIONE_SCHEMA) {
    // Prima di convertire i dati se ne fa una copia, per poter tornare alla versione precedente dell'app.
    // Se la copia non riesce (es. spazio pieno) l'app si apre lo stesso: meglio che restare bloccati.
    await salvaCopia(nome, salvata).catch((e: unknown) => console.error('Copia di sicurezza non riuscita', e));
  }
  return openDB<SchemaDb>(nome, VERSIONE_SCHEMA, {
    upgrade(db, vecchiaVersione, nuovaVersione, tx) {
      applicaMigrazioni(db, tx, vecchiaVersione, nuovaVersione ?? VERSIONE_SCHEMA);
    },
    blocking(_attuale, _richiesta, evento) {
      // Un'altra scheda (con una versione diversa dell'app) deve cambiare lo schema: si libera il database e si
      // ricarica la pagina, che riparte con i dati aggiornati (o propone la copia, se sono più nuovi di lei).
      (evento.target as IDBDatabase).close();
      if (typeof location !== 'undefined') location.reload();
    },
  }).catch(async (e: unknown) => {
    // Un'altra scheda ha aggiornato i dati proprio adesso.
    if (e instanceof DOMException && e.name === 'VersionError') throw new ErroreDatiPiuNuovi(await versioneSalvata(nome));
    throw e;
  });
}

export async function creaDati(nome?: string): Promise<Dati> {
  const db = await apriDatabase(nome);

  async function getImpostazioni(): Promise<Impostazioni> {
    const rec = await db.get('meta', 'impostazioni');
    return rec?.chiave === 'impostazioni' ? rec.valore : IMPOSTAZIONI_INIZIALI;
  }

  return {
    async getSale() {
      const sale = await db.getAll('sale');
      return sale.sort((a, b) => a.ordine - b.ordine);
    },
    async salvaSala(s) {
      verifica(erroriSala(s));
      await db.put('sale', s);
    },

    async getTavoli(salaId) {
      const tavoli = salaId ? await db.getAllFromIndex('tavoli', 'salaId', salaId) : await db.getAll('tavoli');
      return tavoli.sort((a, b) => a.ordine - b.ordine);
    },
    async salvaTavolo(t) {
      const tavolo = { ...t, nome: t.nome.trim() };
      verifica(erroriTavolo(tavolo));
      await db.put('tavoli', tavolo);
    },
    async impostaTavoloAttivo(id, attivo) {
      const tx = db.transaction('tavoli', 'readwrite');
      const t = await tx.store.get(id);
      if (!t) throw new Error('Tavolo non trovato.');
      await tx.store.put({ ...t, attivo });
      await tx.done;
    },

    async eliminaTavolo(id) {
      const tx = db.transaction(['tavoli', 'unioni', 'prenotazioni'], 'readwrite');
      const [unioni, prenotazioni] = await Promise.all([
        tx.objectStore('unioni').getAll(),
        tx.objectStore('prenotazioni').getAll(),
      ]);
      const sue = unioni.filter((u) => u.tavoliIds.includes(id));
      const doppio = sue.find((u) => u.tipo === 'standard');
      if (doppio) {
        throw new ErroreValidazione([`Il tavolo fa parte del tavolo doppio ${doppio.nome}: prima dividilo.`]);
      }
      if (prenotazioni.some((p) => p.tavoliIds.includes(id))) {
        throw new ErroreValidazione(['Il tavolo è già stato usato in una prenotazione: puoi solo disattivarlo.']);
      }
      // Le unioni frequenti sono solo suggerimenti: spariscono insieme al tavolo.
      for (const u of sue) await tx.objectStore('unioni').delete(u.id);
      await tx.objectStore('tavoli').delete(id);
      await tx.done;
    },

    async ripristinaPiantina(salaId) {
      const standard = PIANTINE_STANDARD[salaId];
      if (!standard) throw new ErroreValidazione(['Questa sala non ha una piantina standard.']);
      const tx = db.transaction(['sale', 'tavoli', 'unioni', 'prenotazioni'], 'readwrite');
      const [tavoliSala, unioni, prenotazioni] = await Promise.all([
        tx.objectStore('tavoli').index('salaId').getAll(salaId),
        tx.objectStore('unioni').getAll(),
        tx.objectStore('prenotazioni').getAll(),
      ]);
      const usati = new Set(prenotazioni.flatMap((p) => p.tavoliIds));
      const standardIds = new Set(standard.tavoli.map((t) => t.id));
      const idsSala = new Set(tavoliSala.map((t) => t.id));
      // Unioni della sala: tutte via, poi quelle standard.
      for (const u of unioni) if (u.tavoliIds.some((id) => idsSala.has(id))) await tx.objectStore('unioni').delete(u.id);
      let disattivati = 0;
      for (const t of tavoliSala) {
        if (standardIds.has(t.id)) continue;
        if (usati.has(t.id)) {
          await tx.objectStore('tavoli').put({ ...t, attivo: false });
          disattivati++;
        } else {
          await tx.objectStore('tavoli').delete(t.id);
        }
      }
      // Un tavolo standard spostato in un'altra sala torna qui.
      const sala = (await tx.objectStore('sale').get(salaId)) ?? standard.sala;
      await tx.objectStore('sale').put({ ...standard.sala, ordine: sala.ordine });
      for (const t of standard.tavoli) await tx.objectStore('tavoli').put(t);
      for (const u of standard.unioni) await tx.objectStore('unioni').put(u);
      await tx.done;
      return { disattivati };
    },

    async getUnioni() {
      return db.getAll('unioni');
    },
    async salvaUnione(u) {
      const unione = { ...u, nome: u.nome.trim() };
      verifica(erroriUnione(unione));
      const tx = db.transaction(['unioni', 'tavoli'], 'readwrite');
      const sale = new Set<string>();
      for (const id of unione.tavoliIds) {
        const t = await tx.objectStore('tavoli').get(id);
        if (!t) throw new ErroreValidazione(['Un tavolo dell\'unione non esiste.']);
        sale.add(t.salaId);
      }
      if (sale.size > 1) throw new ErroreValidazione(['I tavoli di un\'unione devono essere nella stessa sala.']);
      if (unione.tipo === 'standard') {
        const altre = (await tx.objectStore('unioni').getAll()).filter((u) => u.id !== unione.id && u.tipo === 'standard');
        if (altre.some((u) => u.tavoliIds.some((id) => unione.tavoliIds.includes(id)))) {
          throw new ErroreValidazione(['Un tavolo può far parte di un solo tavolo doppio.']);
        }
      }
      await tx.objectStore('unioni').put(unione);
      await tx.done;
    },
    async eliminaUnione(id) {
      await db.delete('unioni', id);
    },

    async getPrenotazioni(data) {
      const lista = await db.getAllFromIndex('prenotazioni', 'data', data);
      return lista.sort((a, b) => minutiSerata(a.ora) - minutiSerata(b.ora) || a.creataIl.localeCompare(b.creataIl));
    },
    async getPrenotazioniTra(da, a) {
      return db.getAllFromIndex('prenotazioni', 'data', IDBKeyRange.bound(da, a));
    },
    async getTuttePrenotazioni() {
      return db.getAll('prenotazioni');
    },
    async creaPrenotazione(campi) {
      const ora = new Date().toISOString();
      const p = normalizzaPrenotazione({
        ...campi,
        id: nuovoId(),
        stato: campi.stato ?? 'in_attesa',
        creataIl: ora,
        modificataIl: ora,
      });
      verifica(erroriPrenotazione(p));
      await db.add('prenotazioni', p);
      return p;
    },
    async creaPrenotazioni(elenco) {
      const ora = new Date().toISOString();
      const nuove = elenco.map((campi) =>
        normalizzaPrenotazione({ ...campi, id: nuovoId(), stato: campi.stato ?? 'in_attesa', creataIl: ora, modificataIl: ora }),
      );
      // Si controlla tutto prima di scrivere; la scrittura è un'unica transazione.
      nuove.forEach((p, i) => {
        const errori = erroriPrenotazione(p);
        if (errori.length > 0) throw new ErroreValidazione(errori.map((e) => `Prenotazione ${i + 1} (${p.nome}): ${e}`));
      });
      const tx = db.transaction('prenotazioni', 'readwrite');
      await Promise.all([...nuove.map((p) => tx.store.add(p)), tx.done]);
      return nuove;
    },
    async salvaPrenotazione(p) {
      const agg = normalizzaPrenotazione({ ...p, modificataIl: new Date().toISOString() });
      verifica(erroriPrenotazione(agg));
      await db.put('prenotazioni', agg);
      return agg;
    },
    async eliminaPrenotazione(id) {
      // Si ricorda l'eliminazione: passando i dati a un altro dispositivo, sparisce anche lì.
      const tx = db.transaction(['prenotazioni', 'eliminazioni'], 'readwrite');
      const p = await tx.objectStore('prenotazioni').get(id);
      if (p) {
        const e: Eliminazione = {
          chiave: chiaveEliminazione('prenotazione', id),
          tipo: 'prenotazione',
          id,
          data: p.data,
          eliminataIl: new Date().toISOString(),
        };
        await tx.objectStore('eliminazioni').put(e);
        await tx.objectStore('prenotazioni').delete(id);
      }
      await tx.done;
    },

    async getSerata(data) {
      const salvata = await db.get('serate', data);
      if (salvata) return salvata;
      const imp = await getImpostazioni();
      return { data, ...imp.turniPredefiniti, salaSottoAperta: false };
    },
    async salvaSerata(s) {
      const agg: Serata = { ...s, modificataIl: new Date().toISOString() };
      verifica(erroriSerata(agg));
      await db.put('serate', agg);
    },
    async ripristinaSerata(data) {
      // I turni tornano quelli predefiniti; la disposizione delle sale di quella sera resta.
      const salvata = await db.get('serate', data);
      const ora = new Date().toISOString();
      if (!salvata?.disposizioni) {
        // Si ricorda: passando i dati, la serata torna come prima anche sull'altro dispositivo.
        const tx = db.transaction(['serate', 'eliminazioni'], 'readwrite');
        const e: Eliminazione = { chiave: chiaveEliminazione('serata', data), tipo: 'serata', id: data, data, eliminataIl: ora };
        await tx.objectStore('eliminazioni').put(e);
        await tx.objectStore('serate').delete(data);
        await tx.done;
        return;
      }
      const imp = await getImpostazioni();
      await db.put('serate', {
        data,
        ...imp.turniPredefiniti,
        salaSottoAperta: false,
        disposizioni: salvata.disposizioni,
        modificataIl: ora,
      });
    },
    async salvaDisposizioneSerata(data, salaId, disposizione) {
      const imp = await getImpostazioni();
      const tx = db.transaction(['serate', 'tavoli', 'prenotazioni'], 'readwrite');
      const serata = (await tx.objectStore('serate').get(data)) ?? { data, ...imp.turniPredefiniti, salaSottoAperta: false };
      const disposizioni = { ...(serata.disposizioni ?? {}) };
      if (disposizione) disposizioni[salaId] = disposizione;
      else delete disposizioni[salaId];
      const nuova: Serata = { ...serata, disposizioni, modificataIl: new Date().toISOString() };
      if (Object.keys(disposizioni).length === 0) delete nuova.disposizioni;
      verifica(erroriSerata(nuova));
      // Tavoli che esistono quella sera: quelli di sempre delle sale non disposte, più quelli delle disposizioni.
      const sempre = await tx.objectStore('tavoli').getAll();
      const esistenti = new Set([
        ...sempre.filter((t) => !nuova.disposizioni?.[t.salaId]).map((t) => t.id),
        ...Object.values(nuova.disposizioni ?? {}).flatMap((d) => d.tavoli.map((t) => t.id)),
      ]);
      const tolte: string[] = [];
      const indice = tx.objectStore('prenotazioni').index('data');
      for (const p of await indice.getAll(data)) {
        if (p.tavoliIds.length > 0 && !p.tavoliIds.every((id) => esistenti.has(id))) {
          await tx.objectStore('prenotazioni').put({ ...p, tavoliIds: [], modificataIl: new Date().toISOString() });
          tolte.push(p.nome);
        }
      }
      await tx.objectStore('serate').put(nuova);
      await tx.done;
      return tolte;
    },
    async getSerateTra(da, a) {
      return db.getAll('serate', IDBKeyRange.bound(da, a));
    },

    async datiDaPassare() {
      const tx = db.transaction(['prenotazioni', 'serate', 'eliminazioni'], 'readonly');
      const [prenotazioni, serate, eliminazioni] = await Promise.all([
        tx.objectStore('prenotazioni').getAll(),
        tx.objectStore('serate').getAll(),
        tx.objectStore('eliminazioni').getAll(),
      ]);
      await tx.done;
      return { prenotazioni, serate, eliminazioni };
    },
    async unisciDati(ricevuti) {
      // Si ricontrolla tutto anche qui: i dati arrivano da fuori.
      ricevuti.prenotazioni.forEach((p) => verifica(erroriPrenotazione(p)));
      ricevuti.serate.forEach((s) => verifica(erroriSerata(s)));
      ricevuti.eliminazioni.forEach((e) => verifica(erroriEliminazione(e)));
      const tx = db.transaction(['prenotazioni', 'serate', 'eliminazioni'], 'readwrite');
      const prenotazioni = tx.objectStore('prenotazioni');
      const serate = tx.objectStore('serate');
      const eliminazioni = tx.objectStore('eliminazioni');
      const [p, s, e] = await Promise.all([prenotazioni.getAll(), serate.getAll(), eliminazioni.getAll()]);
      const esito = unisci({ prenotazioni: p, serate: s, eliminazioni: e }, ricevuti);
      // Le date di modifica restano quelle arrivate: servono a capire, la prossima volta, chi è più recente.
      for (const x of esito.prenotazioniDaSalvare) await prenotazioni.put(normalizzaPrenotazione(x));
      for (const id of esito.prenotazioniDaTogliere) await prenotazioni.delete(id);
      for (const x of esito.serateDaSalvare) await serate.put(x);
      for (const data of esito.serateDaTogliere) await serate.delete(data);
      for (const x of esito.eliminazioniDaSalvare) await eliminazioni.put(x);
      await tx.done;
      return esito;
    },

    async esporta() {
      const tx = db.transaction(['sale', 'tavoli', 'unioni', 'prenotazioni', 'serate', 'meta', 'eliminazioni'], 'readonly');
      const [sale, tavoli, unioni, prenotazioni, serate, imp, eliminazioni] = await Promise.all([
        tx.objectStore('sale').getAll(),
        tx.objectStore('tavoli').getAll(),
        tx.objectStore('unioni').getAll(),
        tx.objectStore('prenotazioni').getAll(),
        tx.objectStore('serate').getAll(),
        tx.objectStore('meta').get('impostazioni'),
        tx.objectStore('eliminazioni').getAll(),
      ]);
      await tx.done;
      const impostazioni = imp?.chiave === 'impostazioni' ? imp.valore : IMPOSTAZIONI_INIZIALI;
      return { sale, tavoli, unioni, prenotazioni, serate, impostazioni, eliminazioni };
    },
    async importa(dati) {
      // Ricontrolla tutto anche qui: l'importazione sostituisce l'intero archivio.
      const esito = controllaBackup(creaFileBackup(dati));
      if (!esito.ok) throw new ErroreValidazione(esito.errori);
      const d = esito.dati;
      const nomi = ['sale', 'tavoli', 'unioni', 'prenotazioni', 'serate', 'meta', 'eliminazioni'] as const;
      const tx = db.transaction([...nomi], 'readwrite');
      await Promise.all([
        tx.objectStore('sale').clear(),
        tx.objectStore('tavoli').clear(),
        tx.objectStore('unioni').clear(),
        tx.objectStore('prenotazioni').clear(),
        tx.objectStore('serate').clear(),
        tx.objectStore('eliminazioni').clear(),
      ]);
      await Promise.all([
        ...d.sale.map((x) => tx.objectStore('sale').put(x)),
        ...d.tavoli.map((x) => tx.objectStore('tavoli').put(x)),
        ...d.unioni.map((x) => tx.objectStore('unioni').put(x)),
        ...d.prenotazioni.map((x) => tx.objectStore('prenotazioni').put(x)),
        ...d.serate.map((x) => tx.objectStore('serate').put(x)),
        ...d.eliminazioni.map((x) => tx.objectStore('eliminazioni').put(x)),
        tx.objectStore('meta').put({ chiave: 'impostazioni', valore: d.impostazioni }),
      ]);
      await tx.done;
    },

    getImpostazioni,
    async salvaImpostazioni(i) {
      verifica(erroriImpostazioni(i));
      await db.put('meta', { chiave: 'impostazioni', valore: i });
    },

    async getVersioneSchema() {
      const rec = await db.get('meta', 'schema');
      return rec?.chiave === 'schema' ? rec.versione : 0;
    },
    chiudi() {
      db.close();
    },
  };
}
