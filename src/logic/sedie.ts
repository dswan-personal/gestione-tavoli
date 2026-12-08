// Sedie di una serata: quali stanno ai tavoli, quali restano "fuori" e quali mancano.
// Le sedie non spariscono: unendo i tavoli, quelle che non servono restano fuori; quelle che servono in più
// (capotavola, sedie aggiuntive) si prendono da quelle fuori, preferendo lo stesso colore.
// Si contano a parte sopra (sala principale e saletta) e nella sala tavoloni. Funzioni pure.

import type { Id, Lato, PostoScelto, Prenotazione, SedieScelte, Seduta, Tavolo } from '../data/tipi';
import { occupaTavoli } from './assegnazioneTavoli';
import { accostaTavoli, contorno, ingombro, modoUnione, versoLungo, type Rettangolo } from './piantina';

export type TipoSedia = 'nera' | 'verde' | 'verde-senza';
export const TIPI_SEDIA: readonly TipoSedia[] = ['nera', 'verde', 'verde-senza'];
export type Zona = 'sopra' | 'tavoloni';
export type ConteggioSedie = Record<TipoSedia, number>;

export const NOMI_TIPO_SEDIA: Record<TipoSedia, string> = {
  nera: 'nere',
  verde: 'verdi con braccioli',
  'verde-senza': 'verdi senza braccioli',
};

/** Una sedia da disegnare sulla piantina (centro e lato del tavolo da cui si siede). */
export interface SediaDisegnata {
  x: number;
  y: number;
  lato: Lato;
  tipo: TipoSedia;
  /** Un tavolo del gruppo: la sedia si ingrandisce insieme a lui sulla piantina. */
  tavoloId: Id;
  /** Sedia lasciata al tavolo ma non usata: si disegna tratteggiata. */
  libera?: boolean;
}

/**
 * Cosa c'è a un posto di un tavolo: una sedia di un tipo, una sedia senza colore (non si conta), il seggiolone,
 * una sedia del tavolo che non serve (`libera`: resta lì, tratteggiata, e si conta tra quelle libere) o che è
 * stata portata a un altro tavolo (`spostata`: non si disegna).
 */
export type PostoAlTavolo = TipoSedia | 'senza-colore' | 'seggiolone' | 'da-prendere' | 'libera' | 'spostata';

/** Dove sta un seggiolone di un gruppo: al posto di una sedia. */
export interface PostoSeggiolone {
  x: number;
  y: number;
  lato: Lato;
  tavoloId: Id;
}

export interface Mancanza {
  zona: Zona;
  tipo: TipoSedia;
  quante: number;
  /** Prenotazioni che non hanno tutte le sedie. */
  perChi: string[];
}

export interface Apparecchiatura {
  /** Tavoli singoli (o doppi): quante delle loro sedie aggiuntive sono in uso. */
  aggiuntiveUsate: Map<Id, number>;
  /** Tavoli trattati come gruppo (uniti, o con le sedie da contare una per persona): le loro sedie si sostituiscono con `sedieGruppi`. */
  tavoliInGruppo: Set<Id>;
  sedieGruppi: SediaDisegnata[];
  /** Seggioloni dei gruppi, al posto di una sedia. */
  seggioloniGruppi: PostoSeggiolone[];
  /**
   * Tavoli occupati singoli o doppi: cosa c'è a ogni sedia, nell'ordine in cui le disegna la piantina (le fisse e le
   * aggiuntive in uso, nell'ordine delle sedute): il tipo di sedia, oppure il seggiolone al suo posto.
   */
  sedieAlTavolo: Map<Id, PostoAlTavolo[]>;
  /** Sedie non usate ai tavoli, per zona e tipo. */
  fuori: Record<Zona, ConteggioSedie>;
  mancanti: Mancanza[];
}

export interface RichiestaApparecchiatura {
  /** Tavoli della serata (disposizione della serata). */
  tavoli: Tavolo[];
  /** Prenotazioni del turno. */
  prenotazioni: Prenotazione[];
  /** Gruppi da disegnare uniti (tavoli di una prenotazione che non formano un doppio). */
  gruppi: { ids: Id[]; prenotazioneId: Id }[];
  totali: Record<Zona, ConteggioSedie>;
  zonaDi: (salaId: Id) => Zona;
  /** Colonne, muri e banconi di ogni sala: le sedie dei tavoli uniti non ci vanno sopra. */
  ostacoli?: ReadonlyMap<Id, readonly Rettangolo[]>;
}

/** Ingombro di una sedia attorno al suo centro (con un po' di margine: sulla piantina i tavoli sono ingranditi). */
const RAGGIO_SEDIA = 12;

const sediaSopra = (x: number, y: number, r: Rettangolo) =>
  x + RAGGIO_SEDIA > r.x && x - RAGGIO_SEDIA < r.x + r.larghezza && y + RAGGIO_SEDIA > r.y && y - RAGGIO_SEDIA < r.y + r.altezza;

/**
 * Tipi di sedia con meno tipi possibile (2026-12-07): prima si prova un tipo solo, poi due, poi tre (raro). Tra
 * le scelte che bastano vince quella che usa più tipi già al tavolo (`alTavolo`); `disponibili` = dove si prendono.
 */
