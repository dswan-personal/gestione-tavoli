// Copie di sicurezza automatiche fatte prima di ogni cambio di schema, per poter tornare a una versione
// precedente dell'app se l'aggiornamento non va bene.
//
// Prima che una versione nuova converta il database, i dati così come sono (nel formato dello schema vecchio)
// vengono copiati in un database a parte. Una versione dell'app che trova dati più nuovi di lei non riesce ad
// aprirli: invece di bloccarsi propone di ripristinare la copia più recente che sa leggere.

import { deleteDB, openDB, type IDBPDatabase } from 'idb';
import { applicaMigrazioni } from './migrazioni';
import { NOME_DATABASE, VERSIONE_SCHEMA, type SchemaDb } from './schema';

/** Copie tenute al massimo: le più vecchie si eliminano. */
export const MASSIMO_COPIE = 3;

const STORE_COPIE = 'copie';

export interface CopiaSicurezza {
  /** Versione dello schema dei dati copiati (è anche la chiave). */
  versioneSchema: number;
  creataIl: string;
  /** Record di ogni archivio, così come erano. */
  archivi: Record<string, unknown[]>;
}

/** I dati salvati vengono da una versione dell'app più nuova di questa. */
export class ErroreDatiPiuNuovi extends Error {
  constructor(public readonly versioneDati: number) {
    super(`I dati sono della versione ${versioneDati} dello schema, questa app arriva alla ${VERSIONE_SCHEMA}.`);
    this.name = 'ErroreDatiPiuNuovi';
  }
}

const nomeCopie = (nome: string) => `${nome}-copie`;

function apriCopie(nome: string) {
  return openDB(nomeCopie(nome), 1, {
    upgrade(db) {
      db.createObjectStore(STORE_COPIE, { keyPath: 'versioneSchema' });
    },
  });
}

/** Versione del database salvato senza aprirlo per aggiornarlo; 0 se non esiste ancora (e non lo crea). */
export function versioneSalvata(nome: string = NOME_DATABASE): Promise<number> {
  return new Promise((risolvi, rifiuta) => {
    const richiesta = indexedDB.open(nome);
    let nuovo = false;
    richiesta.onupgradeneeded = () => {
      // Il database non c'era: si annulla, così non nasce vuoto alla versione 1.
      nuovo = true;
      richiesta.transaction?.abort();
    };
    richiesta.onsuccess = () => {
      const versione = richiesta.result.version;
      richiesta.result.close();
      risolvi(versione);
    };
    richiesta.onerror = (e) => {
      if (nuovo) {
        e.preventDefault();
        risolvi(0);
      } else rifiuta(richiesta.error ?? new Error('Database non leggibile.'));
    };
  });
}

/** Copia tutti i dati del database (alla versione che ha) prima che vengano convertiti. */
export async function salvaCopia(nome: string, versione: number, adesso: Date = new Date()): Promise<void> {
  const db = await openDB(nome, versione);
  const archivi: Record<string, unknown[]> = {};
  try {
    const nomi = [...db.objectStoreNames];
    const tx = db.transaction(nomi, 'readonly');
    for (const n of nomi) archivi[n] = await tx.objectStore(n).getAll();
    await tx.done;
  } finally {
    db.close();
  }
  const copie = await apriCopie(nome);
  try {
    const copia: CopiaSicurezza = { versioneSchema: versione, creataIl: adesso.toISOString(), archivi };
    const tx = copie.transaction(STORE_COPIE, 'readwrite');
    await tx.store.put(copia);
    const chiavi = (await tx.store.getAllKeys()) as number[];
    const daEliminare = chiavi.sort((a, b) => b - a).slice(MASSIMO_COPIE);
    for (const k of daEliminare) await tx.store.delete(k);
    await tx.done;
  } finally {
    copie.close();
  }
}

/** Le copie salvate, dalla più recente. */
export async function elencoCopie(nome: string = NOME_DATABASE): Promise<CopiaSicurezza[]> {
  const copie = await apriCopie(nome);
  try {
    const tutte = (await copie.getAll(STORE_COPIE)) as CopiaSicurezza[];
    return tutte.sort((a, b) => b.versioneSchema - a.versioneSchema);
  } finally {
    copie.close();
  }
}

/** La copia più recente che questa versione dell'app sa leggere, se c'è. */
export async function copiaDaRipristinare(nome: string = NOME_DATABASE): Promise<CopiaSicurezza | undefined> {
  return (await elencoCopie(nome)).find((c) => c.versioneSchema <= VERSIONE_SCHEMA);
}

/**
 * Sostituisce il database con la copia: lo ricrea alla versione della copia e ci rimette i record com'erano.
 * Alla prossima apertura l'app, se serve, lo porta allo schema attuale con le migrazioni di sempre.
 * Quello che era stato inserito dopo la copia si perde.
 */
export async function ripristinaCopia(copia: CopiaSicurezza, nome: string = NOME_DATABASE): Promise<void> {
  if (copia.versioneSchema < 1 || copia.versioneSchema > VERSIONE_SCHEMA) throw new Error('Copia non utilizzabile da questa versione.');
  await deleteDB(nome);
  const db: IDBPDatabase<SchemaDb> = await openDB<SchemaDb>(nome, copia.versioneSchema, {
    upgrade(d, vecchia, _nuova, tx) {
      applicaMigrazioni(d, tx, vecchia, copia.versioneSchema);
    },
  });
  try {
    const nomi = [...db.objectStoreNames];
    const tx = db.transaction(nomi, 'readwrite');
    for (const n of nomi) {
      const store = tx.objectStore(n);
      await store.clear();
      for (const r of copia.archivi[n] ?? []) await store.put(r as never);
    }
    await tx.done;
  } finally {
    db.close();
  }
}

/** Elimina tutti i dati di questo dispositivo (le copie di sicurezza restano). */
export async function eliminaDati(nome: string = NOME_DATABASE): Promise<void> {
  await deleteDB(nome);
}
