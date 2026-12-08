// Suggerimento dei tavoli per una prenotazione. Funzioni pure: nessun accesso ai dati.
//
// Regole concordate (fase 2):
// - Un tavolo è occupato solo nel turno della sua prenotazione (in attesa o arrivata); una prenotazione del 1° turno
//   "tutta la sera" lo occupa anche al 2°.
// - Prima le soluzioni che bastano con i posti ideali; i posti massimi solo se non c'è altro, in nessuna sala.
// - A parità: meno posti sprecati, poi niente tavoli doppi divisi, poi tavolo doppio → tavolo singolo →
//   unione frequente → unione libera (prima i tavoli da 6, poi il 10 + 9; cambiato il 2026-12-03), poi i tavoli a muro (i centrali restano liberi per le unioni),
//   ma le unioni con il 10 solo se le altre non bastano: per 4 persone 9 + 8, il 10 resta libero (2026-12-05),
//   infine l'ordine dei camerieri.
// - I tavoli a muro non si dividono e non si uniscono in automatico (solo a mano).
// - I tavoli centrali ("unibili") si uniscono in automatico se sono vicini e in fila.
// - Gruppi grandi (da 5 in su, impostabile): se la sala tavoloni è aperta vanno prima lì, dal più grande, così sopra
//   restano tavoli liberi per chi arriva senza prenotare; i gruppi da 4 scendono solo se sopra non c'è posto.
// - Sala tavoloni: mai meno di MIN_PERSONE_TAVOLONI (4) persone a un tavolo; i gruppi più piccoli stanno sopra (2026-12-05).
// - Sala tavoloni: unioni libere solo tra tavoli nello stesso verso, per lungo (posti = somma − 2 per giunzione) o a
//   quadrato (affiancati sul lato lungo: si perdono le sedie dei lati che si toccano); prima i più vicini (2026-12-05).
// - Ogni seggiolone occupa un posto ("3+1" = 4 posti). Al massimo i seggioloni del locale per turno.
//   Con il seggiolone, sopra si preferiscono i tavoli centrali della sala principale (2026-12-05).
// - Ordine delle sale: gruppi grandi giù se la sala tavoloni è aperta; poi sala principale, poi saletta.
// - Unendo tavoli, a parità di posti si preferiscono sedie dello stesso colore.
// - "Assegna tavoli" (assegnaTutte): prima i gruppi più grandi (a parità, chi ha il seggiolone), poi per orario; il cliente abituale
//   riprende il tavolo dell'ultima volta se è libero, basta e non spreca più di 2 posti.

import { ID_SALA_PRINCIPALE, ID_SALA_SOTTERRANEA, TAVOLI_DA_TENERE_LIBERI } from '../data/datiIniziali';
import type { ColoreSedia, Id, Prenotazione, Sala, Tavolo, Unione } from '../data/tipi';
import { minutiSerata } from './date';
import { filaVerticale, inFila, modoUnione, vicini } from './piantina';

export interface Posti {
  ideali: number;
  max: number;
}

/**
 * Posti di un'unione libera di `n` tavoli fisici: 2 per tavolo + 2 capotavola;
 * con 3 o più tavoli si possono aggiungere altri 2 posti stringendosi.
 */
export function postiUnioneLibera(n: number): Posti {
  const ideali = 2 * n + 2;
  return { ideali, max: n >= 3 ? ideali + 2 : ideali };
}

/** La prenotazione occupa i suoi tavoli (le cancellate e i non presentati li liberano). */
export function occupaTavoli(p: Prenotazione): boolean {
  return p.stato === 'in_attesa' || p.stato === 'arrivato';
}

export type Turno = 1 | 2;

/** Turni in cui la prenotazione tiene i suoi tavoli: il suo, e anche il 2° se resta tutta la sera. */
export function turniDi(p: Pick<Prenotazione, 'turno' | 'tuttaSera'>): Turno[] {
  return p.turno === 1 && p.tuttaSera ? [1, 2] : [p.turno];
}

/** La prenotazione è al tavolo in quel turno (il suo, o il 2° se resta tutta la sera). */
export function nelTurno(p: Pick<Prenotazione, 'turno' | 'tuttaSera'>, turno: Turno): boolean {
  return turniDi(p).includes(turno);
}

