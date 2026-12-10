// Editor della piantina di una sala: sposta, ruota, aggiungi, togli, unisci, dividi.
// Lo stesso editor serve due casi: le modifiche "per sempre" (pagina Tavoli) e quelle solo per una serata
// (pagina Stasera, "Modifica sale"). Cambia solo dove si salvano, tramite `OperazioniPiantina`.

import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getDati, type Id, type Sala, type Tavolo, type TipoUnione, type Unione } from '../data';
import { FILE_NUMERATE, GUIDE_TAVOLI } from '../data/datiIniziali';
import { ErroreValidazione, nuovoId } from '../data/repository';
import type { Prenotazione } from '../data/tipi';
import { nomeCombinazione, occupaTavoli, postiCombinazione } from '../logic/assegnazioneTavoli';
import { copiaPerSerata } from '../logic/disposizione';
import { accostaGruppi, accostaTavoli, accostati, ingombro, modoUnione, riattacca, ruotaBlocco, siSovrappongono, siToccano, tavoliDaSpostareInsieme } from '../logic/piantina';
import { inUnaFila, nomeConNumeri, numeriDelleFile } from '../logic/numerazione';
import { erroriTavolo, erroriUnione } from '../logic/validazione';
import { ContenitorePiantina, Legenda, Piantina, type GruppoTavoli, type Spostamento, type StatoTavolo } from './Piantina';
import { Icona } from './Icone';
import { PulsanteConferma } from './PulsanteConferma';

/** Dove finiscono le modifiche della piantina. */
export interface OperazioniPiantina {
  salvaTavoli(tavoli: Tavolo[]): Promise<void>;
  eliminaTavolo(id: Id): Promise<void>;
  /** Più tavoli insieme (es. un tavolo composto), con le loro unioni. */
  eliminaTavoli(ids: Id[]): Promise<void>;
  salvaUnione(u: Unione): Promise<void>;
  eliminaUnione(id: Id): Promise<void>;
  /**
   * Unione nuova (o rinominata): prima si salvano i tavoli `spostati` (accostati, o con il numero dell'unione),
   * poi l'unione, nuova o aggiornata.
   */
  unisci(u: Unione, spostati: Tavolo[]): Promise<void>;
  /** "Annulla": rimette la sala com'era nella fotografia. */
  ripristina(foto: FotoSala): Promise<void>;
}

/** Com'era una sala prima di una modifica dell'editor, per "Annulla l'ultima modifica". */
export interface FotoSala {
  salaId: Id;
  tavoli: Tavolo[];
  unioni: Unione[];
  /** Solo per la serata: la sala aveva già una disposizione solo per quella sera. */
  disposta: boolean;
}

/** Modifiche annullabili per ogni piantina aperta (chiave: "sempre:sala" o "data:sala"), dalla più vecchia. */
const storiaModifiche = new Map<string, FotoSala[]>();
const MAX_ANNULLA = 30;

/** Dimentica le modifiche annullabili di una piantina (es. dopo "Torna alla piantina di sempre"). */
export function dimenticaModifiche(chiave: string) {
  storiaModifiche.delete(chiave);
}

const stessa = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Modifiche per sempre: vanno nei dati delle sale. */
export const operazioniPerSempre: OperazioniPiantina = {
  async salvaTavoli(tavoli) {
    const d = await getDati();
    for (const t of tavoli) await d.salvaTavolo(t);
  },
  async eliminaTavolo(id) {
    await (await getDati()).eliminaTavolo(id);
  },
  async eliminaTavoli(ids) {
    const d = await getDati();
    // Prima i tavoli doppi che li contengono (un tavolo di un doppio non si elimina), poi i tavoli.
    for (const u of await d.getUnioni()) if (u.tipo === 'standard' && u.tavoliIds.some((id) => ids.includes(id))) await d.eliminaUnione(u.id);
    for (const id of ids) await d.eliminaTavolo(id);
  },
  async salvaUnione(u) {
    await (await getDati()).salvaUnione(u);
  },
  async eliminaUnione(id) {
    await (await getDati()).eliminaUnione(id);
  },
  async unisci(u, spostati) {
    const d = await getDati();
    for (const t of spostati) await d.salvaTavolo(t);
    await d.salvaUnione(u);
  },
  async ripristina(foto) {
    const d = await getDati();
    const ora = await d.getTavoli(foto.salaId);
    const idsFoto = new Set(foto.tavoli.map((t) => t.id));
    const idsSala = new Set([...ora.map((t) => t.id), ...idsFoto]);
    // Prima via le unioni cambiate (un tavolo di un doppio non si toglie), poi i tavoli, poi le unioni di prima.
    const unioniOra = (await d.getUnioni()).filter((u) => u.tavoliIds.some((id) => idsSala.has(id)));
    for (const u of unioniOra) if (!foto.unioni.some((f) => stessa(f, u))) await d.eliminaUnione(u.id);
    for (const t of ora) if (!idsFoto.has(t.id)) await d.eliminaTavolo(t.id);
    for (const t of foto.tavoli) if (!stessa(t, ora.find((o) => o.id === t.id))) await d.salvaTavolo(t);
    for (const u of foto.unioni) if (!unioniOra.some((o) => stessa(o, u))) await d.salvaUnione(u);
  },
};

/**
 * Modifiche solo per una serata: si parte dalla disposizione della sala di quella sera (o da quella di sempre)
 * e si salva la disposizione intera. `tavoli` e `unioni` sono quelli della serata.
 */
