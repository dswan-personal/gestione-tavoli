// Backup: formato del file, controllo completo prima dell'importazione. Funzioni pure.
//
// Un backup viene da un file scelto dall'utente: va trattato come dato non fidato.
// Si accettano solo i campi conosciuti (gli altri vengono scartati), ogni record viene validato,
// e i riferimenti (tavoli → sale, unioni e prenotazioni → tavoli) devono tornare.

import { VERSIONE_SCHEMA } from '../data/schema';
import type {
  ElementoPianta,
  Eliminazione,
  Impostazioni,
  Prenotazione,
  Sala,
  Seduta,
  Serata,
  Tavolo,
  Unione,
  SedieScelte,
} from '../data/tipi';
import {
  erroriEliminazione,
  erroriImpostazioni,
  erroriPrenotazione,
  erroriSala,
  erroriSerata,
  erroriTavolo,
  erroriUnione,
  isOggetto,
} from './validazione';

export const ID_APP = 'gestionale-tavoli';

/**
 * Dimensione massima del file accettato (byte). Una prenotazione pesa circa 0,4 kB: con ~40 prenotazioni a sera
 * un anno fa ~5 MB, quindi 100 MB bastano per circa 20 anni.
 */
export const DIMENSIONE_MASSIMA = 100 * 1024 * 1024;

/** Elementi al massimo per elenco: più di quelli che stanno in 100 MB, così il limite vero resta la dimensione. */
const MASSIMO_RECORD = 500_000;

export interface DatiBackup {
  sale: Sala[];
  tavoli: Tavolo[];
  unioni: Unione[];
  prenotazioni: Prenotazione[];
  serate: Serata[];
  impostazioni: Impostazioni;
  /** Prenotazioni eliminate e serate rimesse come prima (versione 28; nei backup più vecchi: nessuna). */
  eliminazioni: Eliminazione[];
}

/** Versione più vecchia dei backup che si possono ancora importare (convertiti a quella attuale). */
export const VERSIONE_BACKUP_MINIMA = 27;

export interface FileBackup {
  app: typeof ID_APP;
  versioneSchema: number;
  esportatoIl: string;
  dati: DatiBackup;
}

export function creaFileBackup(dati: DatiBackup, adesso: Date = new Date()): FileBackup {
  return { app: ID_APP, versioneSchema: VERSIONE_SCHEMA, esportatoIl: adesso.toISOString(), dati };
}

/** Nome del file: "tavoli-backup-2026-12-01.json". */
export function nomeFileBackup(adesso: Date = new Date()): string {
  const d = `${adesso.getFullYear()}-${String(adesso.getMonth() + 1).padStart(2, '0')}-${String(adesso.getDate()).padStart(2, '0')}`;
  return `tavoli-backup-${d}.json`;
}

// ---- Copia dei soli campi conosciuti ----

type Grezzo = Record<string, unknown>;

function scegli<T>(o: Grezzo, campi: readonly (keyof T & string)[]): T {
  const out: Grezzo = {};
  for (const c of campi) if (o[c] !== undefined) out[c] = o[c];
  return out as T;
}

const pulisciSeduta = (s: unknown): Seduta => scegli<Seduta>(isOggetto(s) ? s : {}, ['tipo', 'lato', 'quantita', 'colore', 'aggiuntiva', 'senzaBraccioli']);
const pulisciElemento = (e: unknown): ElementoPianta =>
  scegli<ElementoPianta>(isOggetto(e) ? e : {}, ['id', 'tipo', 'x', 'y', 'larghezza', 'altezza', 'etichetta']);

function pulisciSala(o: Grezzo): Sala {
  const s = scegli<Sala>(o, ['id', 'nome', 'ordine', 'larghezza', 'altezza', 'elementi', 'forma', 'unioniLibere']);
  if (Array.isArray(s.elementi)) s.elementi = s.elementi.map(pulisciElemento);
  return s;
}