/** Uno o più turni da controllare: una prenotazione "tutta la sera" ha bisogno dei tavoli liberi in tutti e due. */
const comeTurni = (t: Turno | readonly Turno[]): readonly Turno[] => (typeof t === 'number' ? [t] : t);
const inTurni = (p: Pick<Prenotazione, 'turno' | 'tuttaSera'>, turni: readonly Turno[]) => turni.some((t) => nelTurno(p, t));

/** Posti che servono al tavolo: le persone più i seggioloni. */
export function postiRichiesti(p: Pick<Prenotazione, 'persone' | 'seggioloni'>): number {
  return p.persone + (p.seggioloni ?? 0);
}

/** Seggioloni già impegnati in un turno (o nel più pieno dei turni dati) dalle prenotazioni attive. */
export function seggioloniUsati(prenotazioni: Prenotazione[], turno: Turno | readonly Turno[], escludiId?: Id): number {
  return Math.max(
    ...comeTurni(turno).map((t) =>
      prenotazioni.filter((p) => p.id !== escludiId && nelTurno(p, t) && occupaTavoli(p)).reduce((n, p) => n + (p.seggioloni ?? 0), 0),
    ),
  );
}

/** Colori delle sedie fisse dei tavoli (le sedie aggiuntive non contano: si sceglie quale portare). */
export function coloriSedie(tavoli: Tavolo[]): Set<ColoreSedia> {
  const colori = new Set<ColoreSedia>();
  for (const t of tavoli) {
    for (const s of t.sedute) if (s.tipo === 'sedia' && s.colore && !s.aggiuntiva) colori.add(s.colore);
  }
  return colori;
}

/** Tavoli occupati in un turno (o in almeno uno dei turni dati), con la prenotazione che li occupa. */
export function tavoliOccupati(prenotazioni: Prenotazione[], turno: Turno | readonly Turno[], escludiId?: Id): Map<Id, Prenotazione> {
  const turni = comeTurni(turno);
  const occ = new Map<Id, Prenotazione>();
  for (const p of prenotazioni) {
    if (p.id === escludiId || !inTurni(p, turni) || !occupaTavoli(p)) continue;
    for (const id of p.tavoliIds) occ.set(id, p);
  }
  return occ;
}

/**
 * Prenotazioni che occupano già qualcuno dei tavoli scelti nello stesso turno. Per una prenotazione
 * "tutta la sera" si passano i suoi turni (`turniDi`).
 */
export function conflitti(
  tavoliIds: Id[],
  prenotazioni: Prenotazione[],
  turno: Turno | readonly Turno[],
  escludiId?: Id,
): Prenotazione[] {
  const occ = tavoliOccupati(prenotazioni, turno, escludiId);
  const trovate = new Set<Prenotazione>();
  for (const id of tavoliIds) {
    const p = occ.get(id);
    if (p) trovate.add(p);
  }
  return [...trovate];
}

