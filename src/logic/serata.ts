// Riepilogo della serata in corso: contatori, ritardi, tavoli liberi. Funzioni pure.

import { VENUTI, type Id, type Prenotazione, type Tavolo, type Unione } from '../data/tipi';
import { tavoliOccupati } from './assegnazioneTavoli';
import { normalizzaNome } from './clienti';
import { minutiSerata } from './date';
import { tavoliDaSpostareInsieme } from './piantina';

/** Minuti dopo l'orario prenotato oltre i quali una prenotazione in attesa è "in ritardo". */
export const MINUTI_RITARDO = 15;

export interface Riepilogo {
  personeAttese: number;
  personeArrivate: number;
  /** Persone a tavola adesso: arrivate e non ancora andate via (quelle della colonna "Arrivati"). */
  personeATavola: number;
  prenotazioniDaArrivare: number;
  prenotazioniArrivate: number;
  nonPresentati: number;
  /** Tavoli liberi come li contano i camerieri (un doppio intero conta uno). */
  tavoliLiberi: number;
  tavoliTotali: number;
  /** Prenotazioni in attesa senza tavolo né sala. */
  daAssegnare: number;
}

/**
 * Unità di tavoli come le contano i camerieri: dei tavoli uniti sono un tavolo solo (2026-12-08). Uniti vuol dire:
 * un doppio, un'unione con i tavoli attaccati (anche disposta solo per la serata) o i tavoli dati insieme a una
 * prenotazione. Un doppio o un'unione con le metà a prenotazioni diverse (o una sola metà occupata) conta a parte.
 */
function unitaTavoli(tavoli: Tavolo[], unioni: Unione[], occupati: ReadonlyMap<Id, Prenotazione>): Id[][] {
  const attivi = tavoli.filter((t) => t.attivo);
  const ids = new Set(attivi.map((t) => t.id));
  const capo = new Map<Id, Id>(attivi.map((t) => [t.id, t.id]));
  const trova = (id: Id): Id => {
    let x = id;
    while (capo.get(x) !== x) x = capo.get(x)!;
    return x;
  };
  const unisci = (lista: readonly Id[]) => {
    const dentro = lista.filter((id) => ids.has(id));
    for (const id of dentro.slice(1)) capo.set(trova(id), trova(dentro[0]!));
  };
  for (const u of unioni) {
    if (!u.tavoliIds.every((id) => ids.has(id))) continue;
    // Un'unione frequente conta come un tavolo solo se i tavoli sono davvero attaccati.
    if (u.tipo !== 'standard' && tavoliDaSpostareInsieme(u.tavoliIds[0]!, attivi, [u]).length < u.tavoliIds.length) continue;
    const chi = new Set(u.tavoliIds.map((id) => occupati.get(id)?.id ?? ''));
    if (chi.size === 1) unisci(u.tavoliIds);
  }
  for (const p of new Set(occupati.values())) if (p.tavoliIds.length > 1) unisci(p.tavoliIds);
  const gruppi = new Map<Id, Id[]>();
  for (const t of attivi) {
    const c = trova(t.id);
    gruppi.set(c, [...(gruppi.get(c) ?? []), t.id]);
  }
  return [...gruppi.values()];
}

export function riepilogoSerata(
  prenotazioni: Prenotazione[],
  turno: 1 | 2,
  tavoli: Tavolo[],
  unioni: Unione[],
): Riepilogo {
  const delTurno = prenotazioni.filter((p) => p.turno === turno);
  const somma = (lista: Prenotazione[]) => lista.reduce((s, p) => s + p.persone, 0);
  const attesa = delTurno.filter((p) => p.stato === 'in_attesa');
  const arrivati = delTurno.filter((p) => VENUTI.includes(p.stato));
  const occupati = tavoliOccupati(prenotazioni, turno);
  const unita = unitaTavoli(tavoli, unioni, occupati);
  return {
    personeAttese: somma(attesa),
    personeArrivate: somma(arrivati),
    personeATavola: somma(delTurno.filter((p) => p.stato === 'arrivato')),
    prenotazioniDaArrivare: attesa.length,
    prenotazioniArrivate: arrivati.length,
    nonPresentati: delTurno.filter((p) => p.stato === 'non_presentato').length,
    tavoliLiberi: unita.filter((u) => u.every((id) => !occupati.has(id))).length,
    tavoliTotali: unita.length,
    daAssegnare: attesa.filter((p) => p.tavoliIds.length === 0 && !p.salaId).length,
  };
}

/** Minuti di ritardo di una prenotazione in attesa rispetto a `oraAttuale` ("HH:MM"); 0 se non è in ritardo. */
export function minutiRitardo(p: Prenotazione, oraAttuale: string): number {
  if (p.stato !== 'in_attesa') return 0;
  const r = minutiSerata(oraAttuale) - minutiSerata(p.ora);
  return r > MINUTI_RITARDO ? r : 0;
}

/** Orario attuale "HH:MM". */
export function oraAttuale(d: Date = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Orario attuale arrotondato ai 5 minuti (per i clienti senza prenotazione). */
export function oraArrotondata(d: Date = new Date()): string {
  const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 5) * 5;
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * La prenotazione corrisponde a quello che si cerca (2026-12-08): una parte del nome (senza maiuscole né accenti)
 * o, se si scrivono cifre, una parte del telefono. Testo vuoto: corrispondono tutte.
 */
export function corrispondeRicerca(p: Pick<Prenotazione, 'nome' | 'telefono'>, testo: string): boolean {
  const q = normalizzaNome(testo);
  if (q === '') return true;
  if (normalizzaNome(p.nome).includes(q)) return true;
  const cifre = testo.replace(/\D/g, '');
  return cifre.length >= 3 && cifre.length === testo.replace(/[\s+]/g, '').length && (p.telefono ?? '').replace(/\D/g, '').includes(cifre);
}

/**
 * Doppio turno: tavoli occupati nel turno visto che hanno anche una prenotazione (diversa) nell'altro turno.
 * Per ogni tavolo dà la prenotazione dell'altro turno. Chi resta tutta la sera è una prenotazione sola: non conta.
 */
export function prenotazioniAltroTurno(prenotazioni: Prenotazione[], turno: 1 | 2): Map<Id, Prenotazione> {
  const qui = tavoliOccupati(prenotazioni, turno);
  const altro = tavoliOccupati(prenotazioni, turno === 1 ? 2 : 1);
  const doppie = new Map<Id, Prenotazione>();
  for (const [id, p] of qui) {
    const a = altro.get(id);
    if (a && a.id !== p.id) doppie.set(id, a);
  }
  return doppie;
}

/**
 * Doppio turno, piantina del 1° turno: tavoli liberati da chi del 1° turno è andato via e che hanno una prenotazione
 * del 2° turno (ancora da arrivare o già arrivata). Su quei tavoli si mostra la prenotazione del 2° turno
 * (2026-12-10, dal titolare). Per ogni tavolo dà la prenotazione del 2° turno.
 */
export function secondoTurnoDopoAndatiVia(prenotazioni: Prenotazione[]): Map<Id, Prenotazione> {
  const primo = tavoliOccupati(prenotazioni, 1);
  const secondo = tavoliOccupati(prenotazioni, 2);
  const lasciati = new Set(prenotazioni.filter((p) => p.turno === 1 && p.stato === 'andato_via').flatMap((p) => p.tavoliIds));
  const dopo = new Map<Id, Prenotazione>();
  for (const [id, p] of secondo) if (lasciati.has(id) && !primo.has(id)) dopo.set(id, p);
  return dopo;
}
