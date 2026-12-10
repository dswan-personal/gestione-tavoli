// Controlli puri sui dati prima del salvataggio (e, nella fase 4, prima dell'importazione di un backup).
// Ogni funzione restituisce l'elenco degli errori in italiano: vuoto = dati validi.

import {
  COLORI_SEDIA,
  FORME_SALA,
  POSTI_SCELTI,
  STATI_PRENOTAZIONE,
  TAG_PRENOTAZIONE,
  type ColoreSedia,
  TIPI_ELEMENTI,
  type ConfigTurni,
  type Eliminazione,
  type Impostazioni,
  type Prenotazione,
  type Sala,
  type Serata,
  type Tavolo,
  type Unione,
} from '../data/tipi';
import { isData, isOra, minutiSerata } from './date';

export const LIMITI = {
  /** Tavoli (e unioni) al massimo in una sala disposta per una serata. */
  tavoliPerSala: 200,
  nome: 80,
  note: 500,
  /** Motivo di "da non riprendere": breve. */
  motivoBlocco: 120,
  telefono: 25,
  nomeTavolo: 20,
  persone: 200,
  seggioloni: 20,
  posti: 100,
} as const;

export const RE_TELEFONO = /^\+?[\d\s./-]{3,}$/;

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

/** Oggetto semplice (non null, non array). */
export function isOggetto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const LATI: readonly string[] = ['nord', 'sud', 'est', 'ovest'];

/** Sedie scelte a mano: lati conosciuti, posti conosciuti, non più posti di quanti ne stanno attorno a un tavolo. */
function sedieScelteValide(s: unknown): boolean {
  if (!isOggetto(s) || !elencoId(s.tavoliIds) || !interoTra(s.persone, 1, LIMITI.persone)) return false;
  if (!interoTra(s.seggioloni, 0, LIMITI.seggioloni) || !isOggetto(s.lati)) return false;
  let posti = 0;
  for (const [lato, elenco] of Object.entries(s.lati)) {
    if (!LATI.includes(lato) || !Array.isArray(elenco) || elenco.length > LIMITI.posti) return false;
    if (!elenco.every((x) => (POSTI_SCELTI as readonly unknown[]).includes(x))) return false;
    posti += elenco.length;
  }
  return posti <= LIMITI.persone + LIMITI.seggioloni;
}
const TIPI_ELEMENTO: readonly string[] = TIPI_ELEMENTI;

function sedutaValida(s: unknown): boolean {
  return (
    isOggetto(s) &&
    (s.tipo === 'sedia' || s.tipo === 'divanetto') &&
    typeof s.lato === 'string' &&
    LATI.includes(s.lato) &&
    interoTra(s.quantita, 1, 20) &&
    (s.colore === undefined || (s.tipo === 'sedia' && COLORI_SEDIA.includes(s.colore as ColoreSedia))) &&
    (s.aggiuntiva === undefined || typeof s.aggiuntiva === 'boolean') &&
    (s.senzaBraccioli === undefined || (s.tipo === 'sedia' && typeof s.senzaBraccioli === 'boolean'))
  );
}

function elementoValido(el: unknown): boolean {
  return (
    isOggetto(el) &&
    idValido(el.id) &&
    typeof el.tipo === 'string' &&
    TIPI_ELEMENTO.includes(el.tipo) &&
    [el.x, el.y].every(numeroFinito) &&
    [el.larghezza, el.altezza].every((v) => numeroFinito(v) && (v as number) > 0) &&
    testoValido(el.etichetta, LIMITI.nome, false)
  );
}

export function erroriPrenotazione(p: Prenotazione): string[] {
  const e: string[] = [];
  if (!idValido(p.id)) e.push('Identificativo non valido.');
  if (!isData(p.data)) e.push('Data non valida.');
  if (!isOra(p.ora)) e.push('Orario non valido.');
  if (!testoValido(p.nome, LIMITI.nome, true)) e.push(`Il nome è obbligatorio (massimo ${LIMITI.nome} caratteri).`);
  if (!interoTra(p.persone, 1, LIMITI.persone)) e.push('Il numero di persone deve essere almeno 1.');
  if (p.seggioloni !== undefined && !interoTra(p.seggioloni, 0, LIMITI.seggioloni)) {
    e.push(`I seggioloni devono essere tra 0 e ${LIMITI.seggioloni}.`);
  }
  if (p.telefono !== undefined) {
    if (!testoValido(p.telefono, LIMITI.telefono, false) || !RE_TELEFONO.test(p.telefono.trim())) {
      e.push('Numero di telefono non valido.');
    }
  }
  if (!testoValido(p.note, LIMITI.note, false)) e.push(`Le note possono avere al massimo ${LIMITI.note} caratteri.`);
  if (p.tag !== undefined) {
    if (!Array.isArray(p.tag) || !p.tag.every((t) => TAG_PRENOTAZIONE.includes(t)) || new Set(p.tag).size !== p.tag.length) {
      e.push('Tag della prenotazione non validi.');
    }
  }
  if (p.motivoBlocco !== undefined) {
    if (!p.tag?.includes('da-non-riprendere')) e.push('Il motivo si scrive solo per chi è da non riprendere.');
    if (!testoValido(p.motivoBlocco, LIMITI.motivoBlocco, false)) {
      e.push(`Il motivo può avere al massimo ${LIMITI.motivoBlocco} caratteri.`);
    }
  }
  if (!elencoId(p.tavoliIds)) e.push('Elenco tavoli non valido.');
  if (p.sedie !== undefined && !sedieScelteValide(p.sedie)) e.push('Sedie scelte non valide.');
  if (p.salaId !== undefined && !idValido(p.salaId)) e.push('Sala non valida.');
  if (p.turno !== 1 && p.turno !== 2) e.push('Turno non valido.');
  if (p.tuttaSera !== undefined && (p.tuttaSera !== true || p.turno !== 1)) e.push('"Tutta la sera" vale solo per il 1° turno.');
  if (!STATI_PRENOTAZIONE.includes(p.stato)) e.push('Stato non valido.');
  if (p.arrivatoAlle !== undefined && !isoValido(p.arrivatoAlle)) e.push('Orario di arrivo non valido.');
  if (p.andatoViaAlle !== undefined && !isoValido(p.andatoViaAlle)) e.push('Orario di uscita non valido.');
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
  if (!Array.isArray(t.sedute) || t.sedute.length > 20 || !t.sedute.every(sedutaValida)) e.push('Sedute non valide.');
  if (typeof t.attivo !== 'boolean') e.push('Stato attivo non valido.');
  if (typeof t.unibile !== 'boolean') e.push('Impostazione "unibile" non valida.');
  if (t.nomeAMano !== undefined && t.nomeAMano !== true) e.push('Impostazione "numero fisso" non valida.');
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
  if (typeof u.divisibile !== 'boolean') e.push('Impostazione "divisibile" non valida.');
  return e;
}