function stessoInsieme(a: readonly Id[], b: readonly Id[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Sedie fisse sul lato più lungo di un tavolo (per i tavoloni: 3 i grandi, 2 i piccoli). */
function sedieLatoLungo(t: Tavolo): number {
  const lati = ['nord', 'sud', 'est', 'ovest'] as const;
  return Math.max(0, ...lati.map((l) => t.sedute.filter((x) => x.lato === l && x.tipo === 'sedia' && !x.aggiuntiva).reduce((n, x) => n + x.quantita, 0)));
}

/**
 * Posti di tavoli uniti in una sala con le unioni libere (sala tavoloni).
 * - Per lungo (uno dopo l'altro): la somma meno i due capotavola persi a ogni giunzione. Es. 8 + 6 − 2 = 12.
 * - A quadrato (affiancati sul lato lungo): restano i due lati lunghi esterni e tutti i capotavola.
 *   Es. due grandi: 3 + 3 + 2 + 2 = 10.
 * I tavoli in versi diversi non si uniscono in automatico (verrebbe una "T"); scelti a mano, si contano per lungo.
 */
export function postiUnioneTavoloni(tavoli: Tavolo[]): Posti {
  const somma = (f: (t: Tavolo) => number) => tavoli.reduce((n, t) => n + f(t), 0);
  if (modoUnione(tavoli) === 'quadrato') {
    const verticale = filaVerticale(tavoli);
    const ordinati = [...tavoli].sort((a, b) => (verticale ? a.y - b.y : a.x - b.x));
    // Ogni tavolo perde le sedie dei lati lunghi che toccano un altro tavolo.
    const persi = ordinati.reduce((n, t, i) => n + sedieLatoLungo(t) * ((i > 0 ? 1 : 0) + (i < ordinati.length - 1 ? 1 : 0)), 0);
    return { ideali: somma((t) => t.postiIdeali) - persi, max: somma((t) => t.postiMax) - persi };
  }
  const giunzioni = 2 * Math.max(0, tavoli.length - 1);
  return { ideali: somma((t) => t.postiIdeali) - giunzioni, max: somma((t) => t.postiMax) - giunzioni };
}

/** Posti di una combinazione qualsiasi di tavoli (anche scelta a mano). Con `sale` riconosce le unioni libere. */
export function postiCombinazione(tavoliIds: Id[], tavoli: Tavolo[], unioni: Unione[], sale?: Sala[]): Posti {
  if (tavoliIds.length === 0) return { ideali: 0, max: 0 };
  if (tavoliIds.length === 1) {
    const t = tavoli.find((x) => x.id === tavoliIds[0]);
    return t ? { ideali: t.postiIdeali, max: t.postiMax } : { ideali: 0, max: 0 };
  }
  const u = unioni.find((x) => stessoInsieme(x.tavoliIds, tavoliIds));
  if (u) return { ideali: u.postiIdeali, max: u.postiMax };
  const scelti = tavoli.filter((t) => tavoliIds.includes(t.id));
  const sala = sale?.find((x) => x.id === scelti[0]?.salaId);
  if (sala?.unioniLibere && scelti.every((t) => t.salaId === sala.id)) return postiUnioneTavoloni(scelti);
  return postiUnioneLibera(tavoliIds.length);
}

/** Nome da mostrare, come lo dicono i camerieri: "6", "10 + 9", "8 + 7". */
export function nomeCombinazione(tavoliIds: Id[], tavoli: Tavolo[], unioni: Unione[]): string {
  const scelti = tavoli.filter((t) => tavoliIds.includes(t.id)).sort((a, b) => a.ordine - b.ordine);
  const esatta = unioni.find((u) => stessoInsieme(u.tavoliIds, tavoliIds));
  if (esatta) return esatta.nome;
  const parti: string[] = [];
  const usate = new Set<Id>();
  for (const t of scelti) {
    const u = unioni.find((x) => x.tipo === 'standard' && x.tavoliIds.includes(t.id));
    if (u && u.tavoliIds.every((id) => tavoliIds.includes(id))) {
      if (!usate.has(u.id)) parti.push(u.nome);
      usate.add(u.id);
    } else if (u && u.nome === t.nome) {
      // Metà di un doppio con lo stesso nome del doppio intero (es. il 6 senza il 6b).
      parti.push(`${t.nome} (metà)`);
    } else {
      parti.push(t.nome);
    }
  }
  return parti.join(' + ');
}

export type TipoProposta = 'frequente' | 'standard' | 'singolo' | 'libera' | 'sala';

export interface Proposta {
  tavoliIds: Id[];
  salaId: Id;
  nome: string;
  tipo: TipoProposta;
  posti: Posti;
  /** Servono i posti massimi (stretti). */
  usaPostiMassimi: boolean;
  /** Usa una parte sola di un tavolo doppio. */
  divideDoppio: boolean;
}

export interface RichiestaAssegnazione {
  /** Posti richiesti: le persone più i seggioloni (vedi `postiRichiesti`). */
  persone: number;
  /** Turno, o tutti e due per una prenotazione che resta tutta la sera (`turniDi`). */
  turno: Turno | readonly Turno[];
  /** Sale in cui cercare, già in ordine di preferenza (vedi `saleDaConsiderare`). */
  sale: Sala[];
  tavoli: Tavolo[];
  unioni: Unione[];
  /** Seggioloni della prenotazione: se ce ne sono, sopra si preferiscono i tavoli centrali. */
  seggioloni?: number;
  /** Prenotazioni della stessa data. */
  prenotazioni: Prenotazione[];
  /** Prenotazione che si sta modificando: i suoi tavoli contano come liberi. */
  escludiPrenotazioneId?: Id;
  massimoProposte?: number;
}

/** Nella sala tavoloni un tavolo si dà solo a gruppi da almeno 4 persone: i più piccoli stanno sopra. */
export const MIN_PERSONE_TAVOLONI = 4;

/**
 * Sale in cui cercare, in ordine di preferenza. La sala tavoloni conta solo se aperta:
 * i gruppi grandi vanno prima lì, gli altri solo quando di sopra non c'è posto.
 */
export function saleDaConsiderare(
  sale: Sala[],
  opzioni: { persone: number; sogliaGruppoGrande: number; salaSottoAperta: boolean },
): Sala[] {
  const ordinate = [...sale].sort((a, b) => a.ordine - b.ordine);
  const sotto = ordinate.find((s) => s.id === ID_SALA_SOTTERRANEA);
  const altre = ordinate.filter((s) => s.id !== ID_SALA_SOTTERRANEA);
  if (!sotto || !opzioni.salaSottoAperta || opzioni.persone < MIN_PERSONE_TAVOLONI) return altre;
  return opzioni.persone >= opzioni.sogliaGruppoGrande ? [sotto, ...altre] : [...altre, sotto];
}

// Prima i tavoli che esistono già (doppi e singoli), poi le unioni: con 6 persone si riempiono prima il 6
// e il 7, e solo dopo si uniscono il 10 e il 9 (decisione del titolare, 2026-12-03).
const RANGO_TIPO: Record<TipoProposta, number> = { standard: 0, singolo: 1, frequente: 2, libera: 3, sala: 4 };

/** Sale con le unioni libere: oltre questo numero di tavoli liberi non si provano tutte le combinazioni. */
const MASSIMO_TAVOLI_UNIONI_LIBERE = 12;

/** Quanto sono sparsi i tavoli: somma delle distanze dei loro centri dal centro del gruppo. */
function distanzaTotale(tavoli: Tavolo[]): number {
  const centri = tavoli.map((t) => ({ x: t.x + t.larghezza / 2, y: t.y + t.altezza / 2 }));
  const mx = centri.reduce((n, c) => n + c.x, 0) / centri.length;
  const my = centri.reduce((n, c) => n + c.y, 0) / centri.length;
  return centri.reduce((n, c) => n + Math.hypot(c.x - mx, c.y - my), 0);
}

/** Limite di combinazioni esaminate, per sale molto grandi. */
const LIMITE_COMBINAZIONI = 5000;

interface Candidata extends Proposta {
  chiave: number[];
}

function candidateSala(sala: Sala, rangoSala: number, r: RichiestaAssegnazione, occ: Map<Id, Prenotazione>): Candidata[] {
  const tavoliSala = r.tavoli.filter((t) => t.salaId === sala.id && t.attivo);
  const out: Candidata[] = [];

  const aggiungi = (ids: Id[], tipo: TipoProposta, posti: Posti, divideDoppio: boolean, distanza = 0) => {
    if (posti.max < r.persone) return;
    const usati = tavoliSala.filter((t) => ids.includes(t.id));
    const usaPostiMassimi = posti.ideali < r.persone;
    const spreco = (usaPostiMassimi ? posti.max : posti.ideali) - r.persone;
    out.push({
      tavoliIds: usati.sort((a, b) => a.ordine - b.ordine).map((t) => t.id),
      salaId: sala.id,
      nome: nomeCombinazione(ids, r.tavoli, r.unioni),
      tipo,
      posti,
      usaPostiMassimi,
      divideDoppio,
      // Stringersi (posti massimi) solo se non c'è altro, in nessuna sala: prima di stringere al 4 un gruppo
      // da 5 si prova giù (2026-12-05).
      chiave: [
        usaPostiMassimi ? 1 : 0,
        rangoSala,
        // Con il seggiolone, nella sala principale prima i tavoli centrali: c'è spazio attorno (2026-12-05).
        (r.seggioloni ?? 0) > 0 && sala.id === ID_SALA_PRINCIPALE && !usati.every((t) => t.unibile) ? 1 : 0,
        spreco,
        posti.max - r.persone,
        divideDoppio ? 1 : 0,
        coloriSedie(usati).size > 1 ? 1 : 0,
        // Il 10 si unisce solo se le altre unioni non bastano: resta libero per chi arriva (2026-12-05).
        ids.length > 1 && ids.some((id) => TAVOLI_DA_TENERE_LIBERI.includes(id)) ? 1 : 0,
        RANGO_TIPO[tipo],
        ids.length,
        distanza,
        usati.filter((t) => t.unibile).length,
        Math.min(...usati.map((t) => t.ordine)),
      ],
    });
  };

  // Sala senza tavoli disegnati: si propone la sala, il tavolo si decide sul posto.
  if (tavoliSala.length === 0) {
    out.push({
      tavoliIds: [],
      salaId: sala.id,
      nome: sala.nome,
      tipo: 'sala',
      posti: { ideali: r.persone, max: r.persone },
      usaPostiMassimi: false,
      divideDoppio: false,
      chiave: [0, rangoSala, 0, 0, 0, 0, 0, 0, RANGO_TIPO.sala, 0, 0, 0, 0],
    });
    return out;
  }

  const liberi = tavoliSala.filter((t) => !occ.has(t.id));
  const liberiIds = new Set(liberi.map((t) => t.id));
  const unioniSala = r.unioni.filter((u) => u.tavoliIds.every((id) => tavoliSala.some((t) => t.id === id)));
  const standardDi = new Map<Id, Unione>();
  for (const u of unioniSala) if (u.tipo === 'standard') for (const id of u.tavoliIds) standardDi.set(id, u);
  const intatta = (u: Unione) => u.tavoliIds.every((id) => liberiIds.has(id));

  // Tavoli singoli (una metà di un doppio solo se si può dividere, o se è già diviso).
  for (const t of liberi) {
    const u = standardDi.get(t.id);
    if (!u) aggiungi([t.id], 'singolo', { ideali: t.postiIdeali, max: t.postiMax }, false);
    else if (!intatta(u)) aggiungi([t.id], 'singolo', { ideali: t.postiIdeali, max: t.postiMax }, false);
    else if (u.divisibile) aggiungi([t.id], 'singolo', { ideali: t.postiIdeali, max: t.postiMax }, true);
  }

  // Unioni salvate (doppi e unioni frequenti) con tutti i tavoli liberi.
  for (const u of unioniSala) {
    if (intatta(u)) aggiungi(u.tavoliIds, u.tipo, { ideali: u.postiIdeali, max: u.postiMax }, false);
  }

  // Sala con le unioni libere (sala tavoloni): ogni sera si uniscono i tavoli che servono, qualunque siano.
  // A parità di posti, i tavoli più vicini tra loro.
  if (sala.unioniLibere) {
    const n = liberi.length;
    if (n <= MASSIMO_TAVOLI_UNIONI_LIBERE) {
      for (let maschera = 1; maschera < 1 << n; maschera++) {
        const gruppo = liberi.filter((_, i) => maschera & (1 << i));
        // Solo tavoli nello stesso verso, per lungo o a quadrato: niente "T" (2026-12-05).
        if (gruppo.length < 2 || !modoUnione(gruppo)) continue;
        aggiungi(
          gruppo.map((t) => t.id),
          'libera',
          postiUnioneTavoloni(gruppo),
          false,
          Math.round(distanzaTotale(gruppo)),
        );
      }
    }
    return out;
  }

  // Unioni libere di tavoli centrali vicini e in fila, quanti ne servono con i posti ideali.
  const unibili = liberi.filter((t) => t.unibile);
  let necessari = 2;
  while (postiUnioneLibera(necessari).ideali < r.persone && necessari < unibili.length) necessari++;
  const perId = new Map(unibili.map((t) => [t.id, t]));
  const viciniDi = new Map(unibili.map((t) => [t.id, unibili.filter((o) => vicini(t, o)).map((o) => o.id)]));
  const visti = new Set<string>();
  let frontiera: Id[][] = unibili.map((t) => [t.id]);
  for (let n = 2; n <= necessari && frontiera.length > 0 && visti.size < LIMITE_COMBINAZIONI; n++) {
    const prossima: Id[][] = [];
    for (const gruppo of frontiera) {
      for (const id of gruppo) {
        for (const v of viciniDi.get(id) ?? []) {
          if (gruppo.includes(v)) continue;
          const nuovo = [...gruppo, v].sort();
          const chiave = nuovo.join('|');
          if (visti.has(chiave)) continue;
          visti.add(chiave);
          if (!inFila(nuovo.map((x) => perId.get(x)!))) continue;
          prossima.push(nuovo);
        }
      }
    }
    for (const gruppo of prossima) {
      if (unioniSala.some((u) => stessoInsieme(u.tavoliIds, gruppo))) continue; // già proposta sopra
      const spezzate = [...new Set(gruppo.map((id) => standardDi.get(id)).filter((u) => u !== undefined))].filter(
        (u) => intatta(u) && !u.tavoliIds.every((id) => gruppo.includes(id)),
      );
      if (spezzate.some((u) => !u.divisibile)) continue;
      aggiungi(gruppo, 'libera', postiUnioneLibera(gruppo.length), spezzate.length > 0);
    }
    frontiera = prossima;
  }

  return out;
}

function confronta(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** La prenotazione è attiva ma non ha ancora né un tavolo né una sala. */
export function daAssegnare(p: Prenotazione): boolean {
  return occupaTavoli(p) && p.tavoliIds.length === 0 && !p.salaId;
}

export interface Assegnazione {
  id: Id;
  tavoliIds: Id[];
  /** Solo per una sala senza tavoli disegnati (tavolo da decidere sul posto). */
  salaId?: Id;
  /** Sono i tavoli dell'ultima volta del cliente. */
  comeUltimaVolta: boolean;
}

export interface RichiestaAssegnaTutte {
  /** Prenotazioni della data: quelle già assegnate restano dove sono. */
  prenotazioni: Prenotazione[];
  sale: Sala[];
  tavoli: Tavolo[];
  unioni: Unione[];
  salaSottoAperta: boolean;
  sogliaGruppoGrande: number;
  /** Tavoli dell'ultima volta di ogni cliente, per id della prenotazione. */
  ultimaVolta?: ReadonlyMap<Id, Id[]>;
  /** Assegna solo queste prenotazioni (predefinito: tutte quelle da assegnare). */
  soloIds?: readonly Id[];
}

export interface EsitoAssegnaTutte {
  assegnate: Assegnazione[];
  /** Prenotazioni per cui nessuna combinazione automatica basta (sopra). */
  senzaTavolo: Id[];
  /** Gruppi grandi con la sala giù aperta: li sistema il personale, a mano (2026-12-08). */
  perGiu: Id[];
}

/**
 * Il gruppo va nella sala tavoloni, dove i tavoli si danno a mano (decisione del titolare, 2026-12-08): la sala
 * si dispone prima per la serata, poi si assegna. Vale con la sala aperta e dalla soglia del gruppo grande.
 */
export function daSistemareGiu(
  posti: number,
  sale: readonly Sala[],
  opzioni: { salaSottoAperta: boolean; sogliaGruppoGrande: number },
): boolean {
  return (
    opzioni.salaSottoAperta &&
    posti >= Math.max(opzioni.sogliaGruppoGrande, MIN_PERSONE_TAVOLONI) &&
    sale.some((s) => s.id === ID_SALA_SOTTERRANEA)
  );
}

/** Il tavolo dell'ultima volta va bene se è libero, basta e non spreca più di 2 posti. */
const SPRECO_MASSIMO_ULTIMA_VOLTA = 2;

/**
 * Assegna i tavoli a tutte le prenotazioni ancora senza, solo nella sala principale e nella saletta: la sala
 * tavoloni si assegna a mano (2026-12-08). Con la sala giù aperta i gruppi grandi restano a chi la sistema
 * (`perGiu`). Prima i gruppi più grandi (hanno meno scelta), poi in ordine di orario. Ogni cliente abituale
 * riprende il tavolo dell'ultima volta se è libero e adatto; altrimenti si usa la prima proposta di
 * `suggerisciTavoli`, con le stesse regole del modulo.
 */
export function assegnaTutte(r: RichiestaAssegnaTutte): EsitoAssegnaTutte {
  const lavoro = r.prenotazioni.map((p) => ({ ...p }));
  const daFare = lavoro
    .filter((p) => daAssegnare(p) && (!r.soloIds || r.soloIds.includes(p.id)))
    .sort(
      (a, b) =>
        postiRichiesti(b) - postiRichiesti(a) ||
        // A parità di posti prima chi ha il seggiolone: così trova libero un tavolo centrale.
        Math.min(1, b.seggioloni ?? 0) - Math.min(1, a.seggioloni ?? 0) ||
        minutiSerata(a.ora) - minutiSerata(b.ora) ||
        a.creataIl.localeCompare(b.creataIl),
    );
  const esito: EsitoAssegnaTutte = { assegnate: [], senzaTavolo: [], perGiu: [] };

  for (const p of daFare) {
    const posti = postiRichiesti(p);
    if (daSistemareGiu(posti, r.sale, r)) {
      esito.perGiu.push(p.id);
      continue;
    }
    // Mai giù in automatico: solo le sale di sopra.
    const sale = saleDaConsiderare(r.sale, { persone: posti, sogliaGruppoGrande: r.sogliaGruppoGrande, salaSottoAperta: false });

    const prima = r.ultimaVolta?.get(p.id) ?? [];
    const tavoliPrima = r.tavoli.filter((t) => prima.includes(t.id));
    const ultimaVoltaVaBene =
      prima.length > 0 &&
      tavoliPrima.length === prima.length &&
      tavoliPrima.every((t) => t.attivo && t.salaId === tavoliPrima[0]!.salaId) &&
      sale.some((s) => s.id === tavoliPrima[0]!.salaId) &&
      conflitti(prima, lavoro, turniDi(p), p.id).length === 0 &&
      (() => {
        const c = postiCombinazione(prima, r.tavoli, r.unioni, r.sale);
        return c.max >= posti && c.ideali - posti <= SPRECO_MASSIMO_ULTIMA_VOLTA;
      })();

    let scelta: Assegnazione | undefined;
    if (ultimaVoltaVaBene) {
      scelta = { id: p.id, tavoliIds: prima, comeUltimaVolta: true };
    } else {
      const [migliore] = suggerisciTavoli({
        persone: posti,
        seggioloni: p.seggioloni ?? 0,
        turno: turniDi(p),
        sale,
        tavoli: r.tavoli,
        unioni: r.unioni,
        prenotazioni: lavoro,
        escludiPrenotazioneId: p.id,
        massimoProposte: 1,
      });
      if (migliore) {
        scelta = {
          id: p.id,
          tavoliIds: migliore.tavoliIds,
          ...(migliore.tavoliIds.length === 0 ? { salaId: migliore.salaId } : {}),
          comeUltimaVolta: false,
        };
      }
    }

    if (!scelta) {
      esito.senzaTavolo.push(p.id);
      continue;
    }
    p.tavoliIds = scelta.tavoliIds;
    if (scelta.salaId) p.salaId = scelta.salaId;
    esito.assegnate.push(scelta);
  }
  return esito;
}

/** Proposte di tavoli per la prenotazione, dalla migliore. Vuoto se nessuna combinazione automatica basta. */
export function suggerisciTavoli(r: RichiestaAssegnazione): Proposta[] {
  if (!Number.isInteger(r.persone) || r.persone < 1) return [];
  const occ = tavoliOccupati(r.prenotazioni, r.turno, r.escludiPrenotazioneId);
  const tutte = r.sale.flatMap((s, i) => candidateSala(s, i, r, occ));
  tutte.sort((a, b) => confronta(a.chiave, b.chiave));
  const proposte: Proposta[] = [];
  const viste = new Set<string>();
  for (const { chiave: _c, ...p } of tutte) {
    const k = `${p.salaId}:${p.tavoliIds.join('|')}`;
    if (viste.has(k)) continue;
    viste.add(k);
    proposte.push(p);
    if (proposte.length >= (r.massimoProposte ?? 5)) break;
  }
  return proposte;
}