export function tipiPerGruppo(servono: number, alTavolo: ConteggioSedie, disponibili: ConteggioSedie): TipoSedia[] {
  const combinazioni: TipoSedia[][] = [];
  for (const a of TIPI_SEDIA) combinazioni.push([a]);
  for (let i = 0; i < TIPI_SEDIA.length; i++) for (let j = i + 1; j < TIPI_SEDIA.length; j++) combinazioni.push([TIPI_SEDIA[i]!, TIPI_SEDIA[j]!]);
  combinazioni.push([...TIPI_SEDIA]);
  const somma = (c: TipoSedia[], conta: ConteggioSedie) => c.reduce((n, k) => n + conta[k], 0);
  for (const quanti of [1, 2, 3]) {
    const buone = combinazioni.filter((c) => c.length === quanti && somma(c, disponibili) >= servono);
    if (buone.length === 0) continue;
    buone.sort((a, b) => Math.min(servono, somma(b, alTavolo)) - Math.min(servono, somma(a, alTavolo)) || somma(b, disponibili) - somma(a, disponibili));
    // Dentro la scelta, prima il tipo più presente al tavolo.
    return [...buone[0]!].sort((a, b) => alTavolo[b] - alTavolo[a] || disponibili[b] - disponibili[a]);
  }
  return perPreferenza(alTavolo);
}

/** Nella sala tavoloni si usano solo le sedie verdi senza braccioli (2026-12-08, dal titolare). */
export const SOLO_NELLA_SALA_TAVOLONI: TipoSedia = 'verde-senza';
const tipoNellaZona = (tipo: TipoSedia, zona: Zona): TipoSedia => (zona === 'tavoloni' ? SOLO_NELLA_SALA_TAVOLONI : tipo);

const vuoto = (): ConteggioSedie => ({ nera: 0, verde: 0, 'verde-senza': 0 });

/** Tipo di una sedia; `undefined` per le sedie senza colore (tavoli aggiunti a mano): non si contano. */
export function tipoSedia(s: Seduta): TipoSedia | undefined {
  if (s.tipo !== 'sedia' || !s.colore) return undefined;
  if (s.colore === 'nera') return 'nera';
  return s.senzaBraccioli ? 'verde-senza' : 'verde';
}

function sedieFisse(t: Tavolo): ConteggioSedie {
  const c = vuoto();
  for (const s of t.sedute) {
    const tipo = tipoSedia(s);
    if (tipo && !s.aggiuntiva) c[tipo] += s.quantita;
  }
  return c;
}

/** Sedie fisse sul lato più lungo del tavolo: quante ne stanno in fila (almeno una). */
const sediePerLato = (t: Tavolo) =>
  Math.max(1, ...(['nord', 'sud', 'est', 'ovest'] as Lato[]).map((l) => t.sedute.filter((x) => x.lato === l && x.tipo === 'sedia' && !x.aggiuntiva).reduce((n, x) => n + x.quantita, 0)));

const postiDivanetto = (t: Tavolo) => t.sedute.filter((s) => s.tipo === 'divanetto').reduce((n, s) => n + s.quantita, 0);
const totale = (c: ConteggioSedie) => TIPI_SEDIA.reduce((n, k) => n + c[k], 0);
/** Tipi in ordine di preferenza: prima quello più presente. */
const perPreferenza = (c: ConteggioSedie) => [...TIPI_SEDIA].sort((a, b) => c[b] - c[a]);

/** Lato di un tavolo visto sulla piantina: la rotazione (in gradi, oraria) sposta i lati di un quarto ogni 90°. */
export function latoSullaPiantina(lato: Lato, rotazione: number): Lato {
  const giro: Lato[] = ['nord', 'est', 'sud', 'ovest'];
  const passi = ((Math.round(rotazione / 90) % 4) + 4) % 4;
  return giro[(giro.indexOf(lato) + passi) % 4]!;
}

/** Lati della piantina occupati dal divanetto (contro il muro): lì non si mettono sedie. */
export function latiDivanetto(tavoli: Tavolo[]): Set<Lato> {
  return new Set(tavoli.flatMap((t) => t.sedute.filter((s) => s.tipo === 'divanetto').map((s) => latoSullaPiantina(s.lato, t.rotazione))));
}

/**
 * Posti delle sedie attorno a un blocco di tavoli attaccati: prima i lati lunghi (fino a `perLatoLungo` sedie
 * ciascuno), poi i capotavola (fino a `perCapo` per lato corto), poi stringendosi sui lati lunghi.
 * `verticale` dice dove sono i lati lunghi (predefinito: il lato più lungo del blocco). I lati in `escludi`
 * (il divanetto dei tavoli a muro) restano senza sedie.
 */
