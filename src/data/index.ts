import { creaDati, type Dati } from './repository';

let istanza: Promise<Dati> | undefined;

/** Accesso condiviso ai dati dell'app (il database viene aperto una sola volta). */
export function getDati(): Promise<Dati> {
  istanza ??= creaDati();
  return istanza;
}

export type { Dati } from './repository';
export { ErroreDatiPiuNuovi, copiaDaRipristinare, ripristinaCopia, eliminaDati, type CopiaSicurezza } from './copieSicurezza';
export * from './tipi';