export function operazioniSerata(
  data: string,
  salaId: Id,
  tavoli: Tavolo[],
  unioni: Unione[],
  prenotazioni: Prenotazione[],
): OperazioniPiantina {
  const salva = async (d: ReturnType<typeof copiaPerSerata>) => {
    await (await getDati()).salvaDisposizioneSerata(data, salaId, d);
  };
  return {
    async salvaTavoli(nuovi) {
      for (const t of nuovi) {
        const e = erroriTavolo({ ...t, nome: t.nome.trim() });
        if (e.length > 0) throw new ErroreValidazione(e);
      }
      const d = copiaPerSerata(salaId, tavoli, unioni);
      for (const t of nuovi) {
        const i = d.tavoli.findIndex((x) => x.id === t.id);
        const pulito = { ...t, nome: t.nome.trim() };
        if (i >= 0) d.tavoli[i] = pulito;
        else d.tavoli.push(pulito);
      }
      await salva(d);
    },
    async eliminaTavoli(ids) {
      const chi = prenotazioni.filter((p) => occupaTavoli(p) && p.tavoliIds.some((id) => ids.includes(id)));
      if (chi.length > 0) {
        throw new ErroreValidazione([
          `Stasera i tavoli sono di ${chi.map((p) => p.nome).join(', ')}: prima spostala su un altro tavolo.`,
        ]);
      }
      const d = copiaPerSerata(salaId, tavoli, unioni);
      d.tavoli = d.tavoli.filter((t) => !ids.includes(t.id));
      d.unioni = d.unioni.filter((u) => !u.tavoliIds.some((id) => ids.includes(id)));
      await salva(d);
    },
    async eliminaTavolo(id) {
      const chi = prenotazioni.filter((p) => occupaTavoli(p) && p.tavoliIds.includes(id));
      if (chi.length > 0) {
        throw new ErroreValidazione([
          `Stasera il tavolo è di ${chi.map((p) => p.nome).join(', ')}: prima spostala su un altro tavolo.`,
        ]);
      }
      const d = copiaPerSerata(salaId, tavoli, unioni);
      d.tavoli = d.tavoli.filter((t) => t.id !== id);
      d.unioni = d.unioni.filter((u) => !u.tavoliIds.includes(id));
      await salva(d);
    },
    async salvaUnione(u) {
      const unione = { ...u, nome: u.nome.trim() };
      const e = erroriUnione(unione);
      if (e.length > 0) throw new ErroreValidazione(e);
      const d = copiaPerSerata(salaId, tavoli, unioni);
      if (
        unione.tipo === 'standard' &&
        d.unioni.some((x) => x.id !== unione.id && x.tipo === 'standard' && x.tavoliIds.some((id) => unione.tavoliIds.includes(id)))
      ) {
        throw new ErroreValidazione(['Un tavolo può far parte di un solo tavolo doppio.']);
      }
      const i = d.unioni.findIndex((x) => x.id === unione.id);
      if (i >= 0) d.unioni[i] = unione;
      else d.unioni.push(unione);
      await salva(d);
    },
    async eliminaUnione(id) {
      const d = copiaPerSerata(salaId, tavoli, unioni);
      d.unioni = d.unioni.filter((u) => u.id !== id);
      await salva(d);
    },
    async unisci(u, spostati) {
      const unione = { ...u, nome: u.nome.trim() };
      const e = erroriUnione(unione);
      if (e.length > 0) throw new ErroreValidazione(e);
      for (const t of spostati) {
        const et = erroriTavolo(t);
        if (et.length > 0) throw new ErroreValidazione(et);
      }
      // Una copia sola: posizioni (e numeri) dei tavoli e unione si salvano insieme.
      const d = copiaPerSerata(salaId, tavoli, unioni);
      for (const t of spostati) {
        const i = d.tavoli.findIndex((x) => x.id === t.id);
        if (i >= 0) d.tavoli[i] = t;
      }
      const iu = d.unioni.findIndex((x) => x.id === unione.id);
      if (iu >= 0) d.unioni[iu] = unione;
      else d.unioni.push(unione);
      await salva(d);
    },
    async ripristina(foto) {
      // Se prima la sala era come sempre, si toglie la disposizione della serata.
      await (await getDati()).salvaDisposizioneSerata(data, salaId, foto.disposta ? { tavoli: foto.tavoli, unioni: foto.unioni } : null);
    },
  };
}

export type Esegui = (azione: () => Promise<void>) => Promise<boolean>;

interface Props {
  sala: Sala;
  sale: Sala[];
  /** Tavoli e unioni di tutte le sale (servono per numerare i tavoli nuovi). */
  tavoli: Tavolo[];
  unioni: Unione[];
  operazioni: OperazioniPiantina;
  /** Esegue un salvataggio, mostra l'eventuale errore e ricarica i dati. */
  esegui: Esegui;
  errore: string | null;
  /** Le modifiche valgono per sempre (pagina Tavoli) o solo per la serata. */
  perSempre: boolean;
  /** Contenuto in più nel pannello quando nessun tavolo è selezionato (es. ripristino). */
  extra?: ComponentChildren;
  /** Contenuto in cima al pannello che resta anche con dei tavoli selezionati (es. le prenotazioni da sistemare). */
  sempre?: ComponentChildren;
  /**
   * Solo per la serata: tavoli uniti per le prenotazioni del turno. Si vedono attaccati come nella piantina della
   * serata e si spostano insieme; spostandoli, la nuova posizione vale per la serata.
   */
  gruppi?: ReadonlyArray<GruppoTavoli>;
  /** Sopra la piantina, es. la scelta del turno. */
  sopra?: ComponentChildren;
  /** Tavoli selezionati, se li tiene chi usa l'editor (es. "Fine" di Modifica sale chiude prima la selezione). */
  selezionati?: Id[];
  onSelezionati?: (ids: Id[]) => void;
  /** Chiave delle modifiche annullabili: "sempre:<sala>" o "<data>:<sala>". */
  storia: string;
  /** Solo per la serata: la sala ha già una disposizione solo per questa sera. */
  disposta?: boolean;
  /**
   * Solo per la serata: i numeri del turno (con i tavoli uniti per le prenotazioni), gli stessi della Piantina e
   * della lista delle prenotazioni. Senza, i numeri delle file come nella pagina Tavoli.
   */
  numeri?: ReadonlyMap<Id, string>;
  /** Solo per la serata: tavoli già presi nel turno (si vedono "prenotati"). */
  occupati?: ReadonlySet<Id>;
  /** Solo per la serata: tavoli della prenotazione scelta nella lista (si vedono "proposti", tratteggiati). */
  evidenziati?: ReadonlySet<Id>;
}

