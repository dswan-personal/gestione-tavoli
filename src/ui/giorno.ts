import { getDati } from '../data';
import type { NomeIcona } from './iconeDati';
import type { TagPrenotazione, Id, Impostazioni, Prenotazione, Sala, Serata, StatoPrenotazione, Tavolo, Unione } from '../data/tipi';
import { nelTurno, nomeCombinazione } from '../logic/assegnazioneTavoli';
import { piantinaSerata } from '../logic/disposizione';
import { nomeConNumeri, numeriDelleFile } from '../logic/numerazione';
import { FILE_NUMERATE, ID_SALA_TAVOLONI, SEDIE_DEL_LOCALE } from '../data/datiIniziali';
import { apparecchia, type Apparecchiatura } from '../logic/sedie';
import { nomeSulTavolo } from '../logic/clienti';
import type { GruppoTavoli } from './Piantina';

/** Tutto ciò che serve per lavorare sulle prenotazioni di un giorno. `tavoli` e `unioni` sono quelli della serata. */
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
  andato_via: 'Andati via',
  non_presentato: 'Non presentato',
  cancellata: 'Cancellata',
};

/**
 * Numero di ogni tavolo nel turno, come lo dicono i camerieri: nella colonna centrale si conta dall'ingresso,
 * un numero per ogni tavolo che vedono (con 10, 9 e 8 uniti, il 7 diventa il 9).
 */
export function numeriTurno(d: Pick<DatiGiorno, 'tavoli' | 'prenotazioni'>, turno: 1 | 2): Map<Id, string> {
  return numeriDelleFile(d.tavoli, d.prenotazioni.filter((p) => nelTurno(p, turno)), FILE_NUMERATE);
}

/** Nome di un gruppo di tavoli nel turno: il numero dei camerieri, altrimenti i nomi dei tavoli ("10 + 9"). */
export function nomeTavoli(tavoliIds: Id[], d: Pick<DatiGiorno, 'tavoli' | 'unioni' | 'prenotazioni'>, turno: 1 | 2): string {
  return nomeConNumeri(tavoliIds, numeriTurno(d, turno), nomeCombinazione(tavoliIds, d.tavoli, d.unioni));
}

/**
 * Dove siede la prenotazione, come lo dicono i camerieri. `null` se non è ancora assegnata.
 * `turno`: il turno che si sta guardando. Conta per chi resta tutta la sera, perché nel 2° turno i numeri
 * possono essere diversi da quelli del 1° (la piantina e la riga devono dire lo stesso numero).
 */
export function postoPrenotazione(
  p: Prenotazione,
  d: Pick<DatiGiorno, 'tavoli' | 'unioni' | 'sale' | 'prenotazioni'>,
  turno: 1 | 2 = p.turno,
): string | null {
  if (p.tavoliIds.length > 0) return nomeTavoli(p.tavoliIds, d, p.tuttaSera ? turno : p.turno);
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
  // Le sale disposte solo per questa serata sostituiscono quelle di sempre.
  return { data, serata, prenotazioni, sale, ...piantinaSerata(tavoli, unioni, serata), impostazioni };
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

/**
 * Cosa disegnare sulla piantina per le prenotazioni di un turno: i tavoli uniti (come un tavolo solo, con il
 * nome della prenotazione) e i seggioloni (sul primo tavolo della prenotazione). I doppi interi (es. 6 + 6b)
 * li disegna già la piantina.
 */
export function decorazioniPiantina(
  prenotazioni: Prenotazione[],
  d: Pick<DatiGiorno, 'tavoli' | 'unioni'> & Partial<Pick<DatiGiorno, 'sale'>>,
): { gruppi: GruppoTavoli[]; seggioloni: Map<string, number>; numeri: Map<Id, string>; apparecchiatura: Apparecchiatura } {
  // `prenotazioni` sono quelle di un turno: i numeri della colonna centrale dipendono da come sono uniti i tavoli.
  const numeri = numeriDelleFile(d.tavoli, prenotazioni, FILE_NUMERATE);
  const gruppi: GruppoTavoli[] = [];
  const gruppiSedie: { ids: Id[]; prenotazioneId: Id }[] = [];
  const seggioloni = new Map<string, number>();
  for (const p of prenotazioni) {
    if (p.tavoliIds.length === 0) continue;
    if ((p.seggioloni ?? 0) > 0) seggioloni.set(p.tavoliIds[0]!, p.seggioloni!);
    if (p.tavoliIds.length < 2) continue;
    const doppio = d.unioni.some(
      (u) => u.tipo === 'standard' && u.tavoliIds.length === p.tavoliIds.length && u.tavoliIds.every((id) => p.tavoliIds.includes(id)),
    );
    if (doppio) continue;
    gruppiSedie.push({ ids: p.tavoliIds, prenotazioneId: p.id });
    gruppi.push({
      ids: p.tavoliIds,
      nome: nomeConNumeri(p.tavoliIds, numeri, nomeCombinazione(p.tavoliIds, d.tavoli, d.unioni)),
      nota: nomeSulTavolo(p.nome, 12),
    });
  }
  const apparecchiatura = apparecchia({
    tavoli: d.tavoli,
    prenotazioni,
    gruppi: gruppiSedie,
    totali: { sopra: { ...SEDIE_DEL_LOCALE.sopra }, tavoloni: { ...SEDIE_DEL_LOCALE.tavoloni } },
    zonaDi: (salaId) => (salaId === ID_SALA_TAVOLONI ? 'tavoloni' : 'sopra'),
    // Dove una sedia non può stare: colonne, muri, banconi e piante.
    ostacoli: new Map(
      (d.sale ?? []).map((s) => [
        s.id,
        s.elementi.filter((e) => e.tipo === 'colonna' || e.tipo === 'muro' || e.tipo === 'bancone' || e.tipo === 'pianta'),
      ]),
    ),
  });
  return { gruppi, seggioloni, numeri, apparecchiatura };
}

/** Sedie di un turno: quante restano fuori e quante mancano. */
export function sedieTurno(d: Pick<DatiGiorno, 'tavoli' | 'unioni' | 'prenotazioni'> & Partial<Pick<DatiGiorno, 'sale'>>, turno: 1 | 2): Apparecchiatura {
  return decorazioniPiantina(d.prenotazioni.filter((p) => nelTurno(p, turno) && p.tavoliIds.length > 0), d).apparecchiatura;
}

/** Nome e icona di ogni tag della prenotazione (design system: pagina Icone). */
export const NOMI_TAG: Record<TagPrenotazione, string> = {
  'menu-fisso': 'Menu fisso',
  'giro-pizza': 'Giro pizza',
  'senza-glutine': 'Senza glutine',
  compleanno: 'Compleanno',
  'da-non-riprendere': 'Da non riprendere',
};

export const ICONA_TAG: Record<TagPrenotazione, NomeIcona> = {
  'menu-fisso': 'menufisso',
  'giro-pizza': 'giropizza',
  'senza-glutine': 'glutine',
  compleanno: 'compleanno',
  'da-non-riprendere': 'bloccato',
};
