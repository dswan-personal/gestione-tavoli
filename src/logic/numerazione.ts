// Numeri delle file "mobili" (la colonna centrale della sala principale): i camerieri contano dall'ingresso e
// ogni tavolo che vedono in sala (un tavolo solo, un doppio, più tavoli attaccati o uniti per una prenotazione)
// prende il numero successivo. Con 10, 9 e 8 uniti, quel tavolo è il "10", il 7 diventa il "9", il 6 l'"8".
// Funzioni pure.

import type { Id, Prenotazione, Tavolo } from '../data/tipi';
import { occupaTavoli } from './assegnazioneTavoli';
import { ingombro, siToccano } from './piantina';

/** Una fila numerata dall'ingresso: i tavoli fisici in ordine e il numero del primo. */
export interface FilaNumerata {
  /** Tavoli fisici dall'ingresso verso il fondo. */
  ids: readonly Id[];
  primo: number;
  /** +1 se i numeri crescono allontanandosi dall'ingresso, -1 se calano (10 → 6). */
  passo: 1 | -1;
}

/**
 * Numero di ogni tavolo delle file, per una serata e un turno. Due tavoli vicini della fila formano un tavolo
 * solo se si toccano (doppi, tavoli accostati) o se sono della stessa prenotazione del turno.
 * I tavoli disattivati non contano. I tavoli che non sono in una fila non compaiono.
 */
export function numeriDelleFile(
  tavoli: Tavolo[],
  prenotazioniTurno: Prenotazione[],
  file: readonly FilaNumerata[],
): Map<Id, string> {
  const out = new Map<Id, string>();
  const attive = prenotazioniTurno.filter(occupaTavoli);
  for (const fila of file) {
    const membri = fila.ids
      .map((id) => tavoli.find((t) => t.id === id && t.attivo))
      .filter((t): t is Tavolo => t !== undefined);
    let numero = fila.primo;
    for (let i = 0; i < membri.length; i++) {
      const t = membri[i]!;
      const prima = membri[i - 1];
      const stessoTavolo =
        prima !== undefined &&
        (siToccano(ingombro(prima), ingombro(t)) ||
          attive.some((p) => p.tavoliIds.includes(prima.id) && p.tavoliIds.includes(t.id)));
      if (i > 0 && !stessoTavolo) numero += fila.passo;
      out.set(t.id, String(numero));
    }
  }
  return out;
}

/** Nome da mostrare per un gruppo di tavoli: il numero della fila se ce l'hanno tutti, altrimenti `altrimenti`. */
export function nomeConNumeri(tavoliIds: readonly Id[], numeri: ReadonlyMap<Id, string>, altrimenti: string): string {
  const nomi = new Set(tavoliIds.map((id) => numeri.get(id)));
  if (nomi.size === 1 && !nomi.has(undefined)) return [...nomi][0]!;
  return altrimenti;
}