function numero(v: string): number {
  return v.trim() === '' ? Number.NaN : Number(v);
}

export function EditorPiantina(props: Props) {
  const { sala, sale, tavoli, unioni, operazioni: base, esegui, errore, perSempre, extra, sempre, gruppi, sopra } = props;
  const [selezionatiInterni, setSelezionatiInterni] = useState<Id[]>([]);
  const selezionati = props.selezionati ?? selezionatiInterni;
  const setSelezionati = (agg: Id[] | ((s: Id[]) => Id[])) => {
    const nuovi = typeof agg === 'function' ? agg(selezionati) : agg;
    if (props.onSelezionati) props.onSelezionati(nuovi);
    else setSelezionatiInterni(nuovi);
  };
  const [avviso, setAvviso] = useState<string | null>(null);
  const tavoliSala = tavoli.filter((t) => t.salaId === sala.id);
  const idsSala = new Set(tavoliSala.map((t) => t.id));
  const unioniSala = unioni.filter((u) => u.tavoliIds.every((id) => idsSala.has(id)));
  const sel = selezionati.filter((id) => idsSala.has(id));

  // "Annulla l'ultima modifica": prima di ogni salvataggio riuscito si tiene com'era la sala.
  const [, setGiri] = useState(0);
  const storia = storiaModifiche.get(props.storia) ?? [];
  function ricorda<A extends unknown[]>(azione: (...a: A) => Promise<void>) {
    return async (...a: A) => {
      const prima: FotoSala = {
        salaId: sala.id,
        tavoli: structuredClone(tavoliSala),
        unioni: structuredClone(unioniSala),
        disposta: perSempre || props.disposta === true,
      };
      try {
        await azione(...a);
      } finally {
        // Anche se il salvataggio si ferma a metà, quello che è cambiato si può annullare.
        storiaModifiche.set(props.storia, [...(storiaModifiche.get(props.storia) ?? []), prima].slice(-MAX_ANNULLA));
        setGiri((n) => n + 1);
      }
    };
  }
  const operazioni: OperazioniPiantina = {
    salvaTavoli: ricorda((t: Tavolo[]) => base.salvaTavoli(t)),
    eliminaTavolo: ricorda((id: Id) => base.eliminaTavolo(id)),
    eliminaTavoli: ricorda((ids: Id[]) => base.eliminaTavoli(ids)),
    salvaUnione: ricorda((u: Unione) => base.salvaUnione(u)),
    eliminaUnione: ricorda((id: Id) => base.eliminaUnione(id)),
    unisci: ricorda((u: Unione, sp: Tavolo[]) => base.unisci(u, sp)),
    ripristina: (foto) => base.ripristina(foto),
  };
  async function annulla() {
    const lista = storiaModifiche.get(props.storia) ?? [];
    const prima = lista.at(-1);
    if (!prima) return;
    setAvviso(null);
    if (await esegui(() => base.ripristina(prima))) {
      storiaModifiche.set(props.storia, lista.slice(0, -1));
      setSelezionati([]);
      setGiri((n) => n + 1);
    }
  }
  // Ctrl+Z (o Cmd+Z) fuori dai campi di testo.
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault();
      void annulla();
    };
    document.addEventListener('keydown', tasto);
    return () => document.removeEventListener('keydown', tasto);
  });
  // Tavoli uniti per una prenotazione: attaccati come li vede la serata. Si salvano dove si vedono appena si
  // sposta il gruppo, così le due piantine restano uguali.
  const gruppiSala = (gruppi ?? []).filter((g) => g.ids.every((id) => idsSala.has(id)));
  const { posizioni: attaccate, attaccati } = accostaGruppi(tavoliSala, gruppiSala);
  const tavoliVisti = tavoliSala.map((t) => {
    const a = attaccate.get(t.id);
    return a ? { ...t, ...a } : t;
  });

  /** Tavoli che si muovono (e girano) insieme a `id`: doppi, unioni attaccate e tavoli uniti per una prenotazione. */
  function bloccoDi(id: Id): Id[] {
    const ids = tavoliDaSpostareInsieme(id, tavoliVisti, unioniSala);
    gruppiSala.forEach((g, i) => {
      if (attaccati.has(i) && g.ids.some((x) => ids.includes(x))) for (const x of g.ids) if (!ids.includes(x)) ids.push(x);
    });
    return ids;
  }

  /** Gira di 90° il tavolo e, se è unito ad altri, tutto il blocco: restano attaccati. */
  async function ruota(id: Id) {
    setAvviso(null);
    const ids = bloccoDi(id);
    const blocco = tavoliVisti.filter((t) => ids.includes(t.id));
    const nuovi = ruotaBlocco(blocco, sala);
    const girati = blocco.map((t) => ({ ...t, ...nuovi.find((n) => n.id === t.id)! }));
    const sotto = tavoliVisti.find((t) => !ids.includes(t.id) && girati.some((g) => siSovrappongono(ingombro(g), ingombro(t))));
    if (sotto) {
      setAvviso(`Girati, i tavoli finirebbero sopra il ${sotto.nome}: prima spostali in uno spazio più largo.`);
      return;
    }
    const daSalvare = nuovi.map((n) => ({ ...tavoliSala.find((t) => t.id === n.id)!, x: n.x, y: n.y, rotazione: n.rotazione }));
    await esegui(() => operazioni.salvaTavoli(daSalvare));
  }

  /** Riattacca i tavoli uniti tutti dal lato corto o tutti dal lato lungo, senza staccarli a mano. */
  async function cambiaLato(ids: Id[], modo: 'per-lungo' | 'quadrato') {
    setAvviso(null);
    const blocco = tavoliVisti.filter((t) => ids.includes(t.id));
    const nuovi = riattacca(blocco, modo, sala);
    if (!nuovi) return;
    const dopo = blocco.map((t) => ({ ...t, ...nuovi.find((n) => n.id === t.id)! }));
    const sotto = tavoliVisti.find((t) => !ids.includes(t.id) && dopo.some((g) => siSovrappongono(ingombro(g), ingombro(t))));
    if (sotto) {
      setAvviso(`Così i tavoli finirebbero sopra il ${sotto.nome}: prima spostali in uno spazio più largo.`);
      return;
    }
    const daSalvare = nuovi.map((n) => ({ ...tavoliSala.find((t) => t.id === n.id)!, x: n.x, y: n.y, rotazione: n.rotazione }));
    await esegui(() => operazioni.salvaTavoli(daSalvare));
  }

  const stati = new Map<Id, StatoTavolo>();
  for (const t of tavoliSala)
    stati.set(
      t.id,
      !t.attivo
        ? 'inattivo'
        : sel.includes(t.id)
          ? 'selezionato'
          : props.evidenziati?.has(t.id)
            ? 'proposto'
            : props.occupati?.has(t.id)
              ? 'prenotato'
              : 'libero',
    );

  /**
   * Toccare un tavolo unito ad altri (doppio, unione attaccata, tavoli di una prenotazione) seleziona tutto il
   * blocco: è un tavolo solo. Toccarlo di nuovo lo toglie dalla selezione; toccarne un altro lo aggiunge, per unirli.
   */
  function tocca(id: Id) {
    const blocco = bloccoDi(id);
    setSelezionati((s) =>
      blocco.every((x) => s.includes(x)) ? s.filter((x) => !blocco.includes(x)) : [...s.filter((x) => !blocco.includes(x)), ...blocco],
    );
  }

  const numeri = props.numeri ?? numeriDelleFile(tavoli, [], FILE_NUMERATE);
  /** Il numero di un blocco di tavoli uniti, uno solo: quello dei camerieri, o il nome dell'unione, o il primo. */
  function numeroDelBlocco(ids: Id[]): string {
    const membri = tavoliSala.filter((t) => ids.includes(t.id)).sort((a, b) => a.ordine - b.ordine);
    const daFila = nomeConNumeri(ids, numeri, '');
    if (daFila) return daFila;
    const esatta = unioniSala.find((u) => u.tavoliIds.length === ids.length && u.tavoliIds.every((x) => ids.includes(x)));
    if (esatta) return esatta.nome;
    const primo = membri[0];
    return primo ? (numeri.get(primo.id) ?? primo.nome) : '';
  }

  async function sposta(sp: Spostamento[]) {
    const mossi = sp
      .map(({ id, x, y }) => {
        const t = tavoliSala.find((v) => v.id === id);
        return t ? { ...t, x, y } : undefined;
      })
      .filter((t): t is Tavolo => t !== undefined);
    await esegui(() => operazioni.salvaTavoli(mossi));
  }

  async function aggiungiTavolo() {
    const numeri = tavoli.map((t) => Number.parseInt(t.nome, 10)).filter(Number.isFinite);
    const nuovo: Tavolo = {
      id: nuovoId(),
      salaId: sala.id,
      nome: String((numeri.length ? Math.max(...numeri) : 0) + 1),
      ordine: Math.max(0, ...tavoli.map((t) => t.ordine)) + 1,
      x: Math.round(sala.larghezza / 2 - 35),
      y: Math.round(sala.altezza / 2 - 35),
      larghezza: 70,
      altezza: 70,
      rotazione: 0,
      postiMax: 3,
      postiIdeali: 2,
      sedute: [],
      attivo: true,
      unibile: true,
    };
    if (await esegui(() => operazioni.salvaTavoli([nuovo]))) setSelezionati([nuovo.id]);
  }

  const unoSolo = sel.length === 1 ? tavoliSala.find((t) => t.id === sel[0]) : undefined;
  // Selezionato esattamente un blocco di tavoli uniti: si mostra come un tavolo solo.
  const bloccoScelto = sel.length > 1 && bloccoDi(sel[0]!).length === sel.length && bloccoDi(sel[0]!).every((x) => sel.includes(x));
  const membriBlocco = bloccoScelto ? tavoliSala.filter((t) => sel.includes(t.id)).sort((a, b) => a.ordine - b.ordine) : [];
  const unioniBlocco = bloccoScelto ? unioniSala.filter((u) => u.tavoliIds.every((x) => sel.includes(x))) : [];
  const postiBlocco = bloccoScelto ? postiCombinazione(sel, tavoliSala, unioniSala, sale) : undefined;
  // Come sono attaccati ora i tavoli del blocco (solo rettangolari e accostati): per offrire l'altro lato.
  const vistiBlocco = tavoliVisti.filter((t) => sel.includes(t.id));
  const latiBlocco: ReadonlyArray<'per-lungo' | 'quadrato'> =
    bloccoScelto && accostati(vistiBlocco) && riattacca(vistiBlocco, 'per-lungo', sala)
      ? modoUnione(vistiBlocco) === 'per-lungo'
        ? ['quadrato']
        : modoUnione(vistiBlocco) === 'quadrato'
          ? ['per-lungo']
          : ['per-lungo', 'quadrato']
      : [];
  const unioniDelTavolo = unoSolo ? unioniSala.filter((u) => u.tavoliIds.includes(unoSolo.id)) : [];
  const nonAttivi = tavoliSala.some((t) => !t.attivo);

  return (
    <div class={`layout-piantina editor-piantina${props.occupati ? ' editor-piantina--turno' : ''}`}>
      <div class="editor-piantina__piantina">
        {sopra}
        <p class="suggerimento">
          Trascina i tavoli per spostarli (i tavoli uniti e attaccati si spostano insieme
          {gruppiSala.length > 0 ? ', anche quelli uniti per una prenotazione' : ''}). Tocca per selezionare; con due o più
          tavoli selezionati puoi unirli.
        </p>
        <ContenitorePiantina>
          <Piantina
            sala={sala}
            tavoli={tavoliVisti}
            unioni={unioniSala}
            gruppi={gruppiSala}
            stati={stati}
            nomiFisici
            numeri={numeri}
            modifica
            guide={GUIDE_TAVOLI[sala.id]}
            onTocca={tocca}
            onToccaFuori={() => setSelezionati([])}
            onSposta={(sp) => {
              setAvviso(null);
              void sposta(sp);
            }}
            onSovrapposto={(altro) => setAvviso(`Il tavolo finirebbe sopra il ${altro}: lo puoi attaccare, ma non sovrapporre.`)}
            etichetta={`Modifica la piantina: ${sala.nome}`}
          />
        </ContenitorePiantina>
        <Legenda
          stati={[
            ...(props.occupati ? (['libero', 'prenotato'] as const) : []),
            ...(props.evidenziati && props.evidenziati.size > 0 ? (['proposto'] as const) : []),
            'selezionato',
            ...(nonAttivi ? (['inattivo'] as const) : []),
          ]}
        />
      </div>

      <aside class="pannello" aria-live="polite">
        <div class="azioni">
          <button type="button" onClick={() => void annulla()} disabled={storia.length === 0}>
            <Icona nome="annulla" dimensione={20} />
            Annulla l’ultima modifica
          </button>
        </div>
        {sempre}
        {avviso && (
          <p class="avviso-errore" role="alert">
            {avviso}
          </p>
        )}
        {errore && (
          <p class="avviso-errore" role="alert">
            {errore}
          </p>
        )}
        {sel.length === 0 && (
          <>
            <p class="sottotitolo">Seleziona un tavolo per modificarlo.</p>
            <div class="azioni">
              <button type="button" onClick={() => void aggiungiTavolo()}>
                Aggiungi tavolo
              </button>
            </div>
            {extra}
          </>
        )}
        {unoSolo && (
          <>
            <ModificaTavolo
              key={unoSolo.id}
              tavolo={unoSolo}
              unioni={unioniDelTavolo}
              operazioni={operazioni}
              esegui={esegui}
              perSempre={perSempre}
              insieme={bloccoDi(unoSolo.id).length}
              inFila={inUnaFila(unoSolo.id, FILE_NUMERATE)}
              onRuota={() => void ruota(unoSolo.id)}
              onEliminato={() => setSelezionati([])}
            />
            {unioniDelTavolo.map((u) => (
              <ModificaUnione key={u.id} unione={u} tavoli={tavoliSala} operazioni={operazioni} esegui={esegui} perSempre={perSempre} />
            ))}
          </>
        )}
        {bloccoScelto && postiBlocco && (
          <>
            <ModificaComposto
              key={sel.join('|')}
              membri={membriBlocco}
              numero={numeroDelBlocco(sel)}
              unione={unioniBlocco.find((u) => u.tavoliIds.length === sel.length)}
              posti={postiBlocco}
              inFila={sel.every((id) => inUnaFila(id, FILE_NUMERATE))}
              operazioni={operazioni}
              esegui={esegui}
              perSempre={perSempre}
              onRuota={() => void ruota(sel[0]!)}
              lati={latiBlocco}
              onLato={(modo) => void cambiaLato(sel, modo)}
              onUnoSolo={(id) => setSelezionati([id])}
              onEliminato={() => setSelezionati([])}
            />
            {unioniBlocco
              .filter((u) => u.tavoliIds.length !== sel.length)
              .map((u) => (
                <ModificaUnione key={u.id} unione={u} tavoli={tavoliSala} operazioni={operazioni} esegui={esegui} perSempre={perSempre} interna />
              ))}
          </>
        )}
        {sel.length >= 2 && !bloccoScelto && (
          <NuovaUnione
            key={sel.join('|')}
            ids={sel}
            tavoli={tavoliSala}
            unioni={unioniSala}
            sale={sale}
            operazioni={operazioni}
            esegui={esegui}
            numeri={numeri}
            onCreata={() => setSelezionati([])}
          />
        )}
      </aside>
    </div>
  );
}

