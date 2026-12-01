// Modello dati dell'app. Tutte le date sono stringhe locali "AAAA-MM-GG",
// gli orari "HH:MM", i timestamp sono ISO 8601.

export type Id = string;

/** Unità di misura della piantina: 1 unità ≈ 1 cm. */
export type Unita = number;

export interface Sala {
  id: Id;
  nome: string;
  /** Ordine di visualizzazione delle schede delle sale. */
  ordine: number;
  larghezza: Unita;
  altezza: Unita;
  /** Elementi fissi disegnati sulla piantina (muri, colonne, divanetti, banco…). */
  elementi: ElementoPianta[];
}

export type TipoElemento =
  | 'muro'
  | 'colonna'
  | 'divanetto'
  | 'bancone'
  | 'ingresso'
  | 'passaggio'
  | 'etichetta';

export interface ElementoPianta {
  id: Id;
  tipo: TipoElemento;
  x: Unita;
  y: Unita;
  larghezza: Unita;
  altezza: Unita;
  etichetta?: string;
}

export type Lato = 'nord' | 'sud' | 'est' | 'ovest';
export type TipoSeduta = 'sedia' | 'divanetto';

export interface Seduta {
  tipo: TipoSeduta;
  lato: Lato;
  quantita: number;
}

/** Un tavolo fisico. I tavoli "doppi" (es. il 6) sono due tavoli fisici uniti da un'Unione. */
export interface Tavolo {
  id: Id;
  salaId: Id;
  nome: string;
  /** Ordine con cui lo contano i camerieri (fila per fila partendo dall'ingresso). */
  ordine: number;
  x: Unita;
  y: Unita;
  larghezza: Unita;
  altezza: Unita;
  rotazione: 0 | 90 | 180 | 270;
  postiMax: number;
  postiIdeali: number;
  sedute: Seduta[];
  attivo: boolean;
}

/**
 * Tavoli fisici usati insieme.
 * - 'standard': disposizione normale della sala (es. 6 = 6 + 6b). Per i camerieri è un tavolo solo.
 * - 'frequente': unione abituale da proporre per prima (es. 9 unito al 10).
 */
export type TipoUnione = 'standard' | 'frequente';

export interface Unione {
  id: Id;
  nome: string;
  tipo: TipoUnione;
  tavoliIds: Id[];
  postiMax: number;
  postiIdeali: number;
}

export type StatoPrenotazione = 'in_attesa' | 'arrivato' | 'non_presentato' | 'cancellata';

export const STATI_PRENOTAZIONE: readonly StatoPrenotazione[] = [
  'in_attesa',
  'arrivato',
  'non_presentato',
  'cancellata',
];

export interface Prenotazione {
  id: Id;
  data: string;
  ora: string;
  nome: string;
  persone: number;
  telefono?: string;
  note?: string;
  tavoliIds: Id[];
  /** 1 o 2. Nelle serate a turno unico è sempre 1. */
  turno: 1 | 2;
  stato: StatoPrenotazione;
  arrivatoAlle?: string;
  creataIl: string;
  modificataIl: string;
}

export interface ConfigTurni {
  doppioTurno: boolean;
  /** Orario di inizio del 1° e del 2° turno, "HH:MM". */
  inizioTurno1: string;
  inizioTurno2: string;
}

/** Impostazioni di una singola serata (solo se diverse da quelle predefinite). */
export interface Serata extends ConfigTurni {
  data: string;
}

export interface Impostazioni {
  turniPredefiniti: ConfigTurni;
  tema: 'scuro' | 'chiaro' | 'sistema';
  ultimoBackup?: string;
}
