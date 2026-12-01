import type { IDBPDatabase, IDBPTransaction } from 'idb';
import {
  IMPOSTAZIONI_INIZIALI,
  SALA_PRINCIPALE,
  TAVOLI_INIZIALI,
  UNIONI_INIZIALI,
} from './datiIniziali';
import type { NomeStore, SchemaDb } from './schema';

type Tx = IDBPTransaction<SchemaDb, NomeStore[], 'versionchange'>;

export interface Migrazione {
  versione: number;
  descrizione: string;
  applica: (db: IDBPDatabase<SchemaDb>, tx: Tx) => void;
}

/**
 * Elenco delle migrazioni, in ordine. Ognuna porta il database dalla versione precedente alla sua.
 * Non modificare mai una migrazione già pubblicata: aggiungerne una nuova.
 */
export const MIGRAZIONI: Migrazione[] = [
  {
    versione: 1,
    descrizione: 'Struttura iniziale e sala principale',
    applica(db, tx) {
      db.createObjectStore('sale', { keyPath: 'id' });
      db.createObjectStore('tavoli', { keyPath: 'id' }).createIndex('salaId', 'salaId');
      db.createObjectStore('unioni', { keyPath: 'id' });
      db.createObjectStore('prenotazioni', { keyPath: 'id' }).createIndex('data', 'data');
      db.createObjectStore('serate', { keyPath: 'data' });
      db.createObjectStore('meta', { keyPath: 'chiave' });

      // Dati di partenza: scritti una sola volta, alla creazione del database.
      void tx.objectStore('sale').put(SALA_PRINCIPALE);
      for (const t of TAVOLI_INIZIALI) void tx.objectStore('tavoli').put(t);
      for (const u of UNIONI_INIZIALI) void tx.objectStore('unioni').put(u);
      void tx.objectStore('meta').put({ chiave: 'impostazioni', valore: IMPOSTAZIONI_INIZIALI });
    },
  },
];

/** Applica, in ordine, le migrazioni successive a `daVersione` fino a `aVersione`. */
export function applicaMigrazioni(
  db: IDBPDatabase<SchemaDb>,
  tx: Tx,
  daVersione: number,
  aVersione: number,
): void {
  for (const m of MIGRAZIONI) {
    if (m.versione > daVersione && m.versione <= aVersione) m.applica(db, tx);
  }
  void tx.objectStore('meta').put({
    chiave: 'schema',
    versione: aVersione,
    aggiornatoIl: new Date().toISOString(),
  });
}
