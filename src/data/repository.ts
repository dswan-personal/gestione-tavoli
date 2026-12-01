// Unico punto di accesso ai dati per il resto dell'app.
// L'interfaccia `Dati` non dipende da IndexedDB: in futuro si potrà affiancare un'implementazione
// sincronizzata con un database online (es. Supabase) senza toccare pagine e componenti.

import { openDB, type IDBPDatabase } from 'idb';
import { minutiSerata } from '../logic/date';
import {
  erroriImpostazioni,
  erroriPrenotazione,
  erroriSala,
  erroriTavolo,
  erroriTurni,
  erroriUnione,
} from '../logic/validazione';
import { IMPOSTAZIONI_INIZIALI } from './datiIniziali';
import { applicaMigrazioni } from './migrazioni';
import { NOME_DATABASE, VERSIONE_SCHEMA, type SchemaDb } from './schema';
import type { Id, Impostazioni, Prenotazione, Sala, Serata, Tavolo, Unione } from './tipi';

export class ErroreValidazione extends Error {
  constructor(public readonly errori: string[]) {
    super(errori.join(' '));
    this.name = 'ErroreValidazione';
  }
}

/** Campi che l'utente inserisce per una nuova prenotazione. */
export type NuovaPrenotazione = Omit<Prenotazione, 'id' | 'stato' | 'creataIl' | 'modificataIl' | 'arrivatoAlle'> &
  Partial<Pick<Prenotazione, 'stato'>>;

export interface Dati {
  getSale(): Promise<Sala[]>;
  salvaSala(s: Sala): Promise<void>;

  getTavoli(salaId?: Id): Promise<Tavolo[]>;
  salvaTavolo(t: Tavolo): Promise<void>;
  impostaTavoloAttivo(id: Id, attivo: boolean): Promise<void>;

  getUnioni(): Promise<Unione[]>;
  salvaUnione(u: Unione): Promise<void>;
  eliminaUnione(id: Id): Promise<void>;

  /** Prenotazioni di una data, ordinate per orario. */
  getPrenotazioni(data: string): Promise<Prenotazione[]>;
  /** Prenotazioni tra due date incluse (per le statistiche). */
  getPrenotazioniTra(da: string, a: string): Promise<Prenotazione[]>;
  creaPrenotazione(campi: NuovaPrenotazione): Promise<Prenotazione>;
  salvaPrenotazione(p: Prenotazione): Promise<Prenotazione>;
  eliminaPrenotazione(id: Id): Promise<void>;

  /** Turni della serata: quelli salvati per quella data oppure quelli predefiniti. */
  getSerata(data: string): Promise<Serata>;
  salvaSerata(s: Serata): Promise<void>;
  /** Riporta la serata ai turni predefiniti. */
  ripristinaSerata(data: string): Promise<void>;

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
  const tel = p.telefono?.trim();
  const note = p.note?.trim();
  if (tel) out.telefono = tel;
  else delete out.telefono;
  if (note) out.note = note;
  else delete out.note;
  if (out.stato !== 'arrivato') delete out.arrivatoAlle;
  return out;
}

export async function apriDatabase(nome: string = NOME_DATABASE): Promise<IDBPDatabase<SchemaDb>> {
  return openDB<SchemaDb>(nome, VERSIONE_SCHEMA, {
    upgrade(db, vecchiaVersione, nuovaVersione, tx) {
      applicaMigrazioni(db, tx, vecchiaVersione, nuovaVersione ?? VERSIONE_SCHEMA);
    },
    blocking() {
      // Un'altra scheda sta aggiornando lo schema: liberiamo il database.
      // L'avviso di ricaricare la pagina arriva con la fase 6 (aggiornamenti della PWA).
    },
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

    async getUnioni() {
      return db.getAll('unioni');
    },
    async salvaUnione(u) {
      const unione = { ...u, nome: u.nome.trim() };
      verifica(erroriUnione(unione));
      const tx = db.transaction(['unioni', 'tavoli'], 'readwrite');
      for (const id of unione.tavoliIds) {
        if (!(await tx.objectStore('tavoli').get(id))) throw new ErroreValidazione(['Un tavolo dell\'unione non esiste.']);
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
    async salvaPrenotazione(p) {
      const agg = normalizzaPrenotazione({ ...p, modificataIl: new Date().toISOString() });
      verifica(erroriPrenotazione(agg));
      await db.put('prenotazioni', agg);
      return agg;
    },
    async eliminaPrenotazione(id) {
      await db.delete('prenotazioni', id);
    },

    async getSerata(data) {
      const salvata = await db.get('serate', data);
      if (salvata) return salvata;
      const imp = await getImpostazioni();
      return { data, ...imp.turniPredefiniti };
    },
    async salvaSerata(s) {
      verifica(erroriTurni(s));
      await db.put('serate', s);
    },
    async ripristinaSerata(data) {
      await db.delete('serate', data);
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