export function erroriSala(s: Sala): string[] {
  const e: string[] = [];
  if (!idValido(s.id)) e.push('Identificativo non valido.');
  if (!testoValido(s.nome, LIMITI.nome, true)) e.push('Il nome della sala è obbligatorio.');
  if (![s.larghezza, s.altezza].every((v) => numeroFinito(v) && v > 0)) e.push('Dimensioni della sala non valide.');
  if (s.forma !== undefined && !FORME_SALA.includes(s.forma)) e.push('Forma della sala non valida.');
  if (s.unioniLibere !== undefined && typeof s.unioniLibere !== 'boolean') e.push('Impostazione delle unioni della sala non valida.');
  if (!Array.isArray(s.elementi) || s.elementi.length > 500 || !s.elementi.every(elementoValido)) {
    e.push('Elementi della piantina non validi.');
  }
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

export function erroriSerata(s: Serata): string[] {
  const e = erroriTurni(s);
  if (!isData(s.data)) e.push('Data della serata non valida.');
  if (typeof s.salaSottoAperta !== 'boolean') e.push('Impostazione della sala tavoloni non valida.');
  if (s.disposizioni !== undefined) e.push(...erroriDisposizioni(s.disposizioni));
  if (s.modificataIl !== undefined && !isoValido(s.modificataIl)) e.push('Data di modifica della serata non valida.');
  return e;
}

/** Ricordo di una prenotazione eliminata o di una serata rimessa come prima. */
export function erroriEliminazione(x: Eliminazione): string[] {
  const e: string[] = [];
  if (x.tipo !== 'prenotazione' && x.tipo !== 'serata') e.push('Tipo non valido.');
  if (!idValido(x.id)) e.push('Identificativo non valido.');
  if (!isData(x.data)) e.push('Data non valida.');
  if (x.tipo === 'serata' && x.id !== x.data) e.push('Data della serata non valida.');
  if (x.chiave !== `${x.tipo}:${x.id}`) e.push('Chiave non valida.');
  if (!isoValido(x.eliminataIl)) e.push("Data dell'eliminazione non valida.");
  return e;
}

/** Disposizioni delle sale per una serata: tavoli e unioni validi, ogni tavolo nella sua sala. */
function erroriDisposizioni(d: unknown): string[] {
  if (!isOggetto(d)) return ['Disposizione della serata non valida.'];
  const voci = Object.entries(d);
  if (voci.length > 50) return ['Troppe sale disposte per la serata.'];
  for (const [salaId, disp] of voci) {
    if (!idValido(salaId) || !isOggetto(disp) || !Array.isArray(disp.tavoli) || !Array.isArray(disp.unioni)) {
      return ['Disposizione della serata non valida.'];
    }
    if (disp.tavoli.length > LIMITI.tavoliPerSala || disp.unioni.length > LIMITI.tavoliPerSala) {
      return ['Troppi tavoli nella disposizione della serata.'];
    }
    const tavoli = disp.tavoli as Tavolo[];
    for (const t of tavoli) {
      if (!isOggetto(t) || erroriTavolo(t).length > 0 || t.salaId !== salaId) return ['Un tavolo della serata non è valido.'];
    }
    const ids = new Set(tavoli.map((t) => t.id));
    if (ids.size !== tavoli.length) return ['Due tavoli della serata hanno lo stesso identificativo.'];
    for (const u of disp.unioni as Unione[]) {
      if (!isOggetto(u) || erroriUnione(u).length > 0 || !u.tavoliIds.every((id) => ids.has(id))) {
        return ['Un\'unione della serata non è valida.'];
      }
    }
  }
  return [];
}

export function erroriImpostazioni(i: Impostazioni): string[] {
  const e = erroriTurni(i.turniPredefiniti);
  if (!interoTra(i.sogliaGruppoGrande, 2, LIMITI.persone)) e.push('La soglia dei gruppi grandi deve essere almeno 2.');
  if (!interoTra(i.seggioloni, 0, LIMITI.seggioloni)) e.push(`I seggioloni devono essere tra 0 e ${LIMITI.seggioloni}.`);
  if (!['scuro', 'chiaro', 'sistema'].includes(i.tema)) e.push('Tema non valido.');
  if (i.ultimoBackup !== undefined && !isoValido(i.ultimoBackup)) e.push('Data dell\'ultimo backup non valida.');
  return e;
}
