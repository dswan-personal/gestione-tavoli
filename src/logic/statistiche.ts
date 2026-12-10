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

/** Quanto restano a tavola, in media (minuti interi), e su quante prenotazioni è misurato. */
export interface Durata {
  etichetta: string;
  minuti: number;
  conteggio: number;
}

/**
 * Tempi a tavola fuori da questi limiti (minuti) non si contano: tasti premuti per sbaglio, o "Andati via"
 * segnato il giorno dopo.
 */
export const DURATA_MINIMA = 10;
export const DURATA_MASSIMA = 5 * 60;

/** Minuti tra "Arrivati" e "Andati via", se la prenotazione li ha tutti e due e sono credibili. */
export function minutiATavola(p: Pick<Prenotazione, 'stato' | 'arrivatoAlle' | 'andatoViaAlle'>): number | null {
  if (p.stato !== 'andato_via' || !p.arrivatoAlle || !p.andatoViaAlle) return null;
  const minuti = (Date.parse(p.andatoViaAlle) - Date.parse(p.arrivatoAlle)) / 60000;
  if (!Number.isFinite(minuti) || minuti < DURATA_MINIMA || minuti > DURATA_MASSIMA) return null;
  return minuti;
}

/** "1 h 25 min", "50 min". */
export function testoDurata(minuti: number): string {
  const m = Math.round(minuti);
  const h = Math.floor(m / 60);
  return h === 0 ? `${m} min` : m % 60 === 0 ? `${h} h` : `${h} h ${m % 60} min`;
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
  /** Tempo medio a tavola di tutte le prenotazioni misurate (`null` se nessuna). */
  durataMedia: Durata | null;
  /** Tempo medio a tavola per tavolo (come lo chiamano i camerieri), dal più lungo. */
  duratePerTavolo: Durata[];
  /** Tempo medio a tavola per numero di persone ("2 persone"), dai gruppi più piccoli. */
  duratePerPersone: Durata[];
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
  const durate = new Map<string, { somma: number; conteggio: number }>();
  const duratePersone = new Map<number, { somma: number; conteggio: number }>();
  let sommaDurate = 0;
  let misurate = 0;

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
    const minuti = minutiATavola(p);
    if (minuti !== null) {
      sommaDurate += minuti;
      misurate++;
      const dp = duratePersone.get(p.persone) ?? { somma: 0, conteggio: 0 };
      dp.somma += minuti;
      dp.conteggio++;
      duratePersone.set(p.persone, dp);
      if (p.tavoliIds.length > 0) {
        const chiave = nomeCombinazione(p.tavoliIds, tavoli, unioni);
        const d = durate.get(chiave) ?? { somma: 0, conteggio: 0 };
        d.somma += minuti;
        d.conteggio++;
        durate.set(chiave, d);
      }
    }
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
    durataMedia: misurate ? { etichetta: 'Tutti', minuti: Math.round(sommaDurate / misurate), conteggio: misurate } : null,
    duratePerTavolo: [...durate]
      .map(([etichetta, d]) => ({ etichetta, minuti: Math.round(d.somma / d.conteggio), conteggio: d.conteggio }))
      .sort((a, b) => b.minuti - a.minuti || b.conteggio - a.conteggio),
    duratePerPersone: [...duratePersone]
      .sort(([a], [b]) => a - b)
      .map(([n, d]) => ({
        etichetta: n === 1 ? '1 persona' : `${n} persone`,
        minuti: Math.round(d.somma / d.conteggio),
        conteggio: d.conteggio,
      })),
  };
}