function pulisciTavolo(o: Grezzo): Tavolo {
  const t = scegli<Tavolo>(o, [
    'id', 'salaId', 'nome', 'ordine', 'x', 'y', 'larghezza', 'altezza', 'rotazione',
    'postiMax', 'postiIdeali', 'sedute', 'attivo', 'unibile', 'nomeAMano',
  ]);
  if (Array.isArray(t.sedute)) t.sedute = t.sedute.map(pulisciSeduta);
  return t;
}

function pulisciUnione(o: Grezzo): Unione {
  return scegli<Unione>(o, ['id', 'nome', 'tipo', 'tavoliIds', 'postiMax', 'postiIdeali', 'divisibile']);
}

export function pulisciPrenotazione(o: Grezzo): Prenotazione {
  const p = scegli<Prenotazione>(o, [
    'id', 'data', 'ora', 'nome', 'persone', 'seggioloni', 'telefono', 'note', 'tavoliIds', 'salaId',
    'turno', 'tuttaSera', 'stato', 'arrivatoAlle', 'andatoViaAlle', 'creataIl', 'modificataIl', 'tag', 'motivoBlocco', 'sedie',
  ]);
  if (isOggetto(p.sedie)) {
    const s = scegli<SedieScelte>(p.sedie, ['tavoliIds', 'persone', 'seggioloni', 'lati']);
    if (isOggetto(s.lati)) s.lati = scegli<SedieScelte['lati']>(s.lati, ['nord', 'sud', 'est', 'ovest']);
    p.sedie = s;
  }
  return p;
}

export function pulisciSerata(o: Grezzo): Serata {
  const s = scegli<Serata>(o, ['data', 'doppioTurno', 'inizioTurno1', 'inizioTurno2', 'salaSottoAperta', 'disposizioni', 'modificataIl']);
  if (isOggetto(s.disposizioni)) {
    const pulite: Record<string, unknown> = {};
    for (const [salaId, d] of Object.entries(s.disposizioni)) {
      pulite[salaId] = isOggetto(d)
        ? {
            tavoli: Array.isArray(d.tavoli) ? d.tavoli.map((t) => pulisciTavolo(isOggetto(t) ? t : {})) : d.tavoli,
            unioni: Array.isArray(d.unioni) ? d.unioni.map((u) => pulisciUnione(isOggetto(u) ? u : {})) : d.unioni,
          }
        : d;
    }
    s.disposizioni = pulite as Serata['disposizioni'];
  }
  return s;
}

export function pulisciEliminazione(o: Grezzo): Eliminazione {
  return scegli<Eliminazione>(o, ['chiave', 'tipo', 'id', 'data', 'eliminataIl']);
}

function pulisciImpostazioni(o: Grezzo): Impostazioni {
  const i = scegli<Impostazioni>(o, ['turniPredefiniti', 'sogliaGruppoGrande', 'seggioloni', 'tema', 'ultimoBackup']);
  if (isOggetto(i.turniPredefiniti)) {
    i.turniPredefiniti = scegli(i.turniPredefiniti as unknown as Grezzo, ['doppioTurno', 'inizioTurno1', 'inizioTurno2']);
  }
  return i;
}

// ---- Controllo ----

export type EsitoBackup = { ok: true; dati: DatiBackup; esportatoIl: string } | { ok: false; errori: string[] };

const MAX_ERRORI = 10;

export function elenco<T>(
  nome: string,
  v: unknown,
  pulisci: (o: Grezzo) => T,
  controlla: (x: T) => string[],
  descrivi: (x: T, i: number) => string,
  errori: string[],
): T[] {
  if (!Array.isArray(v)) {
    errori.push(`Manca l'elenco "${nome}".`);
    return [];
  }
  if (v.length > MASSIMO_RECORD) {
    errori.push(`Troppi elementi in "${nome}".`);
    return [];
  }
  const out: T[] = [];
  v.forEach((grezzo, i) => {
    if (!isOggetto(grezzo)) {
      errori.push(`${nome}: l'elemento ${i + 1} non è valido.`);
      return;
    }
    const x = pulisci(grezzo);
    const e = controlla(x);
    if (e.length > 0) errori.push(`${descrivi(x, i)}: ${e.join(' ')}`);
    out.push(x);
  });
  return out;
}