export function postiAttorno(
  r: { x: number; y: number; larghezza: number; altezza: number },
  quanti: number,
  perLatoLungo: number,
  opzioni: {
    verticale?: boolean;
    perCapo?: number;
    escludi?: ReadonlySet<Lato>;
    /** Il posto è libero (niente colonne, muri o altri tavoli): se no, la sedia va su un altro lato. */
    libero?: (x: number, y: number) => boolean;
  } = {},
): { x: number; y: number; lato: Lato }[] {
  const verticale = opzioni.verticale ?? r.altezza >= r.larghezza;
  const perCapo = opzioni.perCapo ?? 1;
  const tuttiLunghi: Lato[] = verticale ? ['ovest', 'est'] : ['nord', 'sud'];
  const tuttiCapi: Lato[] = verticale ? ['nord', 'sud'] : ['ovest', 'est'];
  let escludi = opzioni.escludi ?? new Set<Lato>();
  if ([...tuttiLunghi, ...tuttiCapi].every((l) => escludi.has(l))) escludi = new Set();
  const lunghi = tuttiLunghi.filter((l) => !escludi.has(l));
  const capi = tuttiCapi.filter((l) => !escludi.has(l));

  // Quante sedie può avere ogni lato prima di stringersi; un lato con un ostacolo ne perde finché è libero.
  const massimo = new Map<Lato, number>([...lunghi.map((l) => [l, perLatoLungo] as const), ...capi.map((l) => [l, perCapo] as const)]);
  const ridotti = new Set<Lato>();
  const d = 17;

  const disponi = () => {
    const n = new Map<Lato, number>();
    let resto = quanti;
    // Si riempiono i lati in modo equilibrato (il primo prende l'eventuale sedia in più), fino al massimo.
    const distribuisci = (lati: Lato[]) => {
      lati.forEach((l, i) => {
        const k = Math.min(massimo.get(l) ?? 0, Math.ceil(resto / (lati.length - i)));
        n.set(l, k);
        resto -= k;
      });
    };
    distribuisci(lunghi);
    distribuisci(capi);
    // Le sedie che restano: stringendosi sui lati lunghi liberi (o in testa, se i lati lunghi sono tutti al muro),
    // prima su quelli senza ostacoli.
    const base = lunghi.length > 0 ? lunghi : capi;
    const senzaOstacoli = base.filter((l) => !ridotti.has(l));
    const stringe = senzaOstacoli.length > 0 ? senzaOstacoli : base;
    while (resto > 0) {
      const l = stringe.reduce((m, x) => ((n.get(x) ?? 0) < (n.get(m) ?? 0) ? x : m), stringe[0]!);
      n.set(l, (n.get(l) ?? 0) + 1);
      resto--;
    }

    const out: { x: number; y: number; lato: Lato }[] = [];
    const lungo = (k: number, lato: Lato) => {
      for (let i = 0; i < k; i++) {
        const f = (i + 1) / (k + 1);
        if (verticale) out.push({ x: lato === 'ovest' ? r.x - d : r.x + r.larghezza + d, y: r.y + r.altezza * f, lato });
        else out.push({ x: r.x + r.larghezza * f, y: lato === 'nord' ? r.y - d : r.y + r.altezza + d, lato });
      }
    };
    const capo = (k: number, lato: Lato) => {
      const primo = lato === tuttiCapi[0];
      for (let i = 0; i < k; i++) {
        const f = (i + 1) / (k + 1);
        if (verticale) out.push({ x: r.x + r.larghezza * f, y: primo ? r.y - d : r.y + r.altezza + d, lato });
        else out.push({ x: primo ? r.x - d : r.x + r.larghezza + d, y: r.y + r.altezza * f, lato });
      }
    };
    for (const l of tuttiLunghi) lungo(n.get(l) ?? 0, l);
    for (const l of tuttiCapi) capo(n.get(l) ?? 0, l);
    return { out, n };
  };

  let { out, n } = disponi();
  // Una sedia su una colonna (o su un altro tavolo): quel lato ne prende una in meno, le altre vanno altrove.
  for (let giro = 0; opzioni.libero && giro < 16; giro++) {
    const bloccata = out.find((q) => !opzioni.libero!(q.x, q.y));
    if (!bloccata) break;
    const l = bloccata.lato;
    const ora = n.get(l) ?? 0;
    if (ora === 0 || (massimo.get(l) ?? 0) === 0) break;
    massimo.set(l, Math.min(massimo.get(l) ?? 0, ora - 1));
    ridotti.add(l);
    ({ out, n } = disponi());
  }
  return out;
}

const LATI: readonly Lato[] = ['nord', 'sud', 'est', 'ovest'];


/**
 * La piantina può essere girata di 90° sullo schermo: un lato della sala si vede su un altro lato, e a volte le
 * sedie si leggono al contrario (da destra a sinistra). L'editor lavora sui lati come si vedono.
 */
function alContrario(latoSala: Lato, giro: number): boolean {
  // Verso in cui crescono le sedie lungo il lato (nella sala), girato come sullo schermo.
  const [x, y] = latoSala === 'nord' || latoSala === 'sud' ? [1, 0] : [0, 1];
  const [gx, gy] = giro === 90 ? [-y, x] : giro === -90 ? [y, -x] : [x, y];
  const sulloSchermo = latoSullaPiantina(latoSala, giro);
  return (sulloSchermo === 'nord' || sulloSchermo === 'sud' ? gx : gy) < 0;
}

