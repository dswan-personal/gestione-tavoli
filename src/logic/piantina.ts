// Geometria della piantina: ingombri, vicinanza dei tavoli, griglia di aggancio.

import type { Tavolo, Unita } from '../data/tipi';

export interface Rettangolo {
  x: Unita;
  y: Unita;
  larghezza: Unita;
  altezza: Unita;
}

/** Passo della griglia a cui si agganciano i tavoli quando vengono trascinati. */
export const PASSO_GRIGLIA = 5;

/** Distanza massima (cm) tra due tavoli in fila perché si possano unire avvicinandoli. */
export const DISTANZA_UNIONE = 120;

/** Ingombro sulla piantina, tenendo conto della rotazione (ruota attorno al centro). */
export function ingombro(t: Rettangolo & { rotazione?: number }): Rettangolo {
  if (t.rotazione !== 90 && t.rotazione !== 270) return { x: t.x, y: t.y, larghezza: t.larghezza, altezza: t.altezza };
  const cx = t.x + t.larghezza / 2;
  const cy = t.y + t.altezza / 2;
  return { x: cx - t.altezza / 2, y: cy - t.larghezza / 2, larghezza: t.altezza, altezza: t.larghezza };
}

function sovrapposizione(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

function distanza(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, b0 - a1, a0 - b1);
}

/** I due ingombri stanno nella stessa colonna (si sovrappongono per almeno metà in orizzontale). */
export function stessaColonna(a: Rettangolo, b: Rettangolo): boolean {
  const s = sovrapposizione(a.x, a.x + a.larghezza, b.x, b.x + b.larghezza);
  return s >= Math.min(a.larghezza, b.larghezza) / 2;
}

/** I due ingombri stanno nella stessa riga (si sovrappongono per almeno metà in verticale). */
export function stessaRiga(a: Rettangolo, b: Rettangolo): boolean {
  const s = sovrapposizione(a.y, a.y + a.altezza, b.y, b.y + b.altezza);
  return s >= Math.min(a.altezza, b.altezza) / 2;
}

/** Due tavoli sono vicini se stanno nella stessa sala, in fila, a meno di DISTANZA_UNIONE. */
export function vicini(a: Tavolo, b: Tavolo): boolean {
  if (a.salaId !== b.salaId || a.id === b.id) return false;
  const ra = ingombro(a);
  const rb = ingombro(b);
  if (stessaColonna(ra, rb)) return distanza(ra.y, ra.y + ra.altezza, rb.y, rb.y + rb.altezza) <= DISTANZA_UNIONE;
  if (stessaRiga(ra, rb)) return distanza(ra.x, ra.x + ra.larghezza, rb.x, rb.x + rb.larghezza) <= DISTANZA_UNIONE;
  return false;
}

/** Tutti i tavoli sono in un'unica fila (stessa colonna o stessa riga). */
export function inFila(tavoli: Tavolo[]): boolean {
  const r = tavoli.map(ingombro);
  const tutte = (f: (a: Rettangolo, b: Rettangolo) => boolean) => r.every((a) => r.every((b) => a === b || f(a, b)));
  return tutte(stessaColonna) || tutte(stessaRiga);
}

export function aggancia(v: number, passo: number = PASSO_GRIGLIA): number {
  return Math.round(v / passo) * passo;
}

/** Riquadro che contiene tutti i rettangoli. */
export function contorno(r: Rettangolo[]): Rettangolo {
  const x0 = Math.min(...r.map((a) => a.x));
  const y0 = Math.min(...r.map((a) => a.y));
  const x1 = Math.max(...r.map((a) => a.x + a.larghezza));
  const y1 = Math.max(...r.map((a) => a.y + a.altezza));
  return { x: x0, y: y0, larghezza: x1 - x0, altezza: y1 - y0 };
}
