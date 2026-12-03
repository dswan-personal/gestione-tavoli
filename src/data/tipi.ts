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
  /** Forma del pavimento: rettangolare (predefinita) o ovale, come la saletta. */
  forma?: FormaSala;
  /**
   * Tutti i tavoli della sala si possono unire tra loro, ogni sera in modo diverso (sala tavoloni):
   * i posti sono la somma meno i capotavola persi a ogni giunzione.
   */
  unioniLibere?: boolean;
}

/** 'arco': pareti dritte e il lato in alto a semicerchio (come la saletta). */
export type FormaSala = 'rettangolo' | 'ovale' | 'arco';
export const FORME_SALA: readonly FormaSala[] = ['rettangolo', 'ovale', 'arco'];

export type TipoElemento =
  | 'muro'
  | 'colonna'
  | 'divanetto'
  | 'bancone'
  | 'ingresso'
  | 'passaggio'
  | 'pianta'
  | 'etichetta';

export const TIPI_ELEMENTI: readonly TipoElemento[] = [
  'muro',
  'colonna',
  'divanetto',
  'bancone',
  'ingresso',
  'passaggio',
  'pianta',
  'etichetta',
];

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
/** Colore delle sedie: nere (con braccioli) ai tavoli centrali e in saletta, verdi ai tavoli a muro. */
export type ColoreSedia = 'nera' | 'verde';
export const COLORI_SEDIA: readonly ColoreSedia[] = ['nera', 'verde'];

export interface Seduta {
  tipo: TipoSeduta;
  lato: Lato;
  quantita: number;
  /** Solo per le sedie. */
  colore?: ColoreSedia;
  /** Sedia che non sta sempre al tavolo: si aggiunge quando serve (es. la terza sedia dell'8). */
  aggiuntiva?: boolean;
  /** Sedia senza braccioli (solo verdi). Le altre hanno i braccioli. */
  senzaBraccioli?: boolean;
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
  /**
   * Il suggerimento può unirlo da solo ai tavoli vicini (i tavoli centrali).
   * I tavoli a muro hanno `false`: si uniscono solo a mano.
   */
  unibile: boolean;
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
  /** Il suggerimento può usarne anche solo una parte. I doppi a muro (4, 5) non si dividono. */
  divisibile: boolean;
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
  /** Seggioloni richiesti (il "+1" di "3+1"). Ognuno occupa un posto al tavolo. */
  seggioloni?: number;
  telefono?: string;
  note?: string;
  tavoliIds: Id[];
  /** Sala scelta quando il tavolo non è ancora deciso (es. una sala senza piantina). Solo con `tavoliIds` vuoto. */
  salaId?: Id;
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
  /** La sala tavoloni (ex sala sotterranea) è aperta: i gruppi grandi vanno prima lì. Di solito è chiusa in settimana. */
  salaSottoAperta: boolean;
}

export interface Impostazioni {
  turniPredefiniti: ConfigTurni;
  /** Da quante persone un gruppo è "grande" (va nella sala tavoloni, se aperta). */
  sogliaGruppoGrande: number;
  /** Seggioloni disponibili nel locale. */
  seggioloni: number;
  tema: 'scuro' | 'chiaro' | 'sistema';
  ultimoBackup?: string;
}
