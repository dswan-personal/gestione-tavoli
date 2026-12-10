// Tavolo più piccolo o più grande quando cambia il numero di persone di una prenotazione che ha già il tavolo
// (2026-12-10, dal titolare). Funzioni pure.
//
// Regole confermate:
// - Si stacca sempre un tavolo in fondo alla fila, così gli altri restano uniti.
// - I tavoli doppi (4, 5, 6, 7) e le unioni fisse (10 + 9) non si dividono mai: si staccano o si aggiungono interi.
// - Si stacca solo se quello che resta basta con i posti ideali.
// - Si aggiungono solo tavoli liberi (anche per l'altro turno, se la prenotazione resta tutta la sera), centrali
//   ("unibili"), attaccati in fila; i tavoli a muro non si uniscono in automatico.
// - Sala tavoloni: si aggiunge un tavolo libero qualsiasi nello stesso verso (per lungo o a quadrato, mai a "T"),
//   prima il più vicino.

import type { Id, Sala, Tavolo, Unione } from '../data/tipi';
import { postiCombinazione, type Posti } from './assegnazioneTavoli';
import { filaVerticale, inFila, ingombro, modoUnione, vicini } from './piantina';

export interface Ridimensionamento {
  /** Tavoli della prenotazione dopo la modifica. */
  tavoliIds: Id[];
  /** Tavoli tolti (rimpicciolire) o aggiunti (ingrandire). */
  cambiati: Id[];
  posti: Posti;
}

interface Contesto {
  tavoli: Tavolo[];
  unioni: Unione[];
  sale: Sala[];
}

/** Pezzi che non si dividono: un doppio o un'unione fissa (tutti i tavoli presenti) oppure un tavolo singolo. */
function pezzi(ids: Id[], unioni: Unione[]): Id[][] {
  const restano = new Set(ids);
  const risultato: Id[][] = [];
  for (const u of unioni) {
    if (u.tavoliIds.length > 1 && u.tavoliIds.every((id) => restano.has(id))) {
      risultato.push(u.tavoliIds.filter((id) => ids.includes(id)));
      for (const id of u.tavoliIds) restano.delete(id);
    }
  }
  for (const id of ids) if (restano.has(id)) risultato.push([id]);
  return risultato;
}

/** Il pezzo intero che contiene il tavolo `id` (il doppio o l'unione fissa, se c'è). */
function pezzoDi(id: Id, unioni: Unione[]): Id[] {
  return unioni.find((u) => u.tavoliIds.length > 1 && u.tavoliIds.includes(id))?.tavoliIds ?? [id];
}

const centro = (t: Tavolo) => {
  const r = ingombro(t);
  return { x: r.x + r.larghezza / 2, y: r.y + r.altezza / 2 };
};

/** Il tavolo più in alto nell'ordine dei camerieri (es. il 10 nella colonna centrale): resta, se si può. */
const primoOrdine = (ids: Id[], tavoli: Tavolo[]) =>
  Math.min(...ids.map((id) => tavoli.find((t) => t.id === id)?.ordine ?? Infinity));

/**
 * Tavolo più piccolo: la fila più corta (pezzi consecutivi) che basta con i posti ideali. `null` se non si può
 * staccare niente (un tavolo solo, un doppio intero, o non basterebbero i posti).
 */
export function proponiRimpicciolimento(tavoliIds: Id[], postiNecessari: number, c: Contesto): Ridimensionamento | null {
  const lista = pezzi(tavoliIds, c.unioni);
  if (lista.length < 2) return null;
  const tavoliDi = (p: Id[]) => c.tavoli.filter((t) => p.includes(t.id));
  const tutti = tavoliDi(tavoliIds);
  if (tutti.length !== tavoliIds.length) return null;
  // In fila lungo il verso in cui sono uniti.
  const verticale = filaVerticale(tutti);
  const pos = (p: Id[]) => {
    const cs = tavoliDi(p).map(centro);
    return cs.reduce((s, q) => s + (verticale ? q.y : q.x), 0) / cs.length;
  };
  const ordinati = [...lista].sort((a, b) => pos(a) - pos(b));

  let migliore: (Ridimensionamento & { tavoli: number; spreco: number; primo: number }) | null = null;
  for (let i = 0; i < ordinati.length; i++) {
    for (let j = i; j < ordinati.length; j++) {
      if (i === 0 && j === ordinati.length - 1) continue;
      const tieni = ordinati.slice(i, j + 1).flat();
      const posti = postiCombinazione(tieni, c.tavoli, c.unioni, c.sale);
      if (posti.ideali < postiNecessari) continue;
      const candidato = {
        tavoliIds: tavoliIds.filter((id) => tieni.includes(id)),
        cambiati: tavoliIds.filter((id) => !tieni.includes(id)),
        posti,
        tavoli: tieni.length,
        spreco: posti.ideali - postiNecessari,
        primo: primoOrdine(tieni, c.tavoli),
      };
      if (
        !migliore ||
        candidato.tavoli < migliore.tavoli ||
        (candidato.tavoli === migliore.tavoli &&
          (candidato.spreco < migliore.spreco || (candidato.spreco === migliore.spreco && candidato.primo < migliore.primo)))
      ) {
        migliore = candidato;
      }
    }
  }
  if (!migliore) return null;
  const { tavoliIds: ids, cambiati, posti } = migliore;
  return { tavoliIds: ids, cambiati, posti };
}

