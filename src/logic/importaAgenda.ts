// Importazione delle prenotazioni dalla pagina dell'agenda: il testo (JSON) generato da un'AI a partire dalla
// foto, con il prompt in PROMPT_AGENDA.md. Funzioni pure.
//
// Il testo viene da fuori (incollato o da un file): è un dato non fidato. Si leggono solo i campi conosciuti,
// ogni valore viene controllato e, dove si può, sistemato (es. "20.30" → "20:30") con un avviso. Le righe con
// errori non si importano. Niente viene salvato qui: l'anteprima la mostra l'interfaccia.

import type { NuovaPrenotazione } from '../data/repository';
import { TAG_PRENOTAZIONE, type ConfigTurni, type Prenotazione, type TagPrenotazione } from '../data/tipi';
import { normalizzaNome, segnalazioneTelefono } from './clienti';
import { isData, isOra, turnoPerOra } from './date';
import { isOggetto, LIMITI, RE_TELEFONO } from './validazione';

export const FORMATO_AGENDA = 'agenda-prenotazioni';
/** Caratteri al massimo del testo incollato (una pagina d'agenda ne usa pochi kB). */
export const MASSIMO_TESTO = 200_000;
export const MASSIMO_RIGHE = 150;

/** Tag che si possono importare: "da non riprendere" si decide solo nell'app, mai da una foto. */
export const TAG_IMPORTABILI: readonly TagPrenotazione[] = TAG_PRENOTAZIONE.filter((t) => t !== 'da-non-riprendere');

export interface CampiAgenda {
  ora: string;
  nome: string;
  persone: number;
  seggioloni: number;
  telefono?: string;
  note?: string;
  tag: TagPrenotazione[];
}

/** Valori di una riga come testo, per mostrarli e correggerli a mano nell'anteprima. */
export interface ValoriAgenda {
  ora: string;
  nome: string;
  persone: string;
  seggioloni: string;
  telefono: string;
  note: string;
  tag: TagPrenotazione[];
}

export interface RigaAgenda {
  /** Posizione nel testo, da 1. */
  numero: number;
  /** Presenti solo se la riga non ha errori. */
  campi?: CampiAgenda;
  /** Ciò che si è letto (già sistemato, se la riga è valida): si mostra e si corregge. */
  valori: ValoriAgenda;
  /** Corretta a mano nell'anteprima. */
  corretta?: boolean;
  /** Impediscono l'importazione della riga. */
  errori: string[];
  /** Da guardare, ma la riga si può importare. */
  avvisi: string[];
  /** Sembra già inserita (stesso nome lo stesso giorno): si segnala con un avviso. */
  giaPresente?: boolean;
}

export type EsitoAgenda =
  | { ok: true; data?: string; avvisi: string[]; righe: RigaAgenda[] }
  | { ok: false; errori: string[] };

/** Toglie il testo attorno al JSON: blocchi ```json, frasi prima e dopo. */
function estraiJson(testo: string): string | null {
  const senzaRecinti = testo.replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '');
  const inizioOggetto = senzaRecinti.indexOf('{');
  const inizioElenco = senzaRecinti.indexOf('[');
  const comeElenco = inizioElenco !== -1 && (inizioOggetto === -1 || inizioElenco < inizioOggetto);
  const inizio = comeElenco ? inizioElenco : inizioOggetto;
  const fine = senzaRecinti.lastIndexOf(comeElenco ? ']' : '}');
  if (inizio === -1 || fine <= inizio) return null;
  return senzaRecinti.slice(inizio, fine + 1);
}

