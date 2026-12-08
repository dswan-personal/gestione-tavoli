// Numeri delle file "mobili" (la colonna centrale della sala principale): i camerieri contano dall'ingresso e
// ogni tavolo che vedono in sala (un tavolo solo, un doppio, più tavoli attaccati o uniti per una prenotazione)
// prende il numero successivo. Con 10, 9 e 8 uniti, quel tavolo è il "10", il 7 diventa il "9", il 6 l'"8".
// Lo stesso nella sala tavoloni (2026-12-06): con 42 e 43 uniti quel tavolo è il "42", il 44 diventa il "43"…
// Funzioni pure.

import type { Id, Prenotazione, Tavolo } from '../data/tipi';
import { occupaTavoli } from './assegnazioneTavoli';
import { ingombro, siToccano } from './piantina';

/** Una fila numerata dall'ingresso: i tavoli fisici che ne fanno parte e il verso dei numeri. */
export interface FilaNumerata {
  /** Tavoli fisici della fila (a parità di numero contano in quest'ordine, es. 7 prima di 7b). */
  ids: readonly Id[];
  /** +1 se i numeri crescono allontanandosi dall'ingresso, -1 se calano (10 → 6). */
  passo: 1 | -1;
}

/** Numero all'inizio del nome ("43" → 43, "7b" → 7); undefined se il nome non comincia con un numero. */
function numeroDelNome(nome: string): number | undefined {
  const m = /^\s*(\d+)/.exec(nome);
  return m ? Number(m[1]) : undefined;
}

/**
 * Numero di ogni tavolo delle file, per una serata e un turno. Il punto di partenza è il nome di ogni tavolo
 * (rinominabile, anche solo per una serata: i camerieri contano per posto, 2026-12-08), in ordine dall'ingresso.
 * Più tavoli della fila formano un tavolo solo se si toccano (doppi, tavoli accostati) o se sono della stessa
 * prenotazione del turno, anche se nella fila non sono vicini (es. 43 + 45 nella sala tavoloni): il gruppo prende
 * il numero del suo primo tavolo e quelli dopo scalano di un numero per ogni numero "assorbito" prima di loro.
 * Anche i tavoli disattivati fanno scalare quelli dopo. I tavoli che non sono in una fila, o con un nome che non
 * comincia con un numero, non compaiono (si mostra il loro nome).
 */
export function numeriDelleFile(
  tavoli: Tavolo[],
  prenotazioniTurno: Prenotazione[],
  file: readonly FilaNumerata[],
): Map<Id, string> {
  const out = new Map<Id, string>();
  const attive = prenotazioniTurno.filter(occupaTavoli);
  for (const fila of file) {
    const tutti = fila.ids
      .map((id, i) => {
        const t = tavoli.find((x) => x.id === id);
        const num = t && numeroDelNome(t.nome);
        return t && num !== undefined ? { t, num, i } : undefined;
      })
      .filter((m) => m !== undefined)
      .sort((a, b) => (a.num - b.num) * fila.passo || a.i - b.i);
    const membri = tutti.filter((m) => m.t.attivo);
    // Gruppi: ogni tavolo punta al primo tavolo (nell'ordine della fila) del suo gruppo.
    const capo = membri.map((_, i) => i);
    const radice = (i: number): number => (capo[i] === i ? i : (capo[i] = radice(capo[i]!)));
    for (let i = 0; i < membri.length; i++) {
      for (let k = 0; k < i; k++) {
        const a = membri[k]!.t;
        const b = membri[i]!.t;
        const insieme =
          siToccano(ingombro(a), ingombro(b)) || attive.some((p) => p.tavoliIds.includes(a.id) && p.tavoliIds.includes(b.id));
        if (insieme) {
          const [ra, rb] = [radice(k), radice(i)];
          capo[Math.max(ra, rb)] = Math.min(ra, rb);
        }
      }
    }
    const numeriAttivi = new Set(membri.map((m) => m.num));
    const visti = new Set<number>();
    const numeroGruppo = new Map<number, number>();
    let persi = 0;
    for (const m of tutti) {
      const nuovo = !visti.has(m.num);
      visti.add(m.num);
      if (!m.t.attivo) {
        if (nuovo && !numeriAttivi.has(m.num)) persi++;
        continue;
      }
      const r = radice(membri.indexOf(m));
      if (!numeroGruppo.has(r)) numeroGruppo.set(r, m.num - persi * fila.passo);
      else if (nuovo) persi++;
      out.set(m.t.id, String(numeroGruppo.get(r)));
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
