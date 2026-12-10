// Messaggi tra due dispositivi con una serie di QR (QR animato), senza wifi né internet (2026-12-10).
//
// Messaggio → JSON → compresso (deflate) → Base45 (solo i caratteri "alfanumerici" dei QR, i più compatti) →
// spezzato in fotogrammi "GT:<id>:<n>:<totale>:<pezzo>". Chi riceve raccoglie i fotogrammi in qualsiasi ordine:
// la serie si ripete finché non li ha tutti.
//
// Quello che arriva da un QR è un dato non fidato: limiti di dimensione, solo campi conosciuti, ogni record
// validato come in un backup, e il repository ricontrolla prima di scrivere.

import { VERSIONE_SCHEMA } from '../data/schema';
import { erroriEliminazione, erroriPrenotazione, erroriSerata, isOggetto } from './validazione';
import { elenco, ID_APP, pulisciEliminazione, pulisciPrenotazione, pulisciSerata } from './backup';
import type { DatiSincronia, Riassunto } from './sincronia';

// ---- Base45 (RFC 9285) ----

const ALFABETO = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
const VALORE = new Map([...ALFABETO].map((c, i) => [c, i]));

export function base45(byte: Uint8Array): string {
  let out = '';
  for (let i = 0; i < byte.length; i += 2) {
    if (i + 1 < byte.length) {
      let n = byte[i]! * 256 + byte[i + 1]!;
      const c = n % 45;
      n = (n - c) / 45;
      const d = n % 45;
      const e = (n - d) / 45;
      out += ALFABETO[c]! + ALFABETO[d]! + ALFABETO[e]!;
    } else {
      const n = byte[i]!;
      out += ALFABETO[n % 45]! + ALFABETO[Math.floor(n / 45)]!;
    }
  }
  return out;
}

export function daBase45(testo: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < testo.length; i += 3) {
    const pezzo = testo.slice(i, i + 3);
    const v = [...pezzo].map((c) => VALORE.get(c));
    if (v.some((x) => x === undefined) || pezzo.length === 1) throw new Error('Base45 non valido.');
    const [c, d, e] = v as number[];
    if (pezzo.length === 3) {
      const n = c! + d! * 45 + e! * 45 * 45;
      if (n > 0xffff) throw new Error('Base45 non valido.');
      out.push(n >> 8, n & 0xff);
    } else {
      const n = c! + d! * 45;
      if (n > 0xff) throw new Error('Base45 non valido.');
      out.push(n);
    }
  }
  return new Uint8Array(out);
}

// ---- Compressione ----

/** Un messaggio decompresso non può superare questa dimensione (byte): niente "bombe" che riempiono la memoria. */
export const DIMENSIONE_MASSIMA_MESSAGGIO = 20 * 1024 * 1024;

async function leggiTutto(stream: ReadableStream<Uint8Array>, massimo: number): Promise<Uint8Array> {
  const pezzi: Uint8Array[] = [];
  let totale = 0;
  const lettore = stream.getReader();
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    totale += value.length;
    if (totale > massimo) {
      await lettore.cancel();
      throw new Error('Messaggio troppo grande.');
    }
    pezzi.push(value);
  }
  const out = new Uint8Array(totale);
  let i = 0;
  for (const p of pezzi) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

const flusso = (byte: Uint8Array) =>
  new ReadableStream<BufferSource>({
    start(c) {
      c.enqueue(byte as Uint8Array<ArrayBuffer>);
      c.close();
    },
  });

export async function comprimi(testo: string): Promise<Uint8Array> {
  const byte = new TextEncoder().encode(testo);
  return leggiTutto(flusso(byte).pipeThrough(new CompressionStream('deflate-raw')) as ReadableStream<Uint8Array>, Infinity);
}

export async function decomprimi(byte: Uint8Array): Promise<string> {
  const out = await leggiTutto(
    flusso(byte).pipeThrough(new DecompressionStream('deflate-raw')) as ReadableStream<Uint8Array>,
    DIMENSIONE_MASSIMA_MESSAGGIO,
  );
  return new TextDecoder('utf-8', { fatal: true }).decode(out);
}

// ---- Fotogrammi ----

/** Caratteri Base45 per fotogramma: un QR di media grandezza, che i telefoni leggono bene anche di fretta. */
export const CARATTERI_PER_FOTOGRAMMA = 560;
/** Fotogrammi al massimo per un messaggio (circa 600 kB compressi): oltre si rifiuta. */
export const MASSIMO_FOTOGRAMMI = 1500;

const PREFISSO = 'GT';

export function fotogrammi(testoBase45: string, id: string): string[] {
  const n = Math.max(1, Math.ceil(testoBase45.length / CARATTERI_PER_FOTOGRAMMA));
  if (n > MASSIMO_FOTOGRAMMI) throw new Error('Troppi dati da passare in una volta.');
  return Array.from(
    { length: n },
    (_, i) => `${PREFISSO}:${id}:${i}:${n}:${testoBase45.slice(i * CARATTERI_PER_FOTOGRAMMA, (i + 1) * CARATTERI_PER_FOTOGRAMMA)}`,
  );
}