function testo(v: unknown, i: number): string {
  return typeof v === 'string' && v.length <= 40 ? v : `n. ${i + 1}`;
}

function duplicati(messaggio: string, chiavi: unknown[], errori: string[]) {
  if (new Set(chiavi).size !== chiavi.length) errori.push(messaggio);
}

/** Controlla un backup letto da file (già trasformato da JSON). */
export function controllaBackup(grezzo: unknown): EsitoBackup {
  if (!isOggetto(grezzo) || grezzo.app !== ID_APP || !isOggetto(grezzo.dati)) {
    return { ok: false, errori: ['Il file non è un backup di questa app.'] };
  }
  const v = grezzo.versioneSchema;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    return { ok: false, errori: ['Versione del backup non valida.'] };
  }
  if (v > VERSIONE_SCHEMA) {
    return { ok: false, errori: ["Il backup viene da una versione più recente dell'app: aggiorna l'app e riprova."] };
  }
  if (v < VERSIONE_BACKUP_MINIMA) {
    return { ok: false, errori: ['Il backup viene da una versione precedente non supportata.'] };
  }
  // Versione 27 → 28: il backup non ha ancora le eliminazioni (si parte da nessuna); il resto è uguale.
  const esportatoIl = typeof grezzo.esportatoIl === 'string' && !Number.isNaN(Date.parse(grezzo.esportatoIl)) ? grezzo.esportatoIl : '';

  const d = grezzo.dati;
  const errori: string[] = [];
  const sale = elenco('sale', d.sale, pulisciSala, erroriSala, (s, i) => `Sala ${testo(s.nome, i)}`, errori);
  const tavoli = elenco('tavoli', d.tavoli, pulisciTavolo, erroriTavolo, (t, i) => `Tavolo ${testo(t.nome, i)}`, errori);
  const unioni = elenco('unioni', d.unioni, pulisciUnione, erroriUnione, (u, i) => `Unione ${testo(u.nome, i)}`, errori);
  const prenotazioni = elenco(
    'prenotazioni',
    d.prenotazioni,
    pulisciPrenotazione,
    erroriPrenotazione,
    (p, i) => `Prenotazione ${testo(p.nome, i)}${typeof p.data === 'string' ? ` del ${p.data.slice(0, 10)}` : ''}`,
    errori,
  );
  const serate = elenco('serate', d.serate, pulisciSerata, erroriSerata, (s, i) => `Serata ${testo(s.data, i)}`, errori);
  const eliminazioni =
    v < 28 || d.eliminazioni === undefined
      ? []
      : elenco('eliminazioni', d.eliminazioni, pulisciEliminazione, erroriEliminazione, (x, i) => `Eliminazione ${testo(x.chiave, i)}`, errori);
  let impostazioni: Impostazioni | undefined;
  if (!isOggetto(d.impostazioni)) {
    errori.push('Mancano le impostazioni.');
  } else {
    impostazioni = pulisciImpostazioni(d.impostazioni);
    const turni = impostazioni.turniPredefiniti as unknown;
    const e = isOggetto(turni) ? erroriImpostazioni(impostazioni) : ['Turni predefiniti mancanti.'];
    if (e.length > 0) errori.push(`Impostazioni: ${e.join(' ')}`);
  }

  if (errori.length === 0) {
    duplicati('Ci sono sale ripetute.', sale.map((s) => s.id), errori);
    duplicati('Ci sono tavoli ripetuti.', tavoli.map((t) => t.id), errori);
    duplicati('Ci sono unioni ripetute.', unioni.map((u) => u.id), errori);
    duplicati('Ci sono prenotazioni ripetute.', prenotazioni.map((p) => p.id), errori);
    duplicati('Ci sono serate ripetute.', serate.map((s) => s.data), errori);
    duplicati('Ci sono eliminazioni ripetute.', eliminazioni.map((x) => x.chiave), errori);
    if (sale.length === 0) errori.push('Il backup non contiene nessuna sala.');

    const idSale = new Set(sale.map((s) => s.id));
    const idTavoli = new Set(tavoli.map((t) => t.id));
    if (tavoli.some((t) => !idSale.has(t.salaId))) errori.push('Un tavolo appartiene a una sala che non esiste.');
    if (unioni.some((u) => u.tavoliIds.some((id) => !idTavoli.has(id)))) errori.push("Un'unione usa un tavolo che non esiste.");
    if (prenotazioni.some((p) => p.tavoliIds.some((id) => !idTavoli.has(id)))) {
      errori.push('Una prenotazione usa un tavolo che non esiste.');
    }
    if (prenotazioni.some((p) => p.salaId !== undefined && !idSale.has(p.salaId))) {
      errori.push('Una prenotazione usa una sala che non esiste.');
    }
  }

  if (errori.length > 0 || !impostazioni) {
    const mostrati = errori.slice(0, MAX_ERRORI);
    if (errori.length > MAX_ERRORI) mostrati.push(`…e altri ${errori.length - MAX_ERRORI} errori.`);
    return { ok: false, errori: mostrati };
  }
  return { ok: true, dati: { sale, tavoli, unioni, prenotazioni, serate, impostazioni, eliminazioni }, esportatoIl };
}

