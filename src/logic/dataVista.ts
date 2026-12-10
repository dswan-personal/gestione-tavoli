// L'ultima data guardata in Serata o Prenotazioni, per non tornare a oggi passando da una pagina all'altra
// (revisione 2026-12-10). Resta solo in memoria: a ogni apertura dell'app si riparte da oggi.

/** Dopo quanto tempo la data ricordata non vale più (un servizio intero). */
const VALIDITA_MS = 3 * 60 * 60 * 1000;

let ultima: { data: string; quando: number } | null = null;

export function ricordaData(data: string, adesso = Date.now()): void {
  ultima = { data, quando: adesso };
}

/** La data ricordata, se è di poco fa; altrimenti `null`. */
export function dataRicordata(adesso = Date.now()): string | null {
  return ultima && adesso - ultima.quando < VALIDITA_MS ? ultima.data : null;
}
