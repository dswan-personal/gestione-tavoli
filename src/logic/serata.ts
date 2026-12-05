// Riepilogo della serata in corso: contatori, ritardi, tavoli liberi. Funzioni pure.

import { VENUTI, type Id, type Prenotazione, type Tavolo, type Unione } from '../data/tipi';
import { tavoliOccupati } from './assegnazioneTavoli';
import { minutiSerata } from './date';

/** Minuti dopo l'orario prenotato oltre i quali una prenotazione in attesa è "in ritardo". */
export const MINUTI_RITARDO = 15;

export interface Riepilogo {
  personeAttese: number;
  personeArrivate: number;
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
 * Unità di tavoli come le contano i camerieri: un doppio intero è un tavolo solo.
 * Le metà di un doppio già diviso (una occupata, l'altra no) contano a parte.
 */
function unitaTavoli(tavoli: Tavolo[], unioni: Unione[], occupati: ReadonlySet<Id>): Id[][] {
  const attivi = tavoli.filter((t) => t.attivo);
  const ids = new Set(attivi.map((t) => t.id));
  const unita: Id[][] = [];
  const usati = new Set<Id>();
  for (const u of unioni) {
    if (u.tipo !== 'standard' || !u.tavoliIds.every((id) => ids.has(id))) continue;
    const occ = u.tavoliIds.filter((id) => occupati.has(id));
    if (occ.length === 0 || occ.length === u.tavoliIds.length) unita.push(u.tavoliIds);
    else for (const id of u.tavoliIds) unita.push([id]);
    u.tavoliIds.forEach((id) => usati.add(id));
  }
  for (const t of attivi) if (!usati.has(t.id)) unita.push([t.id]);
  return unita;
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
  const occupati = new Set(tavoliOccupati(prenotazioni, turno).keys());
  const unita = unitaTavoli(tavoli, unioni, occupati);
  return {
    personeAttese: somma(attesa),
    personeArrivate: somma(arrivati),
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
