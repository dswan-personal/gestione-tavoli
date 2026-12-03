import { ErroreValidazione } from '../data/repository';

/** Messaggio da mostrare all'utente per un errore di salvataggio o lettura. */
export function messaggioErrore(e: unknown, predefinito = 'Operazione non riuscita. Riprova.'): string {
  if (e instanceof ErroreValidazione) return e.errori.join(' ');
  return predefinito;
}
