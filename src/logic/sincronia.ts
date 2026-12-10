// Passaggio dei dati tra due dispositivi (2026-12-10): solo quello che manca all'altro. Funzioni pure.
//
// Come funziona (QR animati, niente wifi):
// 1. Il dispositivo A mostra il suo riassunto: per ogni mese un'impronta (hash) di prenotazioni, serate ed
//    eliminazioni di quel mese.
// 2. Il dispositivo B lo inquadra e manda i dati dei mesi con l'impronta diversa, più il suo riassunto.
// 3. A li unisce ai suoi e manda a B i mesi che a B mancano ancora. 4. B li unisce: ora i due sono uguali.
//
// Regole per unire (confermate dal titolare: i dati vanno in tutti e due i sensi):
// - Vince la versione modificata per ultima (`modificataIl`); a parità resta quella che c'è.
// - Una prenotazione eliminata sparisce anche dall'altra parte, se lì non è stata modificata dopo l'eliminazione.
// - Una serata rimessa ai turni predefiniti fa lo stesso. Una serata senza ora di modifica (salvata prima della
//   versione 28) perde contro qualsiasi serata che ce l'ha.
// - La piantina di sempre, le unioni e le impostazioni non passano: ognuno tiene le sue.

import type { Eliminazione, Prenotazione, Serata } from '../data/tipi';
import { chiaveEliminazione } from '../data/tipi';

/** Quello che si passa tra i dispositivi. */
export interface DatiSincronia {
  prenotazioni: Prenotazione[];
  serate: Serata[];
  eliminazioni: Eliminazione[];
}

/** Riassunto: mese ("2026-12") → impronta. */
export type Riassunto = Record<string, string>;

const mese = (data: string) => data.slice(0, 7);

