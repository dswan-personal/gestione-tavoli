// Piantina di una serata: quella di sempre, salvo le sale disposte in modo diverso solo per quella sera.
// Funzioni pure.

import type { DisposizioneSerata, Id, Serata, Tavolo, Unione } from '../data/tipi';

/** Tavoli e unioni che valgono in una serata. */
export function piantinaSerata(
  tavoli: Tavolo[],
  unioni: Unione[],
  serata: Pick<Serata, 'disposizioni'>,
): { tavoli: Tavolo[]; unioni: Unione[] } {
  const disposizioni = serata.disposizioni ?? {};
  const saleDisposte = new Set(Object.keys(disposizioni));
  if (saleDisposte.size === 0) return { tavoli, unioni };
  const tavoliSempre = tavoli.filter((t) => !saleDisposte.has(t.salaId));
  const idsSempre = new Set(tavoliSempre.map((t) => t.id));
  const della = Object.values(disposizioni);
  return {
    tavoli: [...tavoliSempre, ...della.flatMap((d) => d.tavoli)].sort((a, b) => a.ordine - b.ordine),
    unioni: [...unioni.filter((u) => u.tavoliIds.every((id) => idsSempre.has(id))), ...della.flatMap((d) => d.unioni)],
  };
}

/** Copia della disposizione attuale di una sala, da cui partire per modificarla solo per la serata. */
export function copiaPerSerata(salaId: Id, tavoli: Tavolo[], unioni: Unione[]): DisposizioneSerata {
  const tavoliSala = tavoli.filter((t) => t.salaId === salaId);
  const ids = new Set(tavoliSala.map((t) => t.id));
  return {
    tavoli: tavoliSala.map((t) => ({ ...t, sedute: t.sedute.map((s) => ({ ...s })) })),
    unioni: unioni.filter((u) => u.tavoliIds.every((id) => ids.has(id))).map((u) => ({ ...u, tavoliIds: [...u.tavoliIds] })),
  };
}

/** La sala ha una disposizione solo per questa serata. */
export function salaDispostaPerSerata(serata: Pick<Serata, 'disposizioni'>, salaId: Id): boolean {
  return Boolean(serata.disposizioni?.[salaId]);
}