/** Identificativo di un invio: 4 caratteri, per non mescolare fotogrammi di due invii diversi. */
export function nuovoIdInvio(): string {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(b, (x) => ALFABETO[x % 36]).join('');
}

const RE_FOTOGRAMMA = /^GT:([0-9A-Z]{4}):(\d{1,4}):(\d{1,4}):/;

/** Raccoglie i fotogrammi letti dalla fotocamera, in qualsiasi ordine, anche ripetuti. */
export class Raccoglitore {
  private id = '';
  private pezzi: (string | undefined)[] = [];
  private ricevuti = 0;

  /** Aggiunge un QR letto. `false` se non è un fotogramma di questa app. Un invio nuovo ricomincia da capo. */
  aggiungi(testo: string): boolean {
    const m = RE_FOTOGRAMMA.exec(testo);
    if (!m) return false;
    const [intestazione, id, i, n] = m as unknown as [string, string, string, string];
    const indice = Number(i);
    const totale = Number(n);
    if (totale < 1 || totale > MASSIMO_FOTOGRAMMI || indice >= totale) return false;
    if (id !== this.id || totale !== this.pezzi.length) {
      this.id = id;
      this.pezzi = new Array<string | undefined>(totale).fill(undefined);
      this.ricevuti = 0;
    }
    if (this.pezzi[indice] === undefined) {
      this.pezzi[indice] = testo.slice(intestazione.length);
      this.ricevuti++;
    }
    return true;
  }

  get avanzamento(): { ricevuti: number; totale: number } {
    return { ricevuti: this.ricevuti, totale: this.pezzi.length };
  }

  get completo(): boolean {
    return this.pezzi.length > 0 && this.ricevuti === this.pezzi.length;
  }

  testo(): string {
    if (!this.completo) throw new Error('Mancano dei pezzi.');
    return this.pezzi.join('');
  }
}

// ---- Messaggi ----

/**
 * Riassunto di chi riceve, o dati (con il riassunto di chi li manda, così l'altro sa cosa rimandare indietro).
 * `fine`: l'ultimo passaggio, chi lo riceve non deve rispondere.
 */
export type Messaggio =
  | { tipo: 'riassunto'; riassunto: Riassunto }
  | { tipo: 'dati'; riassunto: Riassunto; dati: DatiSincronia; fine: boolean };

export async function codifica(m: Messaggio): Promise<string> {
  const testo = JSON.stringify({ app: ID_APP, versioneSchema: VERSIONE_SCHEMA, ...m });
  return base45(await comprimi(testo));
}

export type EsitoMessaggio = { ok: true; messaggio: Messaggio } | { ok: false; errore: string };

const RE_MESE = /^\d{4}-(0[1-9]|1[0-2])$/;

function leggiRiassunto(v: unknown): Riassunto | null {
  if (!isOggetto(v)) return null;
  const voci = Object.entries(v);
  if (voci.length > 1200) return null;
  const out: Riassunto = {};
  for (const [mese, impronta] of voci) {
    if (!RE_MESE.test(mese) || typeof impronta !== 'string' || impronta.length > 40) return null;
    out[mese] = impronta;
  }
  return out;
}

/** Decodifica e controlla un messaggio raccolto dai QR. Non lancia eccezioni. */
export async function decodifica(testoBase45: string): Promise<EsitoMessaggio> {
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(await decomprimi(daBase45(testoBase45)));
  } catch {
    return { ok: false, errore: 'Il codice non si legge bene: riprova.' };
  }
  if (!isOggetto(grezzo) || grezzo.app !== ID_APP) return { ok: false, errore: 'Questo non è un codice di questa app.' };
  if (grezzo.versioneSchema !== VERSIONE_SCHEMA) {
    return {
      ok: false,
      errore: "I due dispositivi hanno versioni diverse dell'app: aggiornala su tutti e due (riaprila con internet) e riprova.",
    };
  }
  const riassunto = leggiRiassunto(grezzo.riassunto);
  if (!riassunto) return { ok: false, errore: 'Il codice non è valido.' };
  if (grezzo.tipo === 'riassunto') return { ok: true, messaggio: { tipo: 'riassunto', riassunto } };
  if (grezzo.tipo !== 'dati' || !isOggetto(grezzo.dati)) return { ok: false, errore: 'Il codice non è valido.' };

  const d = grezzo.dati;
  const errori: string[] = [];
  const prenotazioni = elenco('prenotazioni', d.prenotazioni, pulisciPrenotazione, erroriPrenotazione, (p) => `Prenotazione ${String(p.nome).slice(0, 40)}`, errori);
  const serate = elenco('serate', d.serate, pulisciSerata, erroriSerata, (s) => `Serata ${String(s.data).slice(0, 10)}`, errori);
  const eliminazioni = elenco('eliminazioni', d.eliminazioni, pulisciEliminazione, erroriEliminazione, () => 'Eliminazione', errori);
  if (errori.length > 0) return { ok: false, errore: `Dati non validi: ${errori.slice(0, 3).join(' ')}` };
  return { ok: true, messaggio: { tipo: 'dati', riassunto, dati: { prenotazioni, serate, eliminazioni }, fine: grezzo.fine === true } };
}
