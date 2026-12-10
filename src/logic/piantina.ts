// Geometria della piantina: ingombri, vicinanza dei tavoli, griglia di aggancio.

import type { Id, Tavolo, Unione, Unita } from '../data/tipi';

export interface Rettangolo {
  x: Unita;
  y: Unita;
  larghezza: Unita;
  altezza: Unita;
}

/** Passo della griglia a cui si agganciano i tavoli quando vengono trascinati. */
export const PASSO_GRIGLIA = 5;

/**
 * Distanza massima (cm) tra due tavoli in fila perché si possano unire avvicinandoli. I tavoli centrali della
 * sala principale distano 135 cm (versione 18).
 */
export const DISTANZA_UNIONE = 150;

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

/** Due ingombri si toccano (o quasi: entro `tolleranza` cm) senza sovrapporsi troppo. */
export function siToccano(a: Rettangolo, b: Rettangolo, tolleranza = 2): boolean {
  const dx = distanza(a.x, a.x + a.larghezza, b.x, b.x + b.larghezza);
  const dy = distanza(a.y, a.y + a.altezza, b.y, b.y + b.altezza);
  return (dx <= tolleranza && stessaRiga(a, b)) || (dy <= tolleranza && stessaColonna(a, b));
}

/** Tavoli uniti che sono già accostati: ognuno ne tocca almeno un altro e formano un blocco solo. */
export function accostati(tavoli: Tavolo[]): boolean {
  if (tavoli.length < 2) return false;
  const r = tavoli.map(ingombro);
  const visti = new Set([0]);
  const coda = [0];
  while (coda.length > 0) {
    const i = coda.pop()!;
    r.forEach((b, j) => {
      if (!visti.has(j) && siToccano(r[i]!, b)) {
        visti.add(j);
        coda.push(j);
      }
    });
  }
  return visti.size === tavoli.length;
}

/**
 * Posizioni per accostare tavoli da unire, come si fa in sala: in colonna se sono più distanti in verticale,
 * altrimenti in riga. Il tavolo più vicino al centro del gruppo resta fermo e gli altri gli si attaccano,
 * nell'ordine in cui stanno; tutti allineati a lui. Restituisce solo i tavoli da spostare.
 */
export function accostaTavoli(tavoli: Tavolo[]): { id: Tavolo['id']; x: number; y: number }[] {
  if (tavoli.length < 2) return [];
  const voci = tavoli.map((t) => {
    const r = ingombro(t);
    return { t, r, cx: r.x + r.larghezza / 2, cy: r.y + r.altezza / 2 };
  });
  const verticale = filaVerticale(tavoli);
  const ordinati = [...voci].sort((a, b) => (verticale ? a.cy - b.cy : a.cx - b.cx));
  const mx = voci.reduce((n, v) => n + v.cx, 0) / voci.length;
  const my = voci.reduce((n, v) => n + v.cy, 0) / voci.length;
  const fermo = ordinati.reduce((m, v) => (Math.hypot(v.cx - mx, v.cy - my) < Math.hypot(m.cx - mx, m.cy - my) ? v : m));
  const iFermo = ordinati.indexOf(fermo);

  // Posizione (ingombro) di ciascuno lungo la fila, partendo dal tavolo fermo.
  const posizioni = new Map<string, { x: number; y: number }>([[fermo.t.id, { x: fermo.r.x, y: fermo.r.y }]]);
  const allinea = (v: (typeof voci)[number]) =>
    verticale ? fermo.cx - v.r.larghezza / 2 : fermo.cy - v.r.altezza / 2;
  let bordo = verticale ? fermo.r.y : fermo.r.x;
  for (let i = iFermo - 1; i >= 0; i--) {
    const v = ordinati[i]!;
    bordo -= verticale ? v.r.altezza : v.r.larghezza;
    posizioni.set(v.t.id, verticale ? { x: allinea(v), y: bordo } : { x: bordo, y: allinea(v) });
  }
  bordo = verticale ? fermo.r.y + fermo.r.altezza : fermo.r.x + fermo.r.larghezza;
  for (let i = iFermo + 1; i < ordinati.length; i++) {
    const v = ordinati[i]!;
    posizioni.set(v.t.id, verticale ? { x: allinea(v), y: bordo } : { x: bordo, y: allinea(v) });
    bordo += verticale ? v.r.altezza : v.r.larghezza;
  }

  // Da ingombro a coordinate del tavolo (la rotazione è attorno al centro).
  const spostati: { id: Tavolo['id']; x: number; y: number }[] = [];
  for (const v of voci) {
    const p = posizioni.get(v.t.id)!;
    const x = Math.round(p.x + v.r.larghezza / 2 - v.t.larghezza / 2);
    const y = Math.round(p.y + v.r.altezza / 2 - v.t.altezza / 2);
    if (x !== v.t.x || y !== v.t.y) spostati.push({ id: v.t.id, x, y });
  }
  return spostati;
}