export function latiSulloSchermo<T>(lati: Record<Lato, T[]>, giro: number): Record<Lato, T[]> {
  const out: Record<Lato, T[]> = { nord: [], sud: [], est: [], ovest: [] };
  for (const l of LATI) out[latoSullaPiantina(l, giro)] = alContrario(l, giro) ? [...lati[l]].reverse() : [...lati[l]];
  return out;
}

export function latiNellaSala<T>(lati: Record<Lato, T[]>, giro: number): Record<Lato, T[]> {
  const out: Record<Lato, T[]> = { nord: [], sud: [], est: [], ovest: [] };
  for (const l of LATI) {
    const s = latoSullaPiantina(l, giro);
    out[l] = alContrario(l, giro) ? [...lati[s]].reverse() : [...lati[s]];
  }
  return out;
}

/** Tipo di un posto scelto a mano, senza "-libera". */
export function tipoDelPosto(p: PostoScelto): TipoSedia | 'seggiolone' {
  return p.endsWith('-libera') ? (p.slice(0, -'-libera'.length) as TipoSedia) : (p as TipoSedia | 'seggiolone');
}

/** Il posto ha una sedia che resta al tavolo ma non è usata. */
export const postoLibero = (p: PostoScelto) => p.endsWith('-libera');

/** Lo stesso posto, usato o non usato. */
export function conUso(p: PostoScelto, usato: boolean): PostoScelto {
  const tipo = tipoDelPosto(p);
  return usato || tipo === 'seggiolone' ? tipo : (`${tipo}-libera` as PostoScelto);
}

/** Sedie scelte a mano ancora valide per la prenotazione (stessi tavoli, persone e seggioloni), se ci sono. */
export function sedieSceltePer(p: Pick<Prenotazione, 'sedie' | 'tavoliIds' | 'persone' | 'seggioloni'>): SedieScelte | undefined {
  const s = p.sedie;
  if (!s) return undefined;
  const stessi = s.tavoliIds.length === p.tavoliIds.length && s.tavoliIds.every((id) => p.tavoliIds.includes(id));
  return stessi && s.persone === p.persone && s.seggioloni === (p.seggioloni ?? 0) ? s : undefined;
}

/** Contorno di un blocco di tavoli attaccati, come lo disegna la piantina. */
function bloccoDi(membri: Tavolo[]): Rettangolo {
  const sp = accostaTavoli(membri);
  return contorno(membri.map((t) => ingombro({ ...t, ...sp.find((x) => x.id === t.id) })));
}

/** Posti in fila lungo un lato del blocco, distribuiti in modo uguale (stessa distanza di `postiAttorno`). */
function postiSulLato(r: Rettangolo, lato: Lato, quanti: number): { x: number; y: number; lato: Lato }[] {
  const d = 17;
  return Array.from({ length: quanti }, (_, i) => {
    const f = (i + 1) / (quanti + 1);
    if (lato === 'nord' || lato === 'sud') return { x: r.x + r.larghezza * f, y: lato === 'nord' ? r.y - d : r.y + r.altezza + d, lato };
    return { x: lato === 'ovest' ? r.x - d : r.x + r.larghezza + d, y: r.y + r.altezza * f, lato };
  });
}

export const LATI_PIANTINA: readonly Lato[] = ['nord', 'ovest', 'est', 'sud'];

/**
 * Le sedie di una prenotazione come sono ora, lato per lato (lati della piantina): il punto di partenza per
 * sceglierle a mano. Ai tavoli uniti sono quelle disegnate attorno al blocco; agli altri quelle del tavolo.
 */
export function latiAttuali(a: Apparecchiatura, p: Prenotazione, tavoli: Tavolo[]): Record<Lato, PostoScelto[]> {
  const out: Record<Lato, { posto: PostoScelto; ordine: number }[]> = { nord: [], sud: [], est: [], ovest: [] };
  const lungo = (lato: Lato, x: number, y: number) => (lato === 'nord' || lato === 'sud' ? x : y);
  const primo = p.tavoliIds[0];
  if (primo && a.tavoliInGruppo.has(primo)) {
    for (const s of a.sedieGruppi) {
      if (s.tavoloId === primo) out[s.lato].push({ posto: conUso(s.tipo, !s.libera), ordine: lungo(s.lato, s.x, s.y) });
    }
    for (const s of a.seggioloniGruppi) if (s.tavoloId === primo) out[s.lato].push({ posto: 'seggiolone', ordine: lungo(s.lato, s.x, s.y) });
  } else {
    p.tavoliIds.forEach((id) => {
      const t = tavoli.find((x) => x.id === id);
      const posti = a.sedieAlTavolo.get(id);
      if (!t || !posti) return;
      const cx = t.x + t.larghezza / 2;
      const cy = t.y + t.altezza / 2;
      let i = 0;
      // Le aggiuntive non prese non sono nell'elenco (stesso ordine di `apparecchia`).
      let aggiuntive = a.aggiuntiveUsate.get(id) ?? 0;
      for (const x of t.sedute) {
        if (x.tipo !== 'sedia') continue;
        for (let k = 0; k < x.quantita; k++) {
          if (x.aggiuntiva) {
            if (aggiuntive <= 0) continue;
            aggiuntive--;
          }
          const q = posti[i++];
          if (q === undefined || q === 'spostata') continue;
          const lato = latoSullaPiantina(x.lato, t.rotazione);
          // Le sedie libere restano al tavolo: si vedono come "non usate".
          const posto: PostoScelto =
            q === 'libera'
              ? conUso(tipoSedia(x) ?? 'nera', false)
              : q === 'seggiolone'
                ? 'seggiolone'
                : q === 'senza-colore' || q === 'da-prendere'
                  ? 'nera'
                  : q;
          out[lato].push({ posto, ordine: lungo(lato, cx, cy) + k });
        }
      }
    });
  }
  const ordinati = (l: Lato) => out[l].sort((x, y) => x.ordine - y.ordine).map((x) => x.posto);
  return { nord: ordinati('nord'), sud: ordinati('sud'), est: ordinati('est'), ovest: ordinati('ovest') };
}