/** Legge il testo di un file di backup. Non lancia eccezioni. */
export function leggiBackup(testoFile: string): EsitoBackup {
  if (testoFile.length > DIMENSIONE_MASSIMA) return { ok: false, errori: ['Il file è troppo grande.'] };
  let grezzo: unknown;
  try {
    grezzo = JSON.parse(testoFile);
  } catch {
    return { ok: false, errori: ['Il file non è leggibile (non è un file JSON valido).'] };
  }
  return controllaBackup(grezzo);
}

/** Giorni dall'ultimo backup oltre i quali compare il promemoria. */
export const GIORNI_PROMEMORIA_BACKUP = 7;

/** Giorni interi passati da una data ISO; `null` se manca o non è valida. */
export function giorniDa(iso: string | undefined, adesso: Date = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.floor((adesso.getTime() - t) / 86_400_000);
}

/** Va ricordato di fare un backup: mai fatto, o fatto da troppi giorni. */
export function serveBackup(ultimoBackup: string | undefined, adesso: Date = new Date()): boolean {
  const g = giorniDa(ultimoBackup, adesso);
  return g === null || g >= GIORNI_PROMEMORIA_BACKUP;
}

/** Minuti prima del 1° turno da cui si considera iniziato il servizio. */
export const MINUTI_PRIMA_DEL_SERVIZIO = 60;

/**
 * Si è in servizio: da un'ora prima del 1° turno fino alle 6 del mattino dopo. Il promemoria del backup in quel
 * momento non compare (revisione 2026-12-10: non deve coprire la Serata mentre arrivano i clienti).
 */
export function inServizio(adesso: Date, inizioTurno1: string): boolean {
  const minuti = adesso.getHours() * 60 + adesso.getMinutes();
  if (minuti < 6 * 60) return true;
  const [h, m] = inizioTurno1.split(':').map(Number);
  return minuti >= (h ?? 0) * 60 + (m ?? 0) - MINUTI_PRIMA_DEL_SERVIZIO;
}

/** Riepilogo da mostrare prima di importare. */
export function contenutoBackup(d: DatiBackup): string {
  const date = d.prenotazioni.map((p) => p.data).sort();
  const periodo = date.length > 0 ? `, dal ${date[0]} al ${date[date.length - 1]}` : '';
  const n = d.prenotazioni.length;
  return `${n} ${n === 1 ? 'prenotazione' : 'prenotazioni'}${periodo}; ${d.tavoli.length} tavoli in ${d.sale.length} sale; ${d.unioni.length} unioni.`;
}