/** Tavoli da accostare: in colonna (uno sotto l'altro) se sono sparsi più in altezza che in larghezza. */
export function filaVerticale(tavoli: Tavolo[]): boolean {
  const centri = tavoli.map((t) => {
    const r = ingombro(t);
    return { cx: r.x + r.larghezza / 2, cy: r.y + r.altezza / 2 };
  });
  const spanX = Math.max(...centri.map((c) => c.cx)) - Math.min(...centri.map((c) => c.cx));
  const spanY = Math.max(...centri.map((c) => c.cy)) - Math.min(...centri.map((c) => c.cy));
  return spanY >= spanX;
}

/** Verso del lato lungo di un tavolo rettangolare sulla piantina; `undefined` per i tavoli quadrati. */
export function versoLungo(t: Tavolo): 'verticale' | 'orizzontale' | undefined {
  if (t.larghezza === t.altezza) return undefined;
  const lungoInLarghezza = t.larghezza > t.altezza;
  return lungoInLarghezza === (t.rotazione % 180 === 0) ? 'orizzontale' : 'verticale';
}

/**
 * Come si uniscono dei tavoli rettangolari (sala tavoloni, 2026-12-05): solo se sono tutti nello stesso verso.
 * "per lungo" = uno dopo l'altro sul lato corto (un tavolo lungo); "quadrato" = affiancati sul lato lungo.
 * `undefined` se i versi sono diversi (verrebbe una "T": non si fa) o se i tavoli sono quadrati.
 */
export function modoUnione(tavoli: Tavolo[]): 'per-lungo' | 'quadrato' | undefined {
  if (tavoli.length < 2) return undefined;
  const versi = new Set(tavoli.map(versoLungo));
  if (versi.size !== 1) return undefined;
  const verso = [...versi][0];
  if (!verso) return undefined;
  return filaVerticale(tavoli) === (verso === 'verticale') ? 'per-lungo' : 'quadrato';
}

/**
 * Tavoli che si spostano insieme a quello trascinato nell'editor: quelli delle sue unioni che sono attaccati
 * (un tavolo doppio sempre, un'unione frequente se i tavoli sono accostati), anche a catena (2026-12-06).
 * Le unioni con i tavoli lontani tra loro (es. il 10 + 9 della piantina di sempre) non si muovono insieme.
 */
export function tavoliDaSpostareInsieme(id: Id, tavoli: Tavolo[], unioni: Unione[]): Id[] {
  const presenti = new Map(tavoli.map((t) => [t.id, t]));
  const insieme = new Set<Id>([id]);
  let cambiato = true;
  while (cambiato) {
    cambiato = false;
    for (const u of unioni) {
      if (!u.tavoliIds.some((x) => insieme.has(x))) continue;
      const membri = u.tavoliIds.map((x) => presenti.get(x)).filter((t): t is Tavolo => t !== undefined);
      if (u.tipo !== 'standard' && !accostati(membri)) continue;
      for (const t of membri) {
        if (!insieme.has(t.id)) {
          insieme.add(t.id);
          cambiato = true;
        }
      }
    }
  }
  return [...insieme];
}

