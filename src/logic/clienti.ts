// Clienti già noti, ricavati dalle prenotazioni passate. Non c'è un archivio clienti separato:
// si usano solo i dati che le prenotazioni contengono già.

import type { Id, Prenotazione } from '../data/tipi';

export interface ClienteNoto {
  chiave: string;
  nome: string;
  telefono?: string;
  /** Valori dell'ultima prenotazione, per compilare il modulo. */
  persone: number;
  seggioloni: number;
  ora: string;
  note?: string;
  ultimaData: string;
  /** Quante prenotazioni ha fatto (escluse le cancellate). */
  volte: number;
}

/** Nome senza maiuscole, accenti e spazi doppi: "  Mârco  Rossi" → "marco rossi". */
export function normalizzaNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Stesso nome e stesso telefono (solo le cifre) = stesso cliente. */
export function chiaveCliente(p: Pick<Prenotazione, 'nome' | 'telefono'>): string {
  return `${normalizzaNome(p.nome)}|${(p.telefono ?? '').replace(/\D/g, '')}`;
}

/** L'ordine cronologico delle prenotazioni: data, poi momento in cui sono state create. */
function piuRecente(a: Prenotazione, b: Prenotazione): number {
  return b.data.localeCompare(a.data) || b.creataIl.localeCompare(a.creataIl);
}

/** Un cliente per ogni nome+telefono, con i dati della sua ultima prenotazione non cancellata. */
export function clientiNoti(prenotazioni: Prenotazione[]): ClienteNoto[] {
  const perChiave = new Map<string, ClienteNoto>();
  for (const p of [...prenotazioni].filter((x) => x.stato !== 'cancellata').sort(piuRecente)) {
    const chiave = chiaveCliente(p);
    const c = perChiave.get(chiave);
    if (c) {
      c.volte++;
      continue;
    }
    perChiave.set(chiave, {
      chiave,
      nome: p.nome,
      ...(p.telefono ? { telefono: p.telefono } : {}),
      persone: p.persone,
      seggioloni: p.seggioloni ?? 0,
      ora: p.ora,
      ...(p.note ? { note: p.note } : {}),
      ultimaData: p.data,
      volte: 1,
    });
  }
  return [...perChiave.values()];
}

/**
 * Clienti il cui nome contiene il testo scritto (almeno 2 lettere), prima quelli il cui nome
 * inizia così, poi i più abituali e i più recenti.
 */
export function cercaClienti(clienti: ClienteNoto[], testo: string, massimo = 5): ClienteNoto[] {
  const q = normalizzaNome(testo);
  if (q.length < 2) return [];
  const trovati = clienti.filter((c) => normalizzaNome(c.nome).includes(q));
  const inizia = (c: ClienteNoto) => (normalizzaNome(c.nome).split(' ').some((parola) => parola.startsWith(q)) ? 0 : 1);
  trovati.sort((a, b) => inizia(a) - inizia(b) || b.volte - a.volte || b.ultimaData.localeCompare(a.ultimaData));
  return trovati.slice(0, massimo);
}

/**
 * Tavoli in cui il cliente si è seduto l'ultima volta (prenotazioni di giorni precedenti, non cancellate
 * né "non presentato"). Vuoto se non c'è.
 */
export function tavoliUltimaVolta(p: Prenotazione, storico: Prenotazione[]): Id[] {
  const chiave = chiaveCliente(p);
  const precedenti = storico
    .filter(
      (x) =>
        x.id !== p.id &&
        x.data < p.data &&
        x.tavoliIds.length > 0 &&
        (x.stato === 'arrivato' || x.stato === 'in_attesa') &&
        chiaveCliente(x) === chiave,
    )
    .sort(piuRecente);
  return precedenti[0]?.tavoliIds ?? [];
}
