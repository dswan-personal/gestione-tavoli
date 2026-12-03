import { getDati } from '../data';
import type { Impostazioni, Prenotazione, Sala, Serata, StatoPrenotazione, Tavolo, Unione } from '../data/tipi';
import { nomeCombinazione } from '../logic/assegnazioneTavoli';

/** Tutto ciò che serve per lavorare sulle prenotazioni di un giorno. */
export interface DatiGiorno {
  data: string;
  serata: Serata;
  prenotazioni: Prenotazione[];
  sale: Sala[];
  tavoli: Tavolo[];
  unioni: Unione[];
  impostazioni: Impostazioni;
}

export const NOMI_STATO: Record<StatoPrenotazione, string> = {
  in_attesa: 'In attesa',
  arrivato: 'Arrivato',
  non_presentato: 'Non presentato',
  cancellata: 'Cancellata',
};

/** Dove siede la prenotazione, come lo dicono i camerieri. `null` se non è ancora assegnata. */
export function postoPrenotazione(p: Prenotazione, d: Pick<DatiGiorno, 'tavoli' | 'unioni' | 'sale'>): string | null {
  if (p.tavoliIds.length > 0) return nomeCombinazione(p.tavoliIds, d.tavoli, d.unioni);
  if (p.salaId) return `${d.sale.find((s) => s.id === p.salaId)?.nome ?? 'Sala'} (tavolo da decidere)`;
  return null;
}

/** Legge dal dispositivo tutto ciò che serve per un giorno. */
export async function caricaGiorno(data: string): Promise<DatiGiorno> {
  const d = await getDati();
  const [serata, prenotazioni, sale, tavoli, unioni, impostazioni] = await Promise.all([
    d.getSerata(data),
    d.getPrenotazioni(data),
    d.getSale(),
    d.getTavoli(),
    d.getUnioni(),
    d.getImpostazioni(),
  ]);
  return { data, serata, prenotazioni, sale, tavoli, unioni, impostazioni };
}

/** "giovedì 31 dicembre" */
export function titoloData(data: string, conAnno = false): string {
  const [a, m, g] = data.split('-').map(Number) as [number, number, number];
  return new Date(a, m - 1, g).toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(conAnno ? { year: 'numeric' } : {}),
  });
}

/** "3 persone", oppure "3 persone + 1 seggiolone". */
export function testoPersone(p: Pick<Prenotazione, 'persone' | 'seggioloni'>): string {
  const persone = `${p.persone} ${p.persone === 1 ? 'persona' : 'persone'}`;
  const s = p.seggioloni ?? 0;
  return s > 0 ? `${persone} + ${s} ${s === 1 ? 'seggiolone' : 'seggioloni'}` : persone;
}
