// Sedie di una serata: quali stanno ai tavoli, quali restano "fuori" e quali mancano.
// Le sedie non spariscono: unendo i tavoli, quelle che non servono restano fuori; quelle che servono in più
// (capotavola, sedie aggiuntive) si prendono da quelle fuori, preferendo lo stesso colore.
// Si contano a parte sopra (sala principale e saletta) e nella sala tavoloni. Funzioni pure.

import type { Id, Lato, Prenotazione, Seduta, Tavolo } from '../data/tipi';
import { occupaTavoli } from './assegnazioneTavoli';
import { accostaTavoli, contorno, ingombro } from './piantina';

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
  /** Tavoli uniti per una prenotazione: le loro sedie si sostituiscono con `sedieGruppi`. */
  tavoliInGruppo: Set<Id>;
  sedieGruppi: SediaDisegnata[];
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
}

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

/**
 * Posti delle sedie attorno a un blocco di tavoli attaccati: prima una per tavolo su ciascun lato lungo, poi i
 * capotavola, poi stringendosi sui lati lunghi.
 */
export function postiAttorno(r: { x: number; y: number; larghezza: number; altezza: number }, quanti: number, tavoliInFila: number): { x: number; y: number; lato: Lato }[] {
  const verticale = r.altezza >= r.larghezza;
  let a = Math.min(tavoliInFila, Math.ceil(quanti / 2));
  let b = Math.min(tavoliInFila, quanti - a);
  let resto = quanti - a - b;
  const capo1 = Math.min(1, resto);
  const capo2 = Math.min(1, resto - capo1);
  resto -= capo1 + capo2;
  while (resto > 0) {
    if (a <= b) a++;
    else b++;
    resto--;
  }
  const d = 17;
  const out: { x: number; y: number; lato: Lato }[] = [];
  const lungo = (n: number, lato: Lato) => {
    for (let i = 0; i < n; i++) {
      const f = (i + 1) / (n + 1);
      if (verticale) out.push({ x: lato === 'ovest' ? r.x - d : r.x + r.larghezza + d, y: r.y + r.altezza * f, lato });
      else out.push({ x: r.x + r.larghezza * f, y: lato === 'nord' ? r.y - d : r.y + r.altezza + d, lato });
    }
  };
  lungo(a, verticale ? 'ovest' : 'nord');
  lungo(b, verticale ? 'est' : 'sud');
  if (capo1) out.push(verticale ? { x: r.x + r.larghezza / 2, y: r.y - d, lato: 'nord' } : { x: r.x - d, y: r.y + r.altezza / 2, lato: 'ovest' });
  if (capo2) out.push(verticale ? { x: r.x + r.larghezza / 2, y: r.y + r.altezza + d, lato: 'sud' } : { x: r.x + r.larghezza + d, y: r.y + r.altezza / 2, lato: 'est' });
  return out;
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

  const richieste: { zona: Zona; preferenze: TipoSedia[]; quante: number; chi: string; assegna: (tipi: TipoSedia[]) => void }[] = [];
  const tavoliInGruppo = new Set<Id>();
  const sedieGruppi: SediaDisegnata[] = [];
  const aggiuntiveUsate = new Map<Id, number>();

  // Nella sala tavoloni anche un tavolo da solo ha tante sedie quante persone (2026-12-05): si tratta come un
  // gruppo di un tavolo, così le sedie che avanzano vanno fuori e si contano.
  const gruppi = [...r.gruppi];
  const giaInGruppo = new Set(r.gruppi.flatMap((g) => g.ids));
  for (const p of prenotazioni.values()) {
    const t = p.tavoliIds.length === 1 ? perId.get(p.tavoliIds[0]!) : undefined;
    if (t && !giaInGruppo.has(t.id) && r.zonaDi(t.salaId) === 'tavoloni') gruppi.push({ ids: [t.id], prenotazioneId: p.id });
  }

  // Tavoli uniti: tante sedie quante persone; quelle dei tavoli che avanzano vanno fuori.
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
    const ordine = perPreferenza(fisse);
    const tipi: TipoSedia[] = [];
    const usate = vuoto();
    for (const k of ordine) {
      while (tipi.length < servono && usate[k] < fisse[k]) {
        tipi.push(k);
        usate[k]++;
      }
    }
    for (const k of TIPI_SEDIA) fuori[zona][k] += fisse[k] - usate[k];
    for (const t of membri) tavoliInGruppo.add(t.id);

    const sp = accostaTavoli(membri);
    const blocco = contorno(membri.map((t) => ingombro({ ...t, ...sp.find((x) => x.id === t.id) })));
    const posti = postiAttorno(blocco, servono, membri.reduce((n, t) => n + sediePerLato(t), 0));
    const disegna = (tutti: TipoSedia[]) =>
      posti.forEach((q, i) => tutti[i] && sedieGruppi.push({ ...q, tipo: tutti[i]!, tavoloId: membri[0]!.id }));
    if (tipi.length < servono) {
      richieste.push({ zona, preferenze: ordine, quante: servono - tipi.length, chi: p.nome, assegna: (presi) => disegna([...tipi, ...presi]) });
    } else {
      disegna(tipi);
    }
  }

  // Tavoli singoli e doppi: le sedie aggiuntive servono solo se le persone sono più dei posti fissi.
  for (const p of prenotazioni.values()) {
    const tavoli = p.tavoliIds.map((id) => perId.get(id)).filter((t): t is Tavolo => t !== undefined);
    if (tavoli.length === 0 || tavoli.some((t) => tavoliInGruppo.has(t.id))) continue;
    const postiFissi = tavoli.reduce((n, t) => n + totale(sedieFisse(t)) + postiDivanetto(t), 0);
    let mancano = p.persone - postiFissi;
    for (const t of tavoli) {
      if (mancano <= 0) break;
      const aggiuntive = t.sedute.filter((s) => s.aggiuntiva && tipoSedia(s));
      const quante = Math.min(mancano, aggiuntive.reduce((n, s) => n + s.quantita, 0));
      if (quante <= 0) continue;
      mancano -= quante;
      const tipo = tipoSedia(aggiuntive[0]!)!;
      richieste.push({
        zona: r.zonaDi(t.salaId),
        preferenze: [tipo, ...TIPI_SEDIA.filter((k) => k !== tipo)],
        quante,
        chi: p.nome,
        assegna: (presi) => aggiuntiveUsate.set(t.id, presi.length),
      });
    }
  }

  // Le sedie che servono si prendono da quelle fuori, nella stessa zona, preferendo lo stesso tipo.
  const mancanti = new Map<string, Mancanza>();
  for (const q of richieste) {
    const presi: TipoSedia[] = [];
    for (const k of q.preferenze) {
      while (presi.length < q.quante && fuori[q.zona][k] > 0) {
        presi.push(k);
        fuori[q.zona][k]--;
      }
    }
    if (presi.length < q.quante) {
      const k = q.preferenze[0]!;
      const chiave = `${q.zona}:${k}`;
      const m = mancanti.get(chiave) ?? { zona: q.zona, tipo: k, quante: 0, perChi: [] };
      m.quante += q.quante - presi.length;
      if (!m.perChi.includes(q.chi)) m.perChi.push(q.chi);
      mancanti.set(chiave, m);
    }
    q.assegna(presi);
  }

  return { aggiuntiveUsate, tavoliInGruppo, sedieGruppi, fuori, mancanti: [...mancanti.values()] };
}
