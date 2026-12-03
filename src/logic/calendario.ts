// Calendario mensile e periodi per le statistiche. Funzioni pure, date "AAAA-MM-GG" locali.

import type { Prenotazione } from '../data/tipi';
import { dataLocale } from './date';

export interface GiornoCalendario {
  data: string;
  giorno: number;
  /** Il giorno appartiene al mese mostrato (gli altri riempiono la prima e l'ultima settimana). */
  delMese: boolean;
}

/** Settimane del mese (da lunedì a domenica). `mese` va da 1 a 12. */
export function settimaneDelMese(anno: number, mese: number): GiornoCalendario[][] {
  const primo = new Date(anno, mese - 1, 1);
  const spostamento = (primo.getDay() + 6) % 7; // lunedì = 0
  const inizio = new Date(anno, mese - 1, 1 - spostamento);
  const settimane: GiornoCalendario[][] = [];
  for (let s = 0; s < 6; s++) {
    const settimana: GiornoCalendario[] = [];
    for (let g = 0; g < 7; g++) {
      const d = new Date(inizio.getFullYear(), inizio.getMonth(), inizio.getDate() + s * 7 + g);
      settimana.push({ data: dataLocale(d), giorno: d.getDate(), delMese: d.getMonth() === mese - 1 });
    }
    if (s > 0 && !settimana.some((x) => x.delMese)) break;
    settimane.push(settimana);
  }
  return settimane;
}

export function primoDelMese(anno: number, mese: number): string {
  return dataLocale(new Date(anno, mese - 1, 1));
}

export function ultimoDelMese(anno: number, mese: number): string {
  return dataLocale(new Date(anno, mese, 0));
}

/** Mese spostato di `n` (anche negativo): { anno, mese }. */
export function spostaMese(anno: number, mese: number, n: number): { anno: number; mese: number } {
  const d = new Date(anno, mese - 1 + n, 1);
  return { anno: d.getFullYear(), mese: d.getMonth() + 1 };
}

export function nomeMese(anno: number, mese: number): string {
  return new Date(anno, mese - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
}

export interface RiassuntoGiorno {
  prenotazioni: number;
  persone: number;
}

/** Prenotazioni e persone per giorno (le cancellate non contano). */
export function riassuntoPerGiorno(prenotazioni: Prenotazione[]): Map<string, RiassuntoGiorno> {
  const m = new Map<string, RiassuntoGiorno>();
  for (const p of prenotazioni) {
    if (p.stato === 'cancellata') continue;
    const r = m.get(p.data) ?? { prenotazioni: 0, persone: 0 };
    r.prenotazioni++;
    r.persone += p.persone;
    m.set(p.data, r);
  }
  return m;
}

export type Periodo = 'mese' | 'mese-precedente' | 'ultimi-30' | 'anno';

export const NOMI_PERIODO: Record<Periodo, string> = {
  mese: 'Questo mese',
  'mese-precedente': 'Mese scorso',
  'ultimi-30': 'Ultimi 30 giorni',
  anno: "Quest'anno",
};

/** Intervallo di date (inclusi) di un periodo, rispetto a `oggi`. */
export function intervalloPeriodo(periodo: Periodo, oggi: Date = new Date()): { da: string; a: string } {
  const a = oggi.getFullYear();
  const m = oggi.getMonth() + 1;
  switch (periodo) {
    case 'mese':
      return { da: primoDelMese(a, m), a: ultimoDelMese(a, m) };
    case 'mese-precedente': {
      const p = spostaMese(a, m, -1);
      return { da: primoDelMese(p.anno, p.mese), a: ultimoDelMese(p.anno, p.mese) };
    }
    case 'ultimi-30':
      return { da: dataLocale(new Date(a, m - 1, oggi.getDate() - 29)), a: dataLocale(oggi) };
    case 'anno':
      return { da: `${a}-01-01`, a: `${a}-12-31` };
  }
}