/** FNV-1a a 32 bit, con un seme: due semi diversi danno un'impronta da 64 bit. */
function fnv(testo: string, seme: number): number {
  let h = seme >>> 0;
  for (let i = 0; i < testo.length; i++) {
    h ^= testo.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function impronta(righe: string[]): string {
  const testo = righe.sort().join('\n');
  return fnv(testo, 0x811c9dc5).toString(36) + '.' + fnv(testo, 0x9747b28c).toString(36);
}

/** Righe che cambiano se cambia qualcosa del mese: chi c'è e quando è stato modificato per ultimo. */
function righePerMese(d: DatiSincronia): Map<string, string[]> {
  const perMese = new Map<string, string[]>();
  const aggiungi = (data: string, riga: string) => {
    const m = mese(data);
    const r = perMese.get(m) ?? [];
    r.push(riga);
    perMese.set(m, r);
  };
  for (const p of d.prenotazioni) aggiungi(p.data, `p|${p.id}|${p.modificataIl}`);
  for (const s of d.serate) aggiungi(s.data, `s|${s.data}|${s.modificataIl ?? ''}`);
  for (const e of d.eliminazioni) aggiungi(e.data, `e|${e.chiave}|${e.eliminataIl}`);
  return perMese;
}

export function riassunto(d: DatiSincronia): Riassunto {
  const out: Riassunto = {};
  for (const [m, righe] of righePerMese(d)) out[m] = impronta(righe);
  return out;
}

/** Mesi che questo dispositivo ha e che l'altro ha diversi (o non ha): sono quelli da mandare. */
export function mesiDaMandare(mio: Riassunto, altro: Riassunto): string[] {
  return Object.keys(mio)
    .filter((m) => mio[m] !== altro[m])
    .sort();
}

/** I dati dei mesi indicati. */
export function datiDeiMesi(d: DatiSincronia, mesi: readonly string[]): DatiSincronia {
  const scelti = new Set(mesi);
  return {
    prenotazioni: d.prenotazioni.filter((p) => scelti.has(mese(p.data))),
    serate: d.serate.filter((s) => scelti.has(mese(s.data))),
    eliminazioni: d.eliminazioni.filter((e) => scelti.has(mese(e.data))),
  };
}

/** I dati dalla serata indicata in poi (per mandarli in un verso solo senza passare tutto lo storico). */
export function datiDal(d: DatiSincronia, data: string): DatiSincronia {
  return {
    prenotazioni: d.prenotazioni.filter((p) => p.data >= data),
    serate: d.serate.filter((s) => s.data >= data),
    eliminazioni: d.eliminazioni.filter((e) => e.data >= data),
  };
}

/** Cosa scrivere sul dispositivo che riceve. */
export interface Unione {
  prenotazioniDaSalvare: Prenotazione[];
  prenotazioniDaTogliere: string[];
  serateDaSalvare: Serata[];
  serateDaTogliere: string[];
  eliminazioniDaSalvare: Eliminazione[];
  conteggi: { nuove: number; aggiornate: number; eliminate: number; serate: number };
}

/** Unisce i dati ricevuti a quelli di questo dispositivo, con le regole scritte in cima. */
export function unisci(locale: DatiSincronia, ricevuti: DatiSincronia): Unione {
  const prenotazioni = new Map(locale.prenotazioni.map((p) => [p.id, p]));
  const serate = new Map(locale.serate.map((s) => [s.data, s]));
  const eliminazioni = new Map(locale.eliminazioni.map((e) => [e.chiave, e]));
  const out: Unione = {
    prenotazioniDaSalvare: [],
    prenotazioniDaTogliere: [],
    serateDaSalvare: [],
    serateDaTogliere: [],
    eliminazioniDaSalvare: [],
    conteggi: { nuove: 0, aggiornate: 0, eliminate: 0, serate: 0 },
  };

  // Prima le eliminazioni: valgono per i dati di qui e per quelli che arrivano.
  for (const e of ricevuti.eliminazioni) {
    const mia = eliminazioni.get(e.chiave);
    if (!mia || e.eliminataIl > mia.eliminataIl) {
      eliminazioni.set(e.chiave, e);
      out.eliminazioniDaSalvare.push(e);
    }
  }
  const eliminataDopo = (tipo: Eliminazione['tipo'], id: string, modificataIl: string) => {
    const e = eliminazioni.get(chiaveEliminazione(tipo, id));
    return !!e && e.eliminataIl >= modificataIl;
  };

  for (const p of ricevuti.prenotazioni) {
    if (eliminataDopo('prenotazione', p.id, p.modificataIl)) continue;
    const mia = prenotazioni.get(p.id);
    if (!mia) {
      out.conteggi.nuove++;
      out.prenotazioniDaSalvare.push(p);
      prenotazioni.set(p.id, p);
    } else if (p.modificataIl > mia.modificataIl) {
      out.conteggi.aggiornate++;
      out.prenotazioniDaSalvare.push(p);
      prenotazioni.set(p.id, p);
    }
  }
  for (const s of ricevuti.serate) {
    const quando = s.modificataIl ?? '';
    if (eliminataDopo('serata', s.data, quando)) continue;
    const mia = serate.get(s.data);
    if (!mia || quando > (mia.modificataIl ?? '')) {
      out.conteggi.serate++;
      out.serateDaSalvare.push(s);
      serate.set(s.data, s);
    }
  }

  // Quello che c'è qui ed è stato eliminato di là dopo l'ultima modifica sparisce.
  for (const e of out.eliminazioniDaSalvare) {
    if (e.tipo === 'prenotazione') {
      const p = prenotazioni.get(e.id);
      if (p && p.modificataIl <= e.eliminataIl) {
        prenotazioni.delete(e.id);
        out.prenotazioniDaTogliere.push(e.id);
        out.prenotazioniDaSalvare = out.prenotazioniDaSalvare.filter((x) => x.id !== e.id);
        if (locale.prenotazioni.some((x) => x.id === e.id)) out.conteggi.eliminate++;
      }
    } else {
      const s = serate.get(e.id);
      if (s && (s.modificataIl ?? '') <= e.eliminataIl) {
        serate.delete(e.id);
        out.serateDaTogliere.push(e.id);
        out.serateDaSalvare = out.serateDaSalvare.filter((x) => x.data !== e.id);
      }
    }
  }
  return out;
}

/** "3 prenotazioni nuove, 1 aggiornata, 1 eliminata" (o "Nessuna novità"). */
export function testoUnione(u: Unione): string {
  const { nuove, aggiornate, eliminate, serate } = u.conteggi;
  const parti = [
    nuove > 0 ? `${nuove} ${nuove === 1 ? 'prenotazione nuova' : 'prenotazioni nuove'}` : '',
    aggiornate > 0 ? `${aggiornate} ${aggiornate === 1 ? 'aggiornata' : 'aggiornate'}` : '',
    eliminate > 0 ? `${eliminate} ${eliminate === 1 ? 'eliminata' : 'eliminate'}` : '',
    serate > 0 ? `${serate} ${serate === 1 ? 'serata cambiata' : 'serate cambiate'}` : '',
  ].filter(Boolean);
  return parti.length > 0 ? parti.join(', ') : 'Nessuna novità';
}