function ModificaTavolo({
  tavolo,
  unioni,
  operazioni,
  esegui,
  perSempre,
  insieme,
  inFila,
  onRuota,
  onEliminato,
}: {
  tavolo: Tavolo;
  unioni: Unione[];
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  perSempre: boolean;
  /** Quanti tavoli girano insieme a questo (lui compreso). */
  insieme: number;
  /** Il tavolo è in una fila numerata dai camerieri (colonna centrale, sala tavoloni). */
  inFila: boolean;
  onRuota: () => void;
  onEliminato: () => void;
}) {
  const frequenti = unioni.filter((u) => u.tipo === 'frequente').map((u) => u.nome);
  const [nome, setNome] = useState(tavolo.nome);
  const [ideali, setIdeali] = useState(String(tavolo.postiIdeali));
  const [max, setMax] = useState(String(tavolo.postiMax));
  const [unibile, setUnibile] = useState(tavolo.unibile);
  const [fisso, setFisso] = useState(tavolo.nomeAMano === true);

  const salva = (agg: Partial<Tavolo>) => esegui(() => operazioni.salvaTavoli([{ ...tavolo, ...agg }]));

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        const { nomeAMano: _, ...resto } = tavolo;
        const nuovo: Tavolo = { ...resto, nome, postiIdeali: numero(ideali), postiMax: numero(max), unibile };
        void esegui(() => operazioni.salvaTavoli([inFila && fisso ? { ...nuovo, nomeAMano: true } : nuovo]));
      }}
    >
      <h2>Tavolo {tavolo.nome}</h2>
      <label class="campo">
        <span>Nome</span>
        <input
          value={nome}
          maxLength={20}
          required
          onInput={(e) => {
            const v = e.currentTarget.value;
            setNome(v);
            if (v.trim() !== tavolo.nome) setFisso(true);
          }}
        />
      </label>
      {/* Numero fisso e "unibile" sono regole della piantina di sempre: nella serata non si mostrano (restano come sono). */}
      {inFila && perSempre && (
        <label class="campo-spunta">
          <input type="checkbox" checked={fisso} onChange={(e) => setFisso(e.currentTarget.checked)} />
          <span>Numero fisso: non scala quando si uniscono altri tavoli</span>
        </label>
      )}
      <div class="riga-campi">
        <label class="campo">
          <span>Posti ideali</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
        </label>
        <label class="campo">
          <span>Posti massimi</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
        </label>
      </div>
      {perSempre && (
      <label class="campo-spunta">
          <input type="checkbox" checked={unibile} onChange={(e) => setUnibile(e.currentTarget.checked)} />
          <span>Unibile in automatico ai tavoli vicini (tavoli centrali)</span>
        </label>
      )}
      <div class="azioni">
        <button type="submit" class="primario">
          Salva
        </button>
        <button type="button" onClick={onRuota}>
          {insieme > 1 ? `Ruota i ${insieme} tavoli uniti` : 'Ruota'}
        </button>
        <button type="button" onClick={() => void salva({ attivo: !tavolo.attivo })}>
          {tavolo.attivo ? 'Disattiva' : 'Riattiva'}
        </button>
        <PulsanteConferma
          etichetta={perSempre ? 'Elimina' : 'Togli per questa sera'}
          domanda={`${perSempre ? 'Eliminare' : 'Togliere per questa serata'} il tavolo ${tavolo.nome}?${
            frequenti.length ? ` ${perSempre ? 'Verrà eliminata' : 'Si toglie'} anche l'unione ${frequenti.join(', ')}.` : ''
          }`}
          conferma={perSempre ? 'Sì, elimina' : 'Sì, togli'}
          onConferma={() => void esegui(() => operazioni.eliminaTavolo(tavolo.id)).then((ok) => ok && onEliminato())}
        />
      </div>
    </form>
  );
}

/**
 * Scheda di un tavolo composto (tavoli uniti e attaccati): tutto quello che si fa a un tavolo solo, per il blocco.
 * Il numero è uno solo: nelle file diventa il numero fisso di tutti i tavoli; altrimenti è il nome dell'unione.
 */
function ModificaComposto(p: {
  membri: Tavolo[];
  numero: string;
  /** L'unione che li tiene insieme, se c'è (doppio o unione salvata con proprio questi tavoli). */
  unione: Unione | undefined;
  posti: { ideali: number; max: number };
  inFila: boolean;
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  perSempre: boolean;
  onRuota: () => void;
  /** Lati da cui si possono riattaccare i tavoli (quello che non hanno adesso; tutti e due se sono mezzo e mezzo). */
  lati: ReadonlyArray<'per-lungo' | 'quadrato'>;
  onLato: (modo: 'per-lungo' | 'quadrato') => void;
  onUnoSolo: (id: Id) => void;
  onEliminato: () => void;
}) {
  const { membri, unione } = p;
  const [nome, setNome] = useState(p.numero);
  const [fisso, setFisso] = useState(membri.every((t) => t.nomeAMano === true));
  const [ideali, setIdeali] = useState(String(p.posti.ideali));
  const [max, setMax] = useState(String(p.posti.max));
  const [unibile, setUnibile] = useState(membri.every((t) => t.unibile));
  const [divisibile, setDivisibile] = useState(unione?.divisibile ?? true);
  const tuttiAttivi = membri.every((t) => t.attivo);
  const quando = p.perSempre ? 'per sempre' : 'per questa serata';

  function salva() {
    const nuovoNome = nome.trim();
    const rinominato = nuovoNome !== p.numero;
    // Il numero va sui tavoli nelle file (anche quando si fissa quello di adesso) o quando non c'è un'unione che
    // lo porti; nelle file "numero fisso" decide se scala o no.
    const tuttiFissi = membri.every((t) => t.nomeAMano === true);
    const suiTavoli = (rinominato && (p.inFila || !unione)) || (p.inFila && fisso && !tuttiFissi);
    const aggiornati = membri.map((t): Tavolo => {
      const { nomeAMano: _, ...resto } = t;
      const base: Tavolo = { ...resto, unibile, nome: suiTavoli ? nuovoNome : t.nome };
      return p.inFila && fisso ? { ...base, nomeAMano: true } : base;
    });
    if (unione) {
      const aggiornata: Unione = {
        ...unione,
        nome: rinominato ? nuovoNome : unione.nome,
        postiIdeali: numero(ideali),
        postiMax: numero(max),
        divisibile,
      };
      void p.esegui(() => p.operazioni.unisci(aggiornata, aggiornati));
    } else void p.esegui(() => p.operazioni.salvaTavoli(aggiornati));
  }

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        salva();
      }}
    >
      <h2>Tavolo {p.numero}</h2>
      <p class="sottotitolo">
        {membri.length} tavoli uniti{unione?.tipo === 'standard' ? ' (tavolo doppio)' : ''}: {membri.map((t) => t.nome).join(', ')}
      </p>
      <label class="campo">
        <span>Numero</span>
        <input
          value={nome}
          maxLength={20}
          required
          onInput={(e) => {
            const v = e.currentTarget.value;
            setNome(v);
            if (v.trim() !== p.numero) setFisso(true);
          }}
        />
      </label>
      {/* Numero fisso, "unibile" e "divisibile" sono regole della piantina di sempre: nella serata non si mostrano. */}
      {p.inFila && p.perSempre && (
        <label class="campo-spunta">
          <input type="checkbox" checked={fisso} onChange={(e) => setFisso(e.currentTarget.checked)} />
          <span>Numero fisso: non scala quando si uniscono altri tavoli</span>
        </label>
      )}
      {unione ? (
        <div class="riga-campi">
          <label class="campo">
            <span>Posti ideali</span>
            <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
          </label>
          <label class="campo">
            <span>Posti massimi</span>
            <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
          </label>
        </div>
      ) : (
        <p class="sottotitolo">
          Posti: {p.posti.ideali === p.posti.max ? p.posti.max : `${p.posti.ideali}–${p.posti.max}`} (dai tavoli uniti)
        </p>
      )}
      {p.perSempre && (
      <label class="campo-spunta">
          <input type="checkbox" checked={unibile} onChange={(e) => setUnibile(e.currentTarget.checked)} />
          <span>Unibile in automatico ai tavoli vicini (tavoli centrali)</span>
        </label>
      )}
      {unione && p.perSempre && (
        <label class="campo-spunta">
          <input type="checkbox" checked={divisibile} onChange={(e) => setDivisibile(e.currentTarget.checked)} />
          <span>Il suggerimento può usarne una parte sola (come ripiego)</span>
        </label>
      )}
      <div class="azioni">
        <button type="submit" class="primario">
          Salva
        </button>
        <button type="button" onClick={p.onRuota}>
          Ruota i {membri.length} tavoli uniti
        </button>
        {p.lati.map((modo) => (
          <button key={modo} type="button" onClick={() => p.onLato(modo)}>
            {modo === 'quadrato' ? 'Attacca dal lato lungo' : 'Attacca dal lato corto'}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void p.esegui(() => p.operazioni.salvaTavoli(membri.map((t) => ({ ...t, attivo: !tuttiAttivi }))))}
        >
          {tuttiAttivi ? 'Disattiva' : 'Riattiva'}
        </button>
        {unione && (
          <PulsanteConferma
            etichetta={unione.tipo === 'standard' ? 'Dividi' : 'Separa i tavoli'}
            domanda={`Separare ${quando} il tavolo ${p.numero}? I tavoli diventeranno indipendenti.`}
            conferma="Sì, separa"
            onConferma={() => void p.esegui(() => p.operazioni.eliminaUnione(unione.id))}
          />
        )}
        <PulsanteConferma
          etichetta={p.perSempre ? 'Elimina' : 'Togli per questa sera'}
          domanda={`${p.perSempre ? 'Eliminare' : 'Togliere per questa serata'} il tavolo ${p.numero} (${membri.length} tavoli)?`}
          conferma={p.perSempre ? 'Sì, elimina' : 'Sì, togli'}
          onConferma={() => void p.esegui(() => p.operazioni.eliminaTavoli(membri.map((t) => t.id))).then((ok) => ok && p.onEliminato())}
        />
      </div>
      <p class="sottotitolo">Modifica un tavolo solo:</p>
      <div class="azioni">
        {membri.map((t, i) => (
          <button key={t.id} type="button" onClick={() => p.onUnoSolo(t.id)}>
            {/* Con lo stesso numero (es. dopo averlo dato al composto) si distinguono dall'ordine. */}
            {membri.filter((x) => x.nome === t.nome).length > 1 ? `${t.nome} (${i + 1}°)` : t.nome}
          </button>
        ))}
      </div>
    </form>
  );
}

function ModificaUnione({
  unione,
  tavoli,
  operazioni,
  esegui,
  perSempre,
  interna = false,
}: {
  unione: Unione;
  tavoli: Tavolo[];
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  perSempre: boolean;
  /** Dentro la scheda del tavolo composto: il titolo dice solo che è l'unione. */
  interna?: boolean;
}) {
  const [nome, setNome] = useState(unione.nome);
  const [ideali, setIdeali] = useState(String(unione.postiIdeali));
  const [max, setMax] = useState(String(unione.postiMax));
  const [divisibile, setDivisibile] = useState(unione.divisibile);
  const membri = tavoli.filter((t) => unione.tavoliIds.includes(t.id));
  const nomiTavoli = membri.map((t) => t.nome).join(', ');
  const quando = perSempre ? 'per sempre' : 'per questa serata';
  // Tavoli attaccati di una fila numerata: il nome dell'unione è anche il loro numero per i camerieri.
  const numeraTavoli =
    membri.length === unione.tavoliIds.length && membri.every((t) => inUnaFila(t.id, FILE_NUMERATE)) && attaccati(membri);

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        const aggiornata = { ...unione, nome, postiIdeali: numero(ideali), postiMax: numero(max), divisibile };
        if (numeraTavoli && nome.trim() !== unione.nome) {
          const numerati = membri.map((t): Tavolo => ({ ...t, nome: nome.trim(), nomeAMano: true }));
          void esegui(() => operazioni.unisci(aggiornata, numerati));
        } else void esegui(() => operazioni.salvaUnione(aggiornata));
      }}
    >
      {interna ? (
        <h3>{unione.tipo === 'standard' ? 'Tavolo doppio' : 'Unione'}: nome, posti e divisione</h3>
      ) : (
        <h2>
          {unione.tipo === 'standard' ? 'Tavolo doppio' : 'Unione'} {unione.nome}
        </h2>
      )}
      <p class="sottotitolo">Tavoli fisici: {nomiTavoli}</p>
      <label class="campo">
        <span>Nome</span>
        <input value={nome} maxLength={20} required onInput={(e) => setNome(e.currentTarget.value)} />
      </label>
      {numeraTavoli && <p class="sottotitolo">Cambiando il nome, diventa il numero di questi tavoli (fisso).</p>}
      <div class="riga-campi">
        <label class="campo">
          <span>Posti ideali</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
        </label>
        <label class="campo">
          <span>Posti massimi</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
        </label>
      </div>
      <label class="campo-spunta">
        <input type="checkbox" checked={divisibile} onChange={(e) => setDivisibile(e.currentTarget.checked)} />
        <span>Il suggerimento può usarne una parte sola (come ripiego)</span>
      </label>
      <div class="azioni">
        <button type="submit" class="primario">
          Salva
        </button>
        <PulsanteConferma
          etichetta={unione.tipo === 'standard' ? 'Dividi' : 'Elimina unione'}
          domanda={
            unione.tipo === 'standard'
              ? `Dividere ${quando} il tavolo ${unione.nome}? I due tavoli diventeranno indipendenti.`
              : `Eliminare ${quando} l'unione ${unione.nome}?`
          }
          conferma={unione.tipo === 'standard' ? 'Sì, dividi' : 'Sì, elimina'}
          onConferma={() => void esegui(() => operazioni.eliminaUnione(unione.id))}
        />
      </div>
    </form>
  );
}

