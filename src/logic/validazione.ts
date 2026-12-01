// Controlli puri sui dati prima del salvataggio (e, nella fase 4, prima dell'importazione di un backup).
// Ogni funzione restituisce l'elenco degli errori in italiano: vuoto = dati validi.

import {
  STATI_PRENOTAZIONE,
  type ConfigTurni,
  type Impostazioni,
  type Prenotazione,
  type Sala,
  type Tavolo,
  type Unione,
} from '../data/tipi';
import { isData, isOra, minutiSerata } from './date';

export const LIMITI = {
  nome: 80,
  note: 500,
  telefono: 25,
  nomeTavolo: 20,
  persone: 200,
  posti: 100,
} as const;

const RE_TELEFONO = /^\+?[\d\s./-]{3,}$/;

function testoValido(v: unknown, max: number, obbligatorio: boolean): boolean {
  if (v === undefined || v === null) return !obbligatorio;
  if (typeof v !== 'string') return false;
  const t = v.trim();
  if (obbligatorio && t.length === 0) return false;
  return t.length <= max;
}

function interoTra(v: unknown, min: number, max: number): boolean {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function numeroFinito(v: unknown): boolean {
  return typeof v === 'number' && Number.isFinite(v);
}

function idValido(v: unknown): boolean {
  return typeof v === 'string' && v.length > 0 && v.length <= 64;
}

function isoValido(v: unknown): boolean {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

function elencoId(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(idValido) && new Set(v).size === v.length;
}

export function erroriPrenotazione(p: Prenotazione): string[] {
  const e: string[] = [];
  if (!idValido(p.id)) e.push('Identificativo non valido.');
  if (!isData(p.data)) e.push('Data non valida.');
  if (!isOra(p.ora)) e.push('Orario non valido.');
  if (!testoValido(p.nome, LIMITI.nome, true)) e.push(`Il nome è obbligatorio (massimo ${LIMITI.nome} caratteri).`);
  if (!interoTra(p.persone, 1, LIMITI.persone)) e.push('Il numero di persone deve essere almeno 1.');
  if (p.telefono !== undefined) {
    if (!testoValido(p.telefono, LIMITI.telefono, false) || !RE_TELEFONO.test(p.telefono.trim())) {
      e.push('Numero di telefono non valido.');
    }
  }
  if (!testoValido(p.note, LIMITI.note, false)) e.push(`Le note possono avere al massimo ${LIMITI.note} caratteri.`);
  if (!elencoId(p.tavoliIds)) e.push('Elenco tavoli non valido.');
  if (p.turno !== 1 && p.turno !== 2) e.push('Turno non valido.');
  if (!STATI_PRENOTAZIONE.includes(p.stato)) e.push('Stato non valido.');
  if (p.arrivatoAlle !== undefined && !isoValido(p.arrivatoAlle)) e.push('Orario di arrivo non valido.');
  if (!isoValido(p.creataIl) || !isoValido(p.modificataIl)) e.push('Date di creazione/modifica non valide.');
  return e;
}

export function erroriTavolo(t: Tavolo): string[] {
  const e: string[] = [];
  if (!idValido(t.id) || !idValido(t.salaId)) e.push('Identificativo non valido.');
  if (!testoValido(t.nome, LIMITI.nomeTavolo, true)) e.push(`Il nome del tavolo è obbligatorio (massimo ${LIMITI.nomeTavolo} caratteri).`);
  if (!numeroFinito(t.ordine)) e.push('Ordine non valido.');
  if (![t.x, t.y].every(numeroFinito)) e.push('Posizione non valida.');
  if (![t.larghezza, t.altezza].every((v) => numeroFinito(v) && v > 0)) e.push('Dimensioni non valide.');
  if (![0, 90, 180, 270].includes(t.rotazione)) e.push('Rotazione non valida.');
  if (!interoTra(t.postiMax, 1, LIMITI.posti)) e.push('I posti massimi devono essere almeno 1.');
  if (!interoTra(t.postiIdeali, 1, LIMITI.posti) || t.postiIdeali > t.postiMax) {
    e.push('I posti ideali devono essere tra 1 e i posti massimi.');
  }
  if (!Array.isArray(t.sedute)) e.push('Sedute non valide.');
  if (typeof t.attivo !== 'boolean') e.push('Stato attivo non valido.');
  return e;
}

export function erroriUnione(u: Unione): string[] {
  const e: string[] = [];
  if (!idValido(u.id)) e.push('Identificativo non valido.');
  if (!testoValido(u.nome, LIMITI.nomeTavolo, true)) e.push('Il nome dell\'unione è obbligatorio.');
  if (u.tipo !== 'standard' && u.tipo !== 'frequente') e.push('Tipo di unione non valido.');
  if (!elencoId(u.tavoliIds) || u.tavoliIds.length < 2) e.push('Un\'unione deve avere almeno due tavoli diversi.');
  if (!interoTra(u.postiMax, 1, LIMITI.posti)) e.push('I posti massimi devono essere almeno 1.');
  if (!interoTra(u.postiIdeali, 1, LIMITI.posti) || u.postiIdeali > u.postiMax) {
    e.push('I posti ideali devono essere tra 1 e i posti massimi.');
  }
  return e;
}

export function erroriSala(s: Sala): string[] {
  const e: string[] = [];
  if (!idValido(s.id)) e.push('Identificativo non valido.');
  if (!testoValido(s.nome, LIMITI.nome, true)) e.push('Il nome della sala è obbligatorio.');
  if (![s.larghezza, s.altezza].every((v) => numeroFinito(v) && v > 0)) e.push('Dimensioni della sala non valide.');
  if (!Array.isArray(s.elementi)) e.push('Elementi della piantina non validi.');
  return e;
}

export function erroriTurni(c: ConfigTurni): string[] {
  const e: string[] = [];
  if (typeof c.doppioTurno !== 'boolean') e.push('Impostazione doppio turno non valida.');
  if (!isOra(c.inizioTurno1) || !isOra(c.inizioTurno2)) {
    e.push('Orari dei turni non validi.');
  } else if (minutiSerata(c.inizioTurno2) <= minutiSerata(c.inizioTurno1)) {
    e.push('Il 2° turno deve iniziare dopo il 1°.');
  }
  return e;
}

export function erroriImpostazioni(i: Impostazioni): string[] {
  const e = erroriTurni(i.turniPredefiniti);
  if (!['scuro', 'chiaro', 'sistema'].includes(i.tema)) e.push('Tema non valido.');
  if (i.ultimoBackup !== undefined && !isoValido(i.ultimoBackup)) e.push('Data dell\'ultimo backup non valida.');
  return e;
}
