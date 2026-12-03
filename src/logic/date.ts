import type { ConfigTurni } from '../data/tipi';

const RE_DATA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const RE_ORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Data valida nel formato "AAAA-MM-GG" (controlla anche i giorni del mese). */
export function isData(valore: unknown): valore is string {
  if (typeof valore !== 'string' || !RE_DATA.test(valore)) return false;
  const [a, m, g] = valore.split('-').map(Number) as [number, number, number];
  const d = new Date(Date.UTC(a, m - 1, g));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === g;
}

/** Orario valido nel formato "HH:MM". */
export function isOra(valore: unknown): valore is string {
  return typeof valore === 'string' && RE_ORA.test(valore);
}

/** Data locale del dispositivo in formato "AAAA-MM-GG". */
export function dataLocale(d: Date = new Date()): string {
  const a = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const g = String(d.getDate()).padStart(2, '0');
  return `${a}-${m}-${g}`;
}

/** Minuti dalla mezzanotte. Gli orari dopo mezzanotte (00:00–05:59) contano come fine serata. */
export function minutiSerata(ora: string): number {
  const [h, m] = ora.split(':').map(Number) as [number, number];
  const minuti = h * 60 + m;
  return h < 6 ? minuti + 24 * 60 : minuti;
}

/** Turno a cui appartiene un orario: 2 se il doppio turno è attivo e l'orario è dal 2° turno in poi. */
export function turnoPerOra(ora: string, config: ConfigTurni): 1 | 2 {
  if (!config.doppioTurno) return 1;
  return minutiSerata(ora) >= minutiSerata(config.inizioTurno2) ? 2 : 1;
}

/** Data "AAAA-MM-GG" spostata di `giorni` (anche negativi), nel calendario locale. */
export function spostaGiorno(data: string, giorni: number): string {
  const [a, m, g] = data.split('-').map(Number) as [number, number, number];
  return dataLocale(new Date(a, m - 1, g + giorni));
}

/** Data indicata nell'indirizzo, es. "#/serata/2026-12-31"; `null` se manca o non è valida. */
export function dataDaIndirizzo(hash: string): string | null {
  const parte = hash.replace(/^#\//, '').split('/')[1];
  return isData(parte) ? parte : null;
}
