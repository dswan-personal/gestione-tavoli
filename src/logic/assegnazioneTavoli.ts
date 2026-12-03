// Suggerimento dei tavoli per una prenotazione. Funzioni pure: nessun accesso ai dati.
//
// Regole concordate (fase 2):
// - Un tavolo è occupato solo nel turno della sua prenotazione (in attesa o arrivata).
// - Prima le soluzioni che bastano con i posti ideali; i posti massimi solo se non c'è altro.
// - A parità: meno posti sprecati, poi niente tavoli doppi divisi, poi unione frequente → tavolo doppio →
//   tavolo singolo → unione libera, poi i tavoli a muro (i centrali restano liberi per le unioni),
//   infine l'ordine dei camerieri.
// - I tavoli a muro non si dividono e non si uniscono in automatico (solo a mano).
// - I tavoli centrali ("unibili") si uniscono in automatico se sono vicini e in fila.
// - Gruppi grandi: se la sala sotterranea è aperta vanno prima lì, altrimenti si uniscono i centrali.
// - Ogni seggiolone occupa un posto ("3+1" = 4 posti). Al massimo i seggioloni del locale per turno.
// - Unendo tavoli, a parità di posti si preferiscono sedie dello stesso colore.

import { ID_SALA_SOTTERRANEA } from '../data/datiIniziali';
import type { ColoreSedia, Id, Prenotazione, Sala, Tavolo, Unione } from '../data/tipi';
import { inFila, vicini } from './piantina';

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

/** Posti che servono al tavolo: le persone più i seggioloni. */
export function postiRichiesti(p: Pick<Prenotazione, 'persone' | 'seggioloni'>): number {
  return p.persone + (p.seggioloni ?? 0);
}

/** Seggioloni già impegnati in un turno dalle prenotazioni attive. */
export function seggioloniUsati(prenotazioni: Prenotazione[], turno: 1 | 2, escludiId?: Id): number {
  return prenotazioni
    .filter((p) => p.id !== escludiId && p.turno === turno && occupaTavoli(p))
    .reduce((n, p) => n + (p.seggioloni ?? 0), 0);
}

/** Colori delle sedie fisse dei tavoli (le sedie aggiuntive non contano: si sceglie quale portare). */
export function coloriSedie(tavoli: Tavolo[]): Set<ColoreSedia> {
  const colori = new Set<ColoreSedia>();
  for (const t of tavoli) {
    for (const s of t.sedute) if (s.tipo === 'sedia' && s.colore && !s.aggiuntiva) colori.add(s.colore);
  }
  return colori;
}

/** Tavoli occupati in un turno, con la prenotazione che li occupa. */
export function tavoliOccupati(prenotazioni: Prenotazione[], turno: 1 | 2, escludiId?: Id): Map<Id, Prenotazione> {
  const occ = new Map<Id, Prenotazione>();
  for (const p of prenotazioni) {
    if (p.id === escludiId || p.turno !== turno || !occupaTavoli(p)) continue;
    for (const id of p.tavoliIds) occ.set(id, p);
  }
  return occ;
}

/** Prenotazioni che occupano già qualcuno dei tavoli scelti nello stesso turno. */
export function conflitti(
  tavoliIds: Id[],
  prenotazioni: Prenotazione[],
  turno: 1 | 2,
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

/** Posti di una combinazione qualsiasi di tavoli (anche scelta a mano). */
export function postiCombinazione(tavoliIds: Id[], tavoli: Tavolo[], unioni: Unione[]): Posti {
  if (tavoliIds.length === 0) return { ideali: 0, max: 0 };
  if (tavoliIds.length === 1) {
    const t = tavoli.find((x) => x.id === tavoliIds[0]);
    return t ? { ideali: t.postiIdeali, max: t.postiMax } : { ideali: 0, max: 0 };
  }
  const u = unioni.find((x) => stessoInsieme(x.tavoliIds, tavoliIds));
  if (u) return { ideali: u.postiIdeali, max: u.postiMax };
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
  turno: 1 | 2;
  /** Sale in cui cercare, già in ordine di preferenza (vedi `saleDaConsiderare`). */
  sale: Sala[];
  tavoli: Tavolo[];
  unioni: Unione[];
  /** Prenotazioni della stessa data. */
  prenotazioni: Prenotazione[];
  /** Prenotazione che si sta modificando: i suoi tavoli contano come liberi. */
  escludiPrenotazioneId?: Id;
  massimoProposte?: number;
}

/**
 * Sale in cui cercare, in ordine di preferenza. La sala sotterranea conta solo se aperta:
 * i gruppi grandi vanno prima lì, gli altri solo quando di sopra non c'è posto.
 */
export function saleDaConsiderare(
  sale: Sala[],
  opzioni: { persone: number; sogliaGruppoGrande: number; salaSottoAperta: boolean },
): Sala[] {
  const ordinate = [...sale].sort((a, b) => a.ordine - b.ordine);
  const sotto = ordinate.find((s) => s.id === ID_SALA_SOTTERRANEA);
  const altre = ordinate.filter((s) => s.id !== ID_SALA_SOTTERRANEA);
  if (!sotto || !opzioni.salaSottoAperta) return altre;
  return opzioni.persone >= opzioni.sogliaGruppoGrande ? [sotto, ...altre] : [...altre, sotto];
}

const RANGO_TIPO: Record<TipoProposta, number> = { frequente: 0, standard: 1, singolo: 2, libera: 3, sala: 4 };

/** Limite di combinazioni esaminate, per sale molto grandi. */
const LIMITE_COMBINAZIONI = 5000;

interface Candidata extends Proposta {
  chiave: number[];
}

function candidateSala(sala: Sala, rangoSala: number, r: RichiestaAssegnazione, occ: Map<Id, Prenotazione>): Candidata[] {
  const tavoliSala = r.tavoli.filter((t) => t.salaId === sala.id && t.attivo);
  const out: Candidata[] = [];

  const aggiungi = (ids: Id[], tipo: TipoProposta, posti: Posti, divideDoppio: boolean) => {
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
      chiave: [
        rangoSala,
        usaPostiMassimi ? 1 : 0,
        spreco,
        posti.max - r.persone,
        divideDoppio ? 1 : 0,
        coloriSedie(usati).size > 1 ? 1 : 0,
        RANGO_TIPO[tipo],
        ids.length,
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
      chiave: [rangoSala, 0, 0, 0, 0, 0, RANGO_TIPO.sala, 0, 0, 0],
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
