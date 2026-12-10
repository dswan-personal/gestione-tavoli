import type { DBSchema } from 'idb';
import type { Eliminazione, Impostazioni, Prenotazione, Sala, Serata, Tavolo, Unione } from './tipi';

/**
 * Versione attuale dello schema dati.
 * Va aumentata di 1 a ogni cambiamento, aggiungendo la migrazione corrispondente in migrazioni.ts.
 * È salvata nel database (versione IndexedDB + record "schema") e verrà scritta in ogni backup.
 */
export const VERSIONE_SCHEMA = 28;

export const NOME_DATABASE = 'gestionale-tavoli';

export type RecordMeta =
  | { chiave: 'schema'; versione: number; aggiornatoIl: string }
  | { chiave: 'impostazioni'; valore: Impostazioni };

export interface SchemaDb extends DBSchema {
  sale: { key: string; value: Sala };
  tavoli: { key: string; value: Tavolo; indexes: { salaId: string } };
  unioni: { key: string; value: Unione };
  prenotazioni: { key: string; value: Prenotazione; indexes: { data: string } };
  serate: { key: string; value: Serata };
  meta: { key: string; value: RecordMeta };
  eliminazioni: { key: string; value: Eliminazione };
}

export type NomeStore = 'sale' | 'tavoli' | 'unioni' | 'prenotazioni' | 'serate' | 'meta' | 'eliminazioni';
