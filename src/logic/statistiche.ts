// Statistiche su un insieme di prenotazioni. Funzioni pure.

import { VENUTI, type Prenotazione, type Tavolo, type Unione } from '../data/tipi';
import { nomeCombinazione } from './assegnazioneTavoli';
import { minutiSerata } from './date';

export const GIORNI_SETTIMANA = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'] as const;

export const FASCE_GRUPPO = [
  { etichetta: '1–2', min: 1, max: 2 },
  { etichetta: '3–4', min: 3, max: 4 },
  { etichetta: '5–6', min: 5, max: 6 },
  { etichetta: '7–9', min: 7, max: 9 },
  { etichetta: '10+', min: 10, max: Infinity },
] as const;

export interface Voce {
  etichetta: string;
  prenotazioni: number;
  persone: number;
}

export interface Statistiche {
  /** Prenotazioni non cancellate. */
  prenotazioni: number;
  persone: number;
  mediaPersone: number;
  arrivate: number;
  nonPresentati: number;
  /** Percentuale di non presentati sulle prenotazioni concluse (arrivate + non presentate), 0–100. */
  percentualeNonPresentati: number;
  cancellate: number;
  serateConPrenotazioni: number;
  perGiornoSettimana: Voce[];
  perGrandezza: Voce[];
  /** Per mezz'ora, solo le fasce con almeno una prenotazione, in ordine di orario. */
  perOrario: Voce[];
  giorniPiuPieni: Voce[];
  tavoliPiuUsati: Voce[];
}

function giornoSettimana(data: string): number {
  const [a, m, g] = data.split('-').map(Number) as [number, number, number];
  return (new Date(a, m - 1, g).getDay() + 6) % 7;
}

function fasciaOraria(ora: string): string {
  const [h, m] = ora.split(':') as [string, string];
  return `${h}:${Number(m) < 30 ? '00' : '30'}`;
}

function aggiungi(m: Map<string, Voce>, chiave: string, p: Prenotazione) {
  const v = m.get(chiave) ?? { etichetta: chiave, prenotazioni: 0, persone: 0 };
  v.prenotazioni++;
  v.persone += p.persone;
  m.set(chiave, v);
}

export function calcolaStatistiche(tutte: Prenotazione[], tavoli: Tavolo[], unioni: Unione[]): Statistiche {
  const valide = tutte.filter((p) => p.stato !== 'cancellata');
  const persone = valide.reduce((s, p) => s + p.persone, 0);
  const arrivate = valide.filter((p) => VENUTI.includes(p.stato)).length;
  const nonPresentati = valide.filter((p) => p.stato === 'non_presentato').length;
  const concluse = arrivate + nonPresentati;

  const settimana = GIORNI_SETTIMANA.map((g) => ({ etichetta: g, prenotazioni: 0, persone: 0 }));
  const grandezza = FASCE_GRUPPO.map((f) => ({ etichetta: f.etichetta, prenotazioni: 0, persone: 0 }));
  const orari = new Map<string, Voce>();
  const giorni = new Map<string, Voce>();
  const tavoliUsati = new Map<string, Voce>();

  for (const p of valide) {
    const g = settimana[giornoSettimana(p.data)]!;
    g.prenotazioni++;
    g.persone += p.persone;
    const i = FASCE_GRUPPO.findIndex((f) => p.persone >= f.min && p.persone <= f.max);
    const f = grandezza[i]!;
    f.prenotazioni++;
    f.persone += p.persone;
    aggiungi(orari, fasciaOraria(p.ora), p);
    aggiungi(giorni, p.data, p);
    if (p.tavoliIds.length > 0) aggiungi(tavoliUsati, nomeCombinazione(p.tavoliIds, tavoli, unioni), p);
  }

  const perNumero = (a: Voce, b: Voce) => b.persone - a.persone || b.prenotazioni - a.prenotazioni;
  return {
    prenotazioni: valide.length,
    persone,
    mediaPersone: valide.length ? Math.round((persone / valide.length) * 10) / 10 : 0,
    arrivate,
    nonPresentati,
    percentualeNonPresentati: concluse ? Math.round((nonPresentati / concluse) * 100) : 0,
    cancellate: tutte.length - valide.length,
    serateConPrenotazioni: giorni.size,
    perGiornoSettimana: settimana,
    perGrandezza: grandezza,
    perOrario: [...orari.values()].sort((a, b) => minutiSerata(a.etichetta) - minutiSerata(b.etichetta)),
    giorniPiuPieni: [...giorni.values()].sort(perNumero).slice(0, 5),
    tavoliPiuUsati: [...tavoliUsati.values()].sort((a, b) => b.prenotazioni - a.prenotazioni || b.persone - a.persone).slice(0, 5),
  };
}