function NuovaUnione(p: {
  ids: Id[];
  tavoli: Tavolo[];
  unioni: Unione[];
  sale: Sala[];
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  /** Numeri dei camerieri (file numerate). */
  numeri: ReadonlyMap<Id, string>;
  onCreata: () => void;
}) {
  // Unione nuova: nessuna unione salvata con questi tavoli, quindi si usano le regole della sala.
  const posti = postiCombinazione(p.ids, p.tavoli, [], p.sale);
  // Il tavolo composto si chiama con un numero solo: quello del primo tavolo (nell'ordine dei camerieri).
  const primo = p.tavoli.filter((t) => p.ids.includes(t.id)).sort((a, b) => a.ordine - b.ordine)[0];
  const nomeDiPartenza = (primo ? (p.numeri.get(primo.id) ?? primo.nome) : nomeCombinazione(p.ids, p.tavoli, p.unioni)).slice(0, 20);
  const [nome, setNome] = useState(nomeDiPartenza);
  // Nella fila numerata un nome scelto a mano diventa anche il numero dei tavoli (che si accostano).
  const numeraTavoli = p.ids.every((id) => inUnaFila(id, FILE_NUMERATE));
  const [tipo, setTipo] = useState<TipoUnione>('frequente');
  const [ideali, setIdeali] = useState(String(posti.ideali));
  const [max, setMax] = useState(String(posti.max));

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        const u: Unione = {
          id: nuovoId(),
          nome,
          tipo,
          tavoliIds: p.ids,
          postiIdeali: numero(ideali),
          postiMax: numero(max),
          divisibile: true,
        };
        // I tavoli si accostano da soli, come in sala.
        const scelti = p.tavoli.filter((t) => p.ids.includes(t.id));
        const numeroUnione = numeraTavoli && nome.trim() !== nomeDiPartenza ? { nome: nome.trim(), nomeAMano: true as const } : {};
        // Mai mezzo e mezzo: se i tavoli sono girati in versi diversi, si mettono tutti come quello di mezzo.
        const salaUnione = p.sale.find((s) => s.id === scelti[0]?.salaId);
        const allineati = !modoUnione(scelti) && salaUnione ? riattacca(scelti, 'per-lungo', salaUnione) : undefined;
        const spostati = allineati
          ? allineati.map(({ id, x, y, rotazione }) => ({ ...scelti.find((t) => t.id === id)!, x, y, rotazione, ...numeroUnione }))
          : accostaTavoli(scelti).map(({ id, x, y }) => ({ ...scelti.find((t) => t.id === id)!, x, y, ...numeroUnione }));
        void p.esegui(() => p.operazioni.unisci(u, spostati)).then((ok) => ok && p.onCreata());
      }}
    >
      <h2>Unisci {p.ids.length} tavoli</h2>
      <fieldset class="scelta">
        <legend>Tipo</legend>
        <label class="campo-spunta">
          <input type="radio" name="tipo" checked={tipo === 'frequente'} onChange={() => setTipo('frequente')} />
          <span>Unione frequente: proposta per prima nei suggerimenti</span>
        </label>
        <label class="campo-spunta">
          <input type="radio" name="tipo" checked={tipo === 'standard'} onChange={() => setTipo('standard')} />
          <span>Tavolo doppio: per i camerieri è un tavolo solo</span>
        </label>
      </fieldset>
      <label class="campo">
        <span>Nome</span>
        <input value={nome} maxLength={20} required onInput={(e) => setNome(e.currentTarget.value)} />
      </label>
      {numeraTavoli && <p class="sottotitolo">Cambiando il nome, diventa il numero fisso dei tavoli uniti.</p>}
      <div class="riga-campi">
        <label class="campo">
          <span>Posti ideali</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
        </label>
        <label class="campo">
          <span>Posti massimi</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
        </label>
      </div>
      <div class="azioni">
        <button type="submit" class="primario">
          Unisci
        </button>
      </div>
    </form>
  );
}

/** I tavoli formano un blocco solo: ognuno tocca almeno un altro, senza pezzi staccati. */
function attaccati(tavoli: Tavolo[]): boolean {
  if (tavoli.length < 2) return false;
  const raggiunti = new Set([tavoli[0]!.id]);
  for (let cambiato = true; cambiato; ) {
    cambiato = false;
    for (const t of tavoli) {
      if (raggiunti.has(t.id)) continue;
      if (tavoli.some((o) => raggiunti.has(o.id) && siToccano(ingombro(t), ingombro(o)))) {
        raggiunti.add(t.id);
        cambiato = true;
      }
    }
  }
  return raggiunti.size === tavoli.length;
}