/** Due rettangoli si sovrappongono (anche di poco). */
export function siSovrappongono(a: Rettangolo, b: Rettangolo): boolean {
  return a.x < b.x + b.larghezza && b.x < a.x + a.larghezza && a.y < b.y + b.altezza && b.y < a.y + a.altezza;
}

/**
 * Tavoli uniti per una prenotazione: in sala si attaccano, quindi sulla piantina si mostrano attaccati.
 * Restituisce le posizioni dei tavoli da spostare e quali gruppi (indici) si possono attaccare: un gruppo che
 * attaccandosi finirebbe su un altro tavolo resta com'è. Lo usano la piantina della serata e "Disponi i tavoli",
 * così le due mostrano gli stessi tavoli attaccati.
 */
export function accostaGruppi(
  tavoli: Tavolo[],
  gruppi: ReadonlyArray<{ ids: readonly Id[] }>,
): { posizioni: Map<Id, { x: number; y: number }>; attaccati: Set<number> } {
  const posizioni = new Map<Id, { x: number; y: number }>();
  const attaccati = new Set<number>();
  gruppi.forEach((g, i) => {
    const membri = tavoli.filter((t) => g.ids.includes(t.id));
    if (membri.length < 2) return;
    const sp = accostaTavoli(membri);
    const accostatiOra = membri.map((t) => ({ ...t, ...sp.find((x) => x.id === t.id) }));
    const r = contorno(accostatiOra.map((t) => ingombro(t)));
    if (tavoli.some((t) => !g.ids.includes(t.id) && siSovrappongono(ingombro(t), r))) return;
    for (const x of sp) posizioni.set(x.id, { x: x.x, y: x.y });
    attaccati.add(i);
  });
  return { posizioni, attaccati };
}

/**
 * Ruota di 90° in senso orario un blocco di tavoli attaccati (uniti), come un pezzo solo: ogni tavolo gira e
 * cambia posto attorno al centro del blocco, così restano attaccati come prima. Il blocco resta dentro la sala.
 * Con un tavolo solo è la rotazione di sempre, sul posto.
 */
export function ruotaBlocco(
  tavoli: Tavolo[],
  sala: { larghezza: Unita; altezza: Unita },
): { id: Id; x: number; y: number; rotazione: Tavolo['rotazione'] }[] {
  if (tavoli.length === 0) return [];
  if (tavoli.length === 1) {
    const t = tavoli[0]!;
    return [{ id: t.id, x: t.x, y: t.y, rotazione: ((t.rotazione + 90) % 360) as Tavolo['rotazione'] }];
  }
  const rett = tavoli.map((t) => ({ t, r: ingombro(t) }));
  const b = contorno(rett.map((v) => v.r));
  // Il blocco girato (larghezza e altezza scambiate) con lo stesso centro, agganciato alla griglia e dentro la sala.
  const limita = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));
  const nx = limita(aggancia(b.x + b.larghezza / 2 - b.altezza / 2), sala.larghezza - b.altezza);
  const ny = limita(aggancia(b.y + b.altezza / 2 - b.larghezza / 2), sala.altezza - b.larghezza);
  return rett.map(({ t, r }) => {
    // Senso orario: un punto (px, py) del blocco va in (altezza - py, px).
    const rx = nx + (b.altezza - (r.y - b.y + r.altezza));
    const ry = ny + (r.x - b.x);
    // Il nuovo ingombro ha larghezza r.altezza e altezza r.larghezza; si torna alle coordinate del tavolo.
    return {
      id: t.id,
      x: Math.round(rx + r.altezza / 2 - t.larghezza / 2),
      y: Math.round(ry + r.larghezza / 2 - t.altezza / 2),
      rotazione: ((t.rotazione + 90) % 360) as Tavolo['rotazione'],
    };
  });
}

/**
 * Riattacca dei tavoli uniti tutti dal lato corto ("per-lungo": uno dopo l'altro, un tavolo lungo) o tutti dal
 * lato lungo ("quadrato": affiancati), senza staccarli a mano (2026-12-11, dal titolare). Regola: mai mezzo e
 * mezzo, quindi i tavoli si girano tutti nel verso di quello che resta fermo (il più vicino al centro).
 * L'ordine dei tavoli resta quello di adesso; il blocco resta dentro la sala. `undefined` per i tavoli quadrati,
 * per cui i due modi sono uguali.
 */