export function apparecchia(r: RichiestaApparecchiatura): Apparecchiatura {
  const attivi = r.tavoli.filter((t) => t.attivo);
  const perId = new Map(attivi.map((t) => [t.id, t]));
  const prenotazioni = new Map(r.prenotazioni.filter(occupaTavoli).map((p) => [p.id, p]));

  // Fuori, all'inizio: tutte le sedie meno quelle fisse ai tavoli.
  const fuori: Record<Zona, ConteggioSedie> = { sopra: { ...r.totali.sopra }, tavoloni: { ...r.totali.tavoloni } };
  for (const t of attivi) {
    const c = sedieFisse(t);
    for (const k of TIPI_SEDIA) fuori[r.zonaDi(t.salaId)][k] -= c[k];
  }

  // Le preferenze si calcolano quando si prendono le sedie: allora si sa quali sono libere in tutta la serata.
  const richieste: { zona: Zona; salaId: Id; prenotazioneId: Id; preferenze: () => TipoSedia[]; quante: number; chi: string; assegna: (tipi: TipoSedia[], ripiego: TipoSedia) => void }[] = [];
  // Sedie libere lasciate ai tavoli (contate anche in `fuori`): si prendono solo quando le altre sono finite.
  // `sposta` la toglie dal tavolo dov'era (non si disegna più); `prenotazioneId`: una prenotazione non prende le sue.
  const lasciate: Record<Zona, Record<TipoSedia, { sposta: () => void; salaId: Id; prenotazioneId: Id }[]>> = {
    sopra: { nera: [], verde: [], 'verde-senza': [] },
    tavoloni: { nera: [], verde: [], 'verde-senza': [] },
  };
  const tavoliInGruppo = new Set<Id>();
  const sedieGruppi: (SediaDisegnata & { spostata?: boolean })[] = [];
  const seggioloniGruppi: PostoSeggiolone[] = [];
  const sedieAlTavolo = new Map<Id, PostoAlTavolo[]>();
  const aggiuntiveUsate = new Map<Id, number>();
  const tavoliDi = (p: Prenotazione) => p.tavoliIds.map((id) => perId.get(id)).filter((t): t is Tavolo => t !== undefined);

  // A un tavolo con meno persone delle sedie, le sedie restano quelle del tavolo: quelle che non servono (prima i
  // capotavola) si disegnano tratteggiate e si contano tra le libere (2026-12-07). Quando le persone sono più di
  // quelle che le aggiuntive coprono, e nella sala tavoloni, il tavolo si tratta come un gruppo: le sedie si
  // dispongono attorno, una per persona. Ai tavoli a muro si aggiungono sedie finché ogni persona ha il suo
  // posto, mai sul lato del divanetto.
  // Sedie scelte a mano dalla piantina (2026-12-07): ci sono esattamente quelle, lato per lato. Quelle del
  // tavolo che non servono vanno fuori; quelle che mancano si prendono fuori dello stesso tipo (anche libere agli
  // altri tavoli), se no l'avviso dice quante mancano.
  const aMano = new Set<Id>();
  for (const p of prenotazioni.values()) {
    const scelte = sedieSceltePer(p);
    const membri = tavoliDi(p);
    if (!scelte || membri.length === 0) continue;
    aMano.add(p.id);
    const zona = r.zonaDi(membri[0]!.salaId);
    const blocco = bloccoDi(membri);
    // Tutte le sedie al tavolo (usate e no) vengono prima da quelle del tavolo; le non usate si contano libere e
    // possono andare a un altro tavolo che ne ha bisogno (lì allora spariscono).
    const servono = vuoto();
    const nonUsate: (SediaDisegnata & { spostata?: boolean })[] = [];
    for (const lato of LATI_PIANTINA) {
      const elenco = scelte.lati[lato] ?? [];
      postiSulLato(blocco, lato, elenco.length).forEach((q, i) => {
        const posto = elenco[i]!;
        const scelto = tipoDelPosto(posto);
        const tipo = scelto === 'seggiolone' ? scelto : tipoNellaZona(scelto, zona);
        if (tipo === 'seggiolone') seggioloniGruppi.push({ ...q, tavoloId: membri[0]!.id });
        else {
          const sedia: SediaDisegnata & { spostata?: boolean } = { ...q, tipo, tavoloId: membri[0]!.id, ...(postoLibero(posto) ? { libera: true } : {}) };
          sedieGruppi.push(sedia);
          servono[tipo]++;
          if (sedia.libera) nonUsate.push(sedia);
        }
      });
    }
    for (const t of membri) tavoliInGruppo.add(t.id);
    const fisse = vuoto();
    for (const t of membri) {
      const c = sedieFisse(t);
      for (const k of TIPI_SEDIA) fisse[k] += c[k];
    }
    for (const k of TIPI_SEDIA) {
      if (fisse[k] > servono[k]) fuori[zona][k] += fisse[k] - servono[k];
      else if (servono[k] > fisse[k]) {
        richieste.push({
          zona,
          salaId: membri[0]!.salaId,
          prenotazioneId: p.id,
          preferenze: () => [k],
          quante: servono[k] - fisse[k],
          chi: p.nome,
          assegna: () => {},
        });
      }
    }
    for (const s of nonUsate) {
      fuori[zona][s.tipo]++;
      lasciate[zona][s.tipo].push({ sposta: () => (s.spostata = true), salaId: membri[0]!.salaId, prenotazioneId: p.id });
    }
  }

  const gruppi = r.gruppi.filter((g) => !aMano.has(g.prenotazioneId));
  const giaInGruppo = new Set(r.gruppi.flatMap((g) => g.ids));
  for (const p of prenotazioni.values()) {
    const tavoli = tavoliDi(p);
    if (aMano.has(p.id) || tavoli.length === 0 || tavoli.some((t) => giaInGruppo.has(t.id))) continue;
    const posti = p.persone + (p.seggioloni ?? 0);
    const fisse = tavoli.reduce((n, t) => n + totale(sedieFisse(t)), 0);
    const aggiuntive = tavoli.reduce((n, t) => n + t.sedute.filter((s) => s.aggiuntiva && tipoSedia(s)).reduce((m, s) => m + s.quantita, 0), 0);
    const divanetto = tavoli.reduce((n, t) => n + postiDivanetto(t), 0);
    const tornano = posti <= fisse + divanetto + aggiuntive;
    if (!tornano || r.zonaDi(tavoli[0]!.salaId) === 'tavoloni') gruppi.push({ ids: tavoli.map((t) => t.id), prenotazioneId: p.id });
  }

  // Gruppi: tante sedie quante persone (meno chi sta sul divanetto) più i seggioloni, che prendono il posto di
  // una sedia (a capotavola, se c'è); le sedie dei tavoli che avanzano vanno fuori.
  for (const g of gruppi) {
    const p = prenotazioni.get(g.prenotazioneId);
    const membri = g.ids.map((id) => perId.get(id)).filter((t): t is Tavolo => t !== undefined);
    if (!p || membri.length === 0) continue;
    const zona = r.zonaDi(membri[0]!.salaId);
    const fisse = vuoto();
    for (const t of membri) {
      const c = sedieFisse(t);
      for (const k of TIPI_SEDIA) fisse[k] += c[k];
    }
    const servono = Math.max(0, p.persone - membri.reduce((n, t) => n + postiDivanetto(t), 0));
    const seggioloni = p.seggioloni ?? 0;
    // Si tengono le sedie che sono già ai tavoli (2026-12-07): se bastano, si scelgono tra quelle con meno tipi
    // possibile; se non bastano si usano tutte e quelle che mancano si prendono fuori, con meno tipi nuovi possibile
    // (prima i tipi già al tavolo).
    // Il tipo di quelle da prendere si decide alla fine, quando si sa quali sono libere in tutta la serata (anche
    // quelle che avanzano agli altri tavoli): prima lo stesso tipo di quelle al tavolo.
    const alTavolo = TIPI_SEDIA.reduce((n, k) => n + fisse[k], 0);
    const scelti = servono <= alTavolo ? tipiPerGruppo(servono, fisse, fisse) : perPreferenza(fisse).filter((k) => fisse[k] > 0);
    const ordineDaFuori = () => {
      const liberi = vuoto();
      for (const k of TIPI_SEDIA) liberi[k] = Math.max(0, fuori[zona][k]);
      const daFuori = tipiPerGruppo(Math.max(1, servono - alTavolo), fisse, liberi);
      return [...daFuori, ...TIPI_SEDIA.filter((k) => !daFuori.includes(k))];
    };
    const tipi: TipoSedia[] = [];
    const usate = vuoto();
    for (const k of scelti) {
      while (tipi.length < servono && usate[k] < fisse[k]) {
        tipi.push(k);
        usate[k]++;
      }
    }
    for (const k of TIPI_SEDIA) fuori[zona][k] += fisse[k] - usate[k];
    for (const t of membri) tavoliInGruppo.add(t.id);

    const blocco = bloccoDi(membri);
    // A quadrato (tavoli affiancati sul lato lungo): sui lati lunghi le sedie di un tavolo solo, a ogni capo un
    // posto per tavolo. Per lungo (o tavoli quadrati in fila): sui lati lunghi le sedie di tutti i tavoli.
    const quadrato = modoUnione(membri) === 'quadrato';
    // Contro il muro (divanetto) niente sedie; nemmeno sopra una colonna o un altro tavolo.
    const escludi = latiDivanetto(membri);
    const ingombri = [
      ...(r.ostacoli?.get(membri[0]!.salaId) ?? []),
      ...attivi.filter((t) => t.salaId === membri[0]!.salaId && !g.ids.includes(t.id)).map((t) => ingombro(t)),
    ];
    const libero = (x: number, y: number) => !ingombri.some((o) => sediaSopra(x, y, o));
    const posti = quadrato
      ? postiAttorno(blocco, servono + seggioloni, Math.max(...membri.map(sediePerLato)), {
          verticale: versoLungo(membri[0]!) === 'verticale',
          perCapo: membri.length,
          escludi,
          libero,
        })
      : postiAttorno(blocco, servono + seggioloni, membri.reduce((n, t) => n + sediePerLato(t), 0), { escludi, libero });
    // Gli ultimi posti sono i capotavola: lì vanno i seggioloni.
    const postiSedie = posti.slice(0, servono);
    for (const q of posti.slice(servono)) seggioloniGruppi.push({ ...q, tavoloId: membri[0]!.id });
    // Le sedie si disegnano sempre tutte, anche se mancano (l'avviso dice quante).
    const disegna = (presi: TipoSedia[], ripiego: TipoSedia) =>
      postiSedie.forEach((q, i) => sedieGruppi.push({ ...q, tipo: presi[i] ?? ripiego, tavoloId: membri[0]!.id }));
    if (tipi.length < servono) {
      richieste.push({
        zona,
        salaId: membri[0]!.salaId,
        prenotazioneId: p.id,
        preferenze: ordineDaFuori,
        quante: servono - tipi.length,
        chi: p.nome,
        assegna: (presi, ripiego) => disegna([...tipi, ...presi], ripiego),
      });
    } else {
      disegna(tipi, scelti[0] ?? tipoNellaZona('nera', zona));
    }
  }

  // Tavoli singoli e doppi: le sedie aggiuntive servono solo se i posti (persone e seggioloni) sono più di quelli
  // fissi. Per ogni tavolo si decide sedia per sedia, nello stesso ordine in cui le disegna la piantina, di che tipo
  // è: così il disegno e il conteggio tornano sempre. Il seggiolone prende il posto delle ultime sedie (prima le
  // aggiuntive, che allora non si prendono); una sedia fissa che lascia il posto va fuori, del suo tipo.
  for (const p of prenotazioni.values()) {
    const tavoli = tavoliDi(p);
    if (tavoli.length === 0 || tavoli.some((t) => tavoliInGruppo.has(t.id))) continue;
    const postiFissi = tavoli.reduce((n, t) => n + totale(sedieFisse(t)) + postiDivanetto(t), 0);
    let mancano = p.persone + (p.seggioloni ?? 0) - postiFissi;
    const posti = new Map<Id, PostoAlTavolo[]>();
    // Per ogni posto, quanto è "capotavola": le sedie da lasciare libere sono prima quelle senza sedie di fronte
    // (il capo di un tavolo doppio), poi quelle dei lati con meno sedie.
    const sulLato = new Map<Id, number[]>();
    for (const t of tavoli) {
      const perLato = new Map<Lato, number>();
      for (const x of t.sedute) if (x.tipo === 'sedia' && !x.aggiuntiva) perLato.set(x.lato, (perLato.get(x.lato) ?? 0) + x.quantita);
      const opposto: Record<Lato, Lato> = { nord: 'sud', sud: 'nord', est: 'ovest', ovest: 'est' };
      const capo = (l: Lato) => ((perLato.get(opposto[l]) ?? 0) === 0 ? 0 : 100) + (perLato.get(l) ?? 0);
      const lati: number[] = [];
      const aggiuntiveTavolo = t.sedute.filter((x) => x.tipo === 'sedia' && x.aggiuntiva).reduce((n, x) => n + x.quantita, 0);
      const quante = Math.max(0, Math.min(mancano, aggiuntiveTavolo));
      mancano -= quante;
      if (quante > 0) aggiuntiveUsate.set(t.id, quante);
      let aggiunte = 0;
      const lista: PostoAlTavolo[] = [];
      for (const x of t.sedute) {
        if (x.tipo !== 'sedia') continue;
        for (let k = 0; k < x.quantita; k++) {
          if (!x.aggiuntiva) {
            lista.push(tipoSedia(x) ?? 'senza-colore');
            lati.push(capo(x.lato));
          } else if (aggiunte < quante) {
            lista.push('da-prendere');
            lati.push(Infinity);
            aggiunte++;
          }
        }
      }
      posti.set(t.id, lista);
      sulLato.set(t.id, lati);
    }
    // Seggioloni sulle ultime sedie, dall'ultimo tavolo.
    let seggioloni = p.seggioloni ?? 0;
    for (const t of [...tavoli].reverse()) {
      const lista = posti.get(t.id)!;
      for (let k = lista.length - 1; k >= 0 && seggioloni > 0; k--) {
        const prima = lista[k]!;
        lista[k] = 'seggiolone';
        seggioloni--;
        if (prima === 'nera' || prima === 'verde' || prima === 'verde-senza') fuori[r.zonaDi(t.salaId)][prima]++;
      }
    }
    // Meno persone che posti: le sedie che avanzano restano al tavolo, libere (prima chi siede sul divanetto).
    let avanzano = postiFissi - p.persone - (p.seggioloni ?? 0);
    if (avanzano > 0) {
      const candidati = tavoli.flatMap((t, i) =>
        posti.get(t.id)!.flatMap((x, k) =>
          x === 'seggiolone' || x === 'da-prendere' ? [] : [{ t, i, k, lato: sulLato.get(t.id)![k]! }],
        ),
      );
      candidati.sort((a, b) => a.lato - b.lato || b.k - a.k || b.i - a.i);
      for (const c of candidati) {
        if (avanzano <= 0) break;
        const lista = posti.get(c.t.id)!;
        const tipo = lista[c.k]!;
        lista[c.k] = 'libera';
        avanzano--;
        if (tipo === 'nera' || tipo === 'verde' || tipo === 'verde-senza') {
          const zona = r.zonaDi(c.t.salaId);
          fuori[zona][tipo]++;
          lasciate[zona][tipo].push({ sposta: () => (lista[c.k] = 'spostata'), salaId: c.t.salaId, prenotazioneId: p.id });
        }
      }
    }
    // Le sedie aggiuntive ancora da prendere, del tipo configurato se c'è fuori.
    for (const t of tavoli) {
      const lista = posti.get(t.id)!;
      sedieAlTavolo.set(t.id, lista);
      const vuoti = lista.flatMap((x, k) => (x === 'da-prendere' ? [k] : []));
      if (vuoti.length === 0) continue;
      const configurata = t.sedute.find((x) => x.tipo === 'sedia' && x.aggiuntiva);
      const tipo = (configurata && tipoSedia(configurata)) ?? perPreferenza(sedieFisse(t))[0]!;
      const preferenze = [tipo, ...TIPI_SEDIA.filter((k) => k !== tipo)];
      richieste.push({
        zona: r.zonaDi(t.salaId),
        salaId: t.salaId,
        prenotazioneId: p.id,
        preferenze: () => preferenze,
        quante: vuoti.length,
        chi: p.nome,
        // Se non bastano, si disegnano comunque (del tipo preferito) e l'avviso dice quante mancano.
        assegna: (presi) => vuoti.forEach((k, n) => (lista[k] = presi[n] ?? tipo)),
      });
    }
  }

  // Le sedie che servono si prendono da quelle fuori: prima nella stessa zona e dello stesso tipo, poi
  // dall'altra zona (si portano su o giù). Se non bastano, l'avviso dice quante mancano e per chi.
  const mancanti = new Map<string, Mancanza>();
  for (const q of richieste) {
    const presi: TipoSedia[] = [];
    // Nella sala tavoloni solo verdi senza braccioli: se mancano si portano giù da sopra, mai di un altro tipo.
    const preferenze = q.zona === 'tavoloni' ? [SOLO_NELLA_SALA_TAVOLONI] : q.preferenze();
    const altra: Zona = q.zona === 'sopra' ? 'tavoloni' : 'sopra';
    for (const z of [q.zona, altra]) {
      for (const k of preferenze) {
        while (presi.length < q.quante && fuori[z][k] > 0) {
          // Prima quelle che non sono a nessun tavolo; poi una lasciata libera a un altro tavolo (prima nella stessa
          // sala), che da lì sparisce. Mai una lasciata libera dalla stessa prenotazione.
          const elenco = lasciate[z][k];
          if (fuori[z][k] <= elenco.length) {
            const altre = (x: (typeof elenco)[number]) => x.prenotazioneId !== q.prenotazioneId;
            let i = elenco.findLastIndex((x) => altre(x) && x.salaId === q.salaId);
            if (i < 0) i = elenco.findLastIndex(altre);
            if (i < 0) break;
            elenco.splice(i, 1)[0]!.sposta();
          }
          presi.push(k);
          fuori[z][k]--;
        }
      }
    }
    if (presi.length < q.quante) {
      const k = preferenze[0]!;
      const chiave = `${q.zona}:${k}`;
      const m = mancanti.get(chiave) ?? { zona: q.zona, tipo: k, quante: 0, perChi: [] };
      m.quante += q.quante - presi.length;
      if (!m.perChi.includes(q.chi)) m.perChi.push(q.chi);
      mancanti.set(chiave, m);
    }
    q.assegna(presi, preferenze[0]!);
  }

  return {
    aggiuntiveUsate,
    tavoliInGruppo,
    sedieGruppi: sedieGruppi.filter((s) => !s.spostata).map(({ spostata: _, ...s }) => s),
    seggioloniGruppi,
    sedieAlTavolo,
    fuori,
    mancanti: [...mancanti.values()],
  };
}