/** "20:30", "20.30", "20,30", "20h30", "2030", "20" → "20:30"/"20:00". Le 6–11 diventano sera (8:30 → 20:30). */
export function normalizzaOra(v: unknown): { ora?: string; avviso?: string } {
  if (typeof v !== 'string' && typeof v !== 'number') return {};
  const t = String(v).trim().toLowerCase().replace(/\s+/g, '');
  const m = /^(\d{1,2})(?:[:.,h]?(\d{2}))?$/.exec(t);
  if (!m) return {};
  let h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  if (h > 23 || min > 59) return {};
  let avviso: string | undefined;
  if (h >= 6 && h <= 11) {
    const prima = `${h}:${String(min).padStart(2, '0')}`;
    h += 12;
    avviso = `Orario "${prima}" letto come ${h}:${String(min).padStart(2, '0')}.`;
  } else if (h >= 12 && h <= 17) {
    avviso = 'Orario insolito per la serata: controlla.';
  }
  return { ora: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, ...(avviso ? { avviso } : {}) };
}

/** Intero da numero o testo ("4", " 4 "); `undefined` se non lo è. */
function intero(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isInteger(v) ? v : undefined;
  if (typeof v === 'string' && /^\s*\d{1,4}\s*$/.test(v)) return Number(v);
  return undefined;
}

/** "Giro pizza", "giro_pizza", "GIRO-PIZZA" → "giro-pizza". */
function chiaveTag(v: string): string {
  return normalizzaNome(v).replace(/[\s_]+/g, '-');
}

function testoBreve(v: unknown, max = 80): string {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (typeof v === 'number') return String(v);
  return '';
}

const VALORI_VUOTI: ValoriAgenda = { ora: '', nome: '', persone: '', seggioloni: '', telefono: '', note: '', tag: [] };

function leggiRiga(grezza: unknown, numero: number): RigaAgenda {
  const errori: string[] = [];
  const avvisi: string[] = [];
  if (!isOggetto(grezza)) {
    return { numero, valori: VALORI_VUOTI, errori: ['Riga non leggibile.'], avvisi };
  }

  // Nome
  const nome = typeof grezza.nome === 'string' ? grezza.nome.replace(/\s+/g, ' ').trim() : '';
  if (!nome) errori.push('Manca il nome.');
  else if (nome.length > LIMITI.nome) errori.push(`Nome troppo lungo (massimo ${LIMITI.nome} caratteri).`);

  // Orario
  const { ora, avviso: avvisoOra } = normalizzaOra(grezza.ora);
  if (!ora) errori.push(grezza.ora === undefined || grezza.ora === '' ? "Manca l'orario." : 'Orario non valido.');
  else if (avvisoOra) avvisi.push(avvisoOra);

  // Persone e seggioloni: accetta anche "3+1" scritto come nell'agenda.
  let persone = intero(grezza.persone);
  let seggioloni = grezza.seggioloni === undefined || grezza.seggioloni === null || grezza.seggioloni === '' ? 0 : intero(grezza.seggioloni);
  const piu = typeof grezza.persone === 'string' ? /^\s*(\d{1,3})\s*\+\s*(\d{1,2})\s*$/.exec(grezza.persone) : null;
  if (piu) {
    persone = Number(piu[1]);
    seggioloni = (seggioloni ?? 0) + Number(piu[2]);
  }
  if (persone === undefined) errori.push(grezza.persone === undefined ? 'Manca il numero di persone.' : 'Numero di persone non valido.');
  else if (persone < 1 || persone > LIMITI.persone) errori.push(`Il numero di persone deve essere tra 1 e ${LIMITI.persone}.`);
  if (seggioloni === undefined || seggioloni < 0 || seggioloni > LIMITI.seggioloni) {
    avvisi.push('Seggioloni non validi: non verranno segnati.');
    seggioloni = 0;
  }

  // Telefono: se non è valido si importa la prenotazione senza.
  let telefono: string | undefined;
  if (typeof grezza.telefono === 'string' || typeof grezza.telefono === 'number') {
    const t = String(grezza.telefono).trim();
    if (t) {
      if (t.length <= LIMITI.telefono && RE_TELEFONO.test(t) && t.replace(/\D/g, '').length >= 6) telefono = t;
      else avvisi.push(`Telefono "${t.slice(0, 30)}" non valido: non verrà salvato.`);
    }
  }

  // Note
  let note: string | undefined;
  if (typeof grezza.note === 'string' && grezza.note.trim()) {
    note = grezza.note.replace(/\s+/g, ' ').trim();
    if (note.length > LIMITI.note) {
      note = note.slice(0, LIMITI.note);
      avvisi.push(`Note accorciate a ${LIMITI.note} caratteri.`);
    }
  }

  // Tag
  const tag: TagPrenotazione[] = [];
  if (Array.isArray(grezza.tag)) {
    for (const v of grezza.tag.slice(0, 10)) {
      if (typeof v !== 'string') continue;
      const k = chiaveTag(v);
      if (k === 'da-non-riprendere') avvisi.push('"Da non riprendere" si segna solo dall\'app: ignorato.');
      else if ((TAG_IMPORTABILI as readonly string[]).includes(k)) {
        if (!tag.includes(k as TagPrenotazione)) tag.push(k as TagPrenotazione);
      } else avvisi.push(`Tag "${v.slice(0, 30)}" sconosciuto: ignorato.`);
    }
  }

  // Dubbio lasciato aperto dall'AI: si mostra, non si salva.
  if (typeof grezza.dubbio === 'string' && grezza.dubbio.trim()) {
    avvisi.push(`Dubbio: ${grezza.dubbio.replace(/\s+/g, ' ').trim().slice(0, 200)}`);
  }

  const valori: ValoriAgenda = {
    ora: ora ?? testoBreve(grezza.ora, 20),
    nome: nome.slice(0, LIMITI.nome) || testoBreve(grezza.nome),
    persone: persone !== undefined ? String(persone) : testoBreve(grezza.persone, 20),
    seggioloni: seggioloni ? String(seggioloni) : '',
    telefono: telefono ?? '',
    note: note ?? '',
    tag,
  };
  if (errori.length > 0 || !ora || persone === undefined) return { numero, valori, errori, avvisi };
  return {
    numero,
    valori,
    errori,
    avvisi,
    campi: { ora, nome, persone, seggioloni: seggioloni ?? 0, ...(telefono ? { telefono } : {}), ...(note ? { note } : {}), tag },
  };
}