export function riattacca(
  tavoli: Tavolo[],
  modo: 'per-lungo' | 'quadrato',
  sala: { larghezza: Unita; altezza: Unita },
): { id: Id; x: number; y: number; rotazione: Tavolo['rotazione'] }[] | undefined {
  if (tavoli.length < 2) return undefined;
  const voci = tavoli.map((t) => {
    const r = ingombro(t);
    return { t, cx: r.x + r.larghezza / 2, cy: r.y + r.altezza / 2 };
  });
  const mx = voci.reduce((n, v) => n + v.cx, 0) / voci.length;
  const my = voci.reduce((n, v) => n + v.cy, 0) / voci.length;
  const fermo = voci.reduce((m, v) => (Math.hypot(v.cx - mx, v.cy - my) < Math.hypot(m.cx - mx, m.cy - my) ? v : m));
  const verso = versoLungo(fermo.t);
  if (!verso) return undefined;

  // Tutti nello stesso verso del tavolo fermo.
  const girati = voci.map((v) => {
    const rotazione = (versoLungo(v.t) === verso || !versoLungo(v.t) ? v.t.rotazione : (v.t.rotazione + 90) % 360) as Tavolo['rotazione'];
    const r = ingombro({ ...v.t, rotazione });
    return { ...v, rotazione, w: r.larghezza, h: r.altezza };
  });
  // Per lungo la fila va nel verso del lato lungo; affiancati, di traverso.
  const verticale = modo === 'per-lungo' ? verso === 'verticale' : verso === 'orizzontale';
  // L'ordine di adesso, lungo la direzione in cui sono più sparsi.
  const lungoY = filaVerticale(tavoli);
  const ordinati = [...girati].sort((a, b) => (lungoY ? a.cy - b.cy || a.cx - b.cx : a.cx - b.cx || a.cy - b.cy));
  const iFermo = ordinati.findIndex((v) => v.t.id === fermo.t.id);
  const f = ordinati[iFermo]!;

  // Ingombri lungo la fila, partendo dal tavolo fermo (resta con lo stesso centro).
  const pos = new Map<Id, { x: number; y: number }>();
  const fx = f.cx - f.w / 2;
  const fy = f.cy - f.h / 2;
  pos.set(f.t.id, { x: fx, y: fy });
  const allinea = (v: (typeof ordinati)[number]) => (verticale ? f.cx - v.w / 2 : f.cy - v.h / 2);
  let bordo = verticale ? fy : fx;
  for (let i = iFermo - 1; i >= 0; i--) {
    const v = ordinati[i]!;
    bordo -= verticale ? v.h : v.w;
    pos.set(v.t.id, verticale ? { x: allinea(v), y: bordo } : { x: bordo, y: allinea(v) });
  }
  bordo = verticale ? fy + f.h : fx + f.w;
  for (let i = iFermo + 1; i < ordinati.length; i++) {
    const v = ordinati[i]!;
    pos.set(v.t.id, verticale ? { x: allinea(v), y: bordo } : { x: bordo, y: allinea(v) });
    bordo += verticale ? v.h : v.w;
  }

  // Dentro la sala: si sposta tutto il blocco.
  const blocco = contorno(girati.map((v) => ({ ...pos.get(v.t.id)!, larghezza: v.w, altezza: v.h })));
  const dx = Math.max(-blocco.x, Math.min(0, sala.larghezza - (blocco.x + blocco.larghezza)));
  const dy = Math.max(-blocco.y, Math.min(0, sala.altezza - (blocco.y + blocco.altezza)));

  return girati.map((v) => {
    const p = pos.get(v.t.id)!;
    // Da ingombro a coordinate del tavolo (la rotazione è attorno al centro).
    return {
      id: v.t.id,
      x: Math.round(p.x + dx + v.w / 2 - v.t.larghezza / 2),
      y: Math.round(p.y + dy + v.h / 2 - v.t.altezza / 2),
      rotazione: v.rotazione,
    };
  });
}