/**
 * Tavolo più grande: aggiunge uno o due pezzi liberi attaccati in fila, il meno possibile. Prima chi basta con i
 * posti ideali, poi con i massimi. `null` se non c'è un tavolo libero adatto (si sceglie sulla piantina).
 * `occupati`: tavoli presi da altre prenotazioni nei turni della prenotazione.
 */
export function proponiIngrandimento(
  tavoliIds: Id[],
  postiNecessari: number,
  c: Contesto,
  occupati: ReadonlySet<Id>,
): Ridimensionamento | null {
  const attuali = c.tavoli.filter((t) => tavoliIds.includes(t.id));
  if (attuali.length === 0 || attuali.length !== tavoliIds.length) return null;
  const sala = c.sale.find((s) => s.id === attuali[0]!.salaId);
  // Sala tavoloni (unioni libere): ogni sera si avvicinano i tavoli che servono, anche se sono lontani.
  const libere = sala?.unioniLibere === true;
  if (!attuali.every((t) => (libere || t.unibile) && t.salaId === attuali[0]!.salaId)) return null;
  const disponibile = (id: Id) => {
    const t = c.tavoli.find((x) => x.id === id);
    return !!t && t.attivo && (libere || t.unibile) && t.salaId === attuali[0]!.salaId && !occupati.has(id) && !tavoliIds.includes(id);
  };
  const forma = (ts: Tavolo[]) => (sala?.unioniLibere ? modoUnione(ts) !== undefined : inFila(ts));

  /** Pezzi liberi attaccati alla fila `ids`. */
  const accanto = (ids: Id[]): Id[][] => {
    const dentro = c.tavoli.filter((t) => ids.includes(t.id));
    const visti = new Set<string>();
    const risultato: Id[][] = [];
    for (const t of c.tavoli) {
      if (!disponibile(t.id) || ids.includes(t.id)) continue;
      const pezzo = pezzoDi(t.id, c.unioni);
      const chiave = [...pezzo].sort().join('|');
      if (visti.has(chiave) || !pezzo.every((id) => disponibile(id) && !ids.includes(id))) continue;
      const nuovi = c.tavoli.filter((x) => pezzo.includes(x.id));
      if (!libere && !nuovi.some((n) => dentro.some((d) => vicini(n, d)))) continue;
      if (!forma([...dentro, ...nuovi])) continue;
      visti.add(chiave);
      risultato.push(pezzo);
    }
    return risultato;
  };

  /** Quanto sono lontani i tavoli aggiunti da quelli che ha già (conta solo nella sala tavoloni). */
  const distanzaDa = (ids: Id[]) =>
    c.tavoli
      .filter((t) => ids.includes(t.id))
      .reduce((somma, t) => {
        const a = centro(t);
        return somma + Math.min(...attuali.map((d) => Math.hypot(a.x - centro(d).x, a.y - centro(d).y)));
      }, 0);

  const candidati: Ridimensionamento[] = [];
  for (const primo of accanto(tavoliIds)) {
    const uno = [...tavoliIds, ...primo];
    candidati.push({ tavoliIds: uno, cambiati: primo, posti: postiCombinazione(uno, c.tavoli, c.unioni, c.sale) });
    for (const secondo of accanto(uno)) {
      const due = [...uno, ...secondo];
      candidati.push({ tavoliIds: due, cambiati: [...primo, ...secondo], posti: postiCombinazione(due, c.tavoli, c.unioni, c.sale) });
    }
  }
  const punteggio = (r: Ridimensionamento) => [
    r.posti.ideali >= postiNecessari ? 0 : r.posti.max >= postiNecessari ? 1 : 2,
    r.cambiati.length,
    Math.abs(r.posti.ideali - postiNecessari),
    distanzaDa(r.cambiati),
    primoOrdine(r.cambiati, c.tavoli),
  ];
  const adatti = candidati.filter((r) => r.posti.max >= postiNecessari);
  adatti.sort((a, b) => {
    const pa = punteggio(a);
    const pb = punteggio(b);
    for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return pa[i]! - pb[i]!;
    return 0;
  });
  return adatti[0] ?? null;
}

/**
 * I tavoli staccati o aggiunti come li dicono i camerieri, un doppio intero col suo numero:
 * "il tavolo 8", "il tavolo 7" (7 + 7b), "i tavoli 8 e 7".
 */
export function nomeTavoliCambiati(ids: Id[], tavoli: Tavolo[], unioni: Unione[]): string {
  const restano = new Set(ids);
  const nomi: string[] = [];
  for (const u of unioni) {
    if (u.tavoliIds.length > 1 && u.tavoliIds.every((id) => restano.has(id))) {
      nomi.push(u.nome);
      for (const id of u.tavoliIds) restano.delete(id);
    }
  }
  for (const t of tavoli) if (restano.has(t.id)) nomi.push(t.nome);
  return nomi.length === 1 ? `il tavolo ${nomi[0]}` : `i tavoli ${nomi.slice(0, -1).join(', ')} e ${nomi.at(-1)}`;
}