/**
 * Riga corretta a mano nell'anteprima: si ricontrolla come se venisse dal testo. L'eventuale dubbio dell'AI
 * si considera risolto.
 */
export function correggiRiga(numero: number, valori: ValoriAgenda): RigaAgenda {
  const grezza: Record<string, unknown> = {
    ora: valori.ora,
    nome: valori.nome,
    persone: valori.persone,
    seggioloni: valori.seggioloni,
    telefono: valori.telefono,
    note: valori.note,
    tag: valori.tag,
  };
  return { ...leggiRiga(grezza, numero), corretta: true };
}

/** Legge il testo incollato (o il contenuto del file). */
export function leggiAgenda(testo: string): EsitoAgenda {
  if (testo.length > MASSIMO_TESTO) return { ok: false, errori: ['Il testo è troppo lungo per una pagina di agenda.'] };
  if (!testo.trim()) return { ok: false, errori: ['Incolla il testo generato dall\'AI.'] };
  const json = estraiJson(testo);
  if (!json) return { ok: false, errori: ['Nel testo non ci sono prenotazioni: copia tutto il blocco di codice generato dall\'AI.'] };
  let valore: unknown;
  try {
    valore = JSON.parse(json);
  } catch {
    return { ok: false, errori: ['Il testo non è completo o è stato modificato: copia di nuovo tutto il blocco generato dall\'AI.'] };
  }

  const avvisi: string[] = [];
  let elenco: unknown;
  let data: string | undefined;
  if (Array.isArray(valore)) elenco = valore;
  else if (isOggetto(valore)) {
    if (valore.formato !== undefined && valore.formato !== FORMATO_AGENDA) {
      return { ok: false, errori: ['Questo testo non è un elenco di prenotazioni dell\'agenda.'] };
    }
    if (valore.versione !== undefined && valore.versione !== 1) {
      return { ok: false, errori: ['Versione del formato non riconosciuta: usa il prompt aggiornato.'] };
    }
    elenco = valore.prenotazioni;
    if (valore.data !== undefined && valore.data !== null && valore.data !== '') {
      if (isData(valore.data)) data = valore.data;
      else avvisi.push('La data scritta nel testo non è valida: si usa quella scelta nell\'app.');
    }
  }
  if (!Array.isArray(elenco)) return { ok: false, errori: ['Nel testo manca l\'elenco "prenotazioni".'] };
  if (elenco.length === 0) return { ok: false, errori: ['L\'elenco delle prenotazioni è vuoto.'] };
  if (elenco.length > MASSIMO_RIGHE) return { ok: false, errori: [`Troppe righe (massimo ${MASSIMO_RIGHE}).`] };

  return { ok: true, ...(data ? { data } : {}), avvisi, righe: elenco.map((r, i) => leggiRiga(r, i + 1)) };
}

