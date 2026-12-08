// "Assegna sala principale e saletta": in automatico per le prenotazioni del giorno senza tavolo, solo nelle
// sale di sopra. I gruppi grandi con la sala giù aperta restano da sistemare a mano (2026-12-08). Usata dalla
// piantina di assegnazione, dalla lista delle prenotazioni e dalla Serata.

import { getDati, type Id, type Prenotazione } from '../data';
import {
  assegnaTutte,
  daAssegnare,
  daSistemareGiu,
  postiRichiesti,
  saleDaConsiderare,
  suggerisciTavoli,
  turniDi,
  type Proposta,
} from '../logic/assegnazioneTavoli';
import { tavoliUltimaVolta } from '../logic/clienti';
import type { DatiGiorno } from './giorno';

export interface EsitoAssegnazione {
  /** Prenotazioni con il tavolo nuovo, da salvare. */
  aggiornate: Prenotazione[];
  /** Testo per chi usa l'app, es. "Assegnate 20 prenotazioni; nessun tavolo adatto per: Rossi." */
  messaggio: string;
  /** Qualcuno è rimasto senza tavolo. */
  incompleto: boolean;
}

/** Il gruppo, ancora senza tavolo, va sistemato giù a mano (sala tavoloni aperta, gruppo grande). */
export function vaGiu(p: Pick<Prenotazione, 'persone' | 'seggioloni'>, dati: DatiGiorno): boolean {
  return daSistemareGiu(postiRichiesti(p), dati.sale, {
    salaSottoAperta: dati.serata.salaSottoAperta,
    sogliaGruppoGrande: dati.impostazioni.sogliaGruppoGrande,
  });
}

/** Prenotazioni senza tavolo, divise tra quelle per "Assegna sala principale e saletta" e quelle per giù. */
export function senzaTavoloDivise(dati: DatiGiorno): { sopra: Prenotazione[]; giu: Prenotazione[] } {
  const tutte = dati.prenotazioni.filter(daAssegnare);
  return { sopra: tutte.filter((p) => !vaGiu(p, dati)), giu: tutte.filter((p) => vaGiu(p, dati)) };
}

/** Calcola i tavoli (preferendo quello dell'ultima volta dei clienti abituali), senza salvare. */
export async function calcolaAssegnazione(dati: DatiGiorno): Promise<EsitoAssegnazione> {
  const storico = await (await getDati()).getTuttePrenotazioni().catch(() => [] as Prenotazione[]);
  const ultimaVolta = new Map<Id, Id[]>();
  for (const p of dati.prenotazioni) {
    const prima = tavoliUltimaVolta(p, storico);
    if (prima.length > 0) ultimaVolta.set(p.id, prima);
  }
  const esito = assegnaTutte({
    prenotazioni: dati.prenotazioni,
    sale: dati.sale,
    tavoli: dati.tavoli,
    unioni: dati.unioni,
    salaSottoAperta: dati.serata.salaSottoAperta,
    sogliaGruppoGrande: dati.impostazioni.sogliaGruppoGrande,
    ultimaVolta,
  });
  const perId = new Map(dati.prenotazioni.map((p) => [p.id, p]));
  const aggiornate = esito.assegnate.map((a) => ({ ...perId.get(a.id)!, tavoliIds: a.tavoliIds, salaId: a.salaId }));
  const parti: string[] = [];
  const n = esito.assegnate.length;
  if (n > 0) parti.push(n === 1 ? 'Assegnata 1 prenotazione' : `Assegnate ${n} prenotazioni`);
  const abituali = esito.assegnate.filter((a) => a.comeUltimaVolta).length;
  if (abituali > 0) parti.push(`${abituali} al tavolo dell'ultima volta`);
  const senza = esito.senzaTavolo.map((id) => perId.get(id)?.nome).filter(Boolean);
  if (senza.length > 0) parti.push(`sopra nessun tavolo adatto per: ${senza.join(', ')}`);
  const giu = esito.perGiu.map((id) => perId.get(id)).filter((p) => p !== undefined);
  if (giu.length > 0) parti.push(`da sistemare giù a mano: ${giu.map((p) => `${p.nome} (${p.persone})`).join(', ')}`);
  return { aggiornate, messaggio: parti.length > 0 ? `${parti.join('; ')}.` : 'Nessuna prenotazione da assegnare.', incompleto: senza.length > 0 };
}

/** Calcola e salva. Restituisce l'esito per il messaggio. */
export async function assegnaESalva(dati: DatiGiorno): Promise<EsitoAssegnazione> {
  const esito = await calcolaAssegnazione(dati);
  const d = await getDati();
  for (const p of esito.aggiornate) await d.salvaPrenotazione(p);
  return esito;
}

/**
 * Tavoli liberi adatti a una prenotazione, dal migliore: per sceglierli a mano (modulo e piantina).
 * Stesse regole di "Assegna tavoli"; i tavoli della prenotazione `escludiId` contano come liberi.
 */
export function tavoliAdatti(
  dati: DatiGiorno,
  r: { persone: number; seggioloni?: number; turno: 1 | 2; tuttaSera?: boolean; escludiId?: Id },
  massimo = 6,
): Proposta[] {
  const posti = postiRichiesti({ persone: r.persone, seggioloni: r.seggioloni ?? 0 });
  const sale = saleDaConsiderare(dati.sale, {
    persone: posti,
    sogliaGruppoGrande: dati.impostazioni.sogliaGruppoGrande,
    salaSottoAperta: dati.serata.salaSottoAperta,
  });
  return suggerisciTavoli({
    persone: posti,
    seggioloni: r.seggioloni ?? 0,
    turno: turniDi({ turno: r.turno, ...(r.tuttaSera ? { tuttaSera: true } : {}) }),
    sale,
    tavoli: dati.tavoli,
    unioni: dati.unioni,
    prenotazioni: dati.prenotazioni,
    escludiPrenotazioneId: r.escludiId,
    massimoProposte: massimo,
  });
}
