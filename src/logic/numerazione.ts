// Numeri delle file "mobili" (la colonna centrale della sala principale): i camerieri contano dall'ingresso e
// ogni tavolo che vedono in sala (un tavolo solo, un doppio, più tavoli attaccati o uniti per una prenotazione)
// prende il numero successivo. Con 10, 9 e 8 uniti, quel tavolo è il "10", il 7 diventa il "9", il 6 l'"8".
// Lo stesso nella sala tavoloni (2026-12-06): con 42 e 43 uniti quel tavolo è il "42", il 44 diventa il "43"…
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
 * Numero di ogni tavolo delle file, per una serata e un turno. Più tavoli della fila formano un tavolo solo se si
 * toccano (doppi, tavoli accostati) o se sono della stessa prenotazione del turno, anche se nella fila non sono
 * vicini (es. 43 + 45 nella sala tavoloni). Ogni tavolo che si vede prende il numero successivo, nell'ordine del
 * suo primo tavolo; quelli dopo scalano. I tavoli disattivati non contano. I tavoli che non sono in una fila non
 * compaiono.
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
    // Gruppi: ogni tavolo punta al primo tavolo (nella fila) del suo gruppo.
    const capo = membri.map((_, i) => i);
    const radice = (i: number): number => (capo[i] === i ? i : (capo[i] = radice(capo[i]!)));
    for (let i = 0; i < membri.length; i++) {
      for (let k = 0; k < i; k++) {
        const a = membri[k]!;
        const b = membri[i]!;
        const insieme =
          siToccano(ingombro(a), ingombro(b)) || attive.some((p) => p.tavoliIds.includes(a.id) && p.tavoliIds.includes(b.id));
        if (insieme) {
          const [ra, rb] = [radice(k), radice(i)];
          capo[Math.max(ra, rb)] = Math.min(ra, rb);
        }
      }
    }
    const numeroDi = new Map<number, number>();
    let prossimo = fila.primo;
    membri.forEach((t, i) => {
      const r = radice(i);
      if (!numeroDi.has(r)) {
        numeroDi.set(r, prossimo);
        prossimo += fila.passo;
      }
      out.set(t.id, String(numeroDi.get(r)));
    });
  }
  return out;
}

/** Nome da mostrare per un gruppo di tavoli: il numero della fila se ce l'hanno tutti, altrimenti `altrimenti`. */
export function nomeConNumeri(tavoliIds: readonly Id[], numeri: ReadonlyMap<Id, string>, altrimenti: string): string {
  const nomi = new Set(tavoliIds.map((id) => numeri.get(id)));
  if (nomi.size === 1 && !nomi.has(undefined)) return [...nomi][0]!;
  return altrimenti;
}