/**
 * Confronta le righe con le prenotazioni del giorno scelto (doppioni) e con lo storico (numeri segnati
 * "da non riprendere"). Restituisce righe nuove, con gli avvisi aggiunti.
 */
export function confrontaAgenda(righe: RigaAgenda[], delGiorno: Prenotazione[], storico: Prenotazione[]): RigaAgenda[] {
  const presenti = delGiorno.filter((p) => p.stato !== 'cancellata');
  const visti = new Map<string, number>();
  return righe.map((r) => {
    if (!r.campi) return r;
    const avvisi = [...r.avvisi];
    const nome = normalizzaNome(r.campi.nome);
    const uguale = presenti.find((p) => normalizzaNome(p.nome) === nome);
    if (uguale) avvisi.push(`Sembra già inserita: ${uguale.nome}, ${uguale.persone} persone alle ${uguale.ora}.`);
    const chiave = `${nome}|${r.campi.ora}`;
    const prima = visti.get(chiave);
    if (prima !== undefined) avvisi.push(`Uguale alla riga ${prima}: controlla che non sia ripetuta.`);
    else visti.set(chiave, r.numero);
    const segnalata = segnalazioneTelefono(r.campi.telefono, storico);
    if (segnalata) avvisi.push(`Numero segnato "da non riprendere" (${segnalata.nome}${segnalata.motivo ? `: ${segnalata.motivo}` : ''}).`);
    return { ...r, avvisi, giaPresente: uguale !== undefined };
  });
}

/**
 * Prenotazioni da creare per le righe scelte, nel giorno scelto (turno ricavato dall'orario). I gruppi grandi del
 * 1° turno restano tutta la sera, come nel modulo.
 */
export function prenotazioniDaAgenda(
  righe: RigaAgenda[],
  data: string,
  turni: ConfigTurni,
  sogliaGruppoGrande = Infinity,
): NuovaPrenotazione[] {
  return righe.flatMap((r) => {
    const c = r.campi;
    if (!c || !isOra(c.ora)) return [];
    const turno = turnoPerOra(c.ora, turni);
    return [
      {
        data,
        ora: c.ora,
        nome: c.nome,
        persone: c.persone,
        seggioloni: c.seggioloni,
        ...(c.telefono ? { telefono: c.telefono } : {}),
        ...(c.note ? { note: c.note } : {}),
        ...(c.tag.length > 0 ? { tag: c.tag } : {}),
        tavoliIds: [],
        turno,
        ...(turno === 1 && c.persone >= sogliaGruppoGrande ? { tuttaSera: true as const } : {}),
        stato: 'in_attesa' as const,
      },
    ];
  });
}
