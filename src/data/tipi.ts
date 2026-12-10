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
   * Nome scritto a mano dall'utente (2026-12-08): nelle file numerate (colonna centrale, sala tavoloni) resta
   * questo anche quando si uniscono altri tavoli, invece di scalare. Assente = numero automatico.
   */
  nomeAMano?: true;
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

/** 'andato_via': i clienti sono venuti e se ne sono andati, il tavolo è di nuovo libero (versione 15). */
export type StatoPrenotazione = 'in_attesa' | 'arrivato' | 'andato_via' | 'non_presentato' | 'cancellata';

export const STATI_PRENOTAZIONE: readonly StatoPrenotazione[] = [
  'in_attesa',
  'arrivato',
  'andato_via',
  'non_presentato',
  'cancellata',
];

/** I clienti sono venuti (anche se ora se ne sono andati). */
export const VENUTI: readonly StatoPrenotazione[] = ['arrivato', 'andato_via'];

export type TagPrenotazione = 'menu-fisso' | 'giro-pizza' | 'senza-glutine' | 'compleanno' | 'da-non-riprendere';
export const TAG_PRENOTAZIONE: readonly TagPrenotazione[] = [
  'menu-fisso',
  'giro-pizza',
  'senza-glutine',
  'compleanno',
  'da-non-riprendere',
];

/**
 * Cosa c'è a un posto scelto a mano: una sedia di un tipo o un seggiolone. Con "-libera" (versione 24) la sedia
 * resta al tavolo ma non è usata: si disegna tratteggiata e si conta tra quelle libere.
 */
export type PostoScelto =
  | 'nera'
  | 'verde'
  | 'verde-senza'
  | 'seggiolone'
  | 'nera-libera'
  | 'verde-libera'
  | 'verde-senza-libera';
export const POSTI_SCELTI: readonly PostoScelto[] = [
  'nera',
  'verde',
  'verde-senza',
  'seggiolone',
  'nera-libera',
  'verde-libera',
  'verde-senza-libera',
];

/**
 * Sedie scelte a mano per il tavolo di una prenotazione (versione 23): per ogni lato del blocco di tavoli, come si
 * vede sulla piantina, i posti in ordine (da sinistra a destra, dall'alto in basso). Valgono solo finché tavoli,
 * persone e seggioloni restano quelli di quando si sono scelte: se cambiano, si torna alle sedie automatiche.
 */
export interface SedieScelte {
  tavoliIds: Id[];
  persone: number;
  seggioloni: number;
  lati: Partial<Record<Lato, PostoScelto[]>>;
}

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
  /** Tag della prenotazione (versione 20): menu fisso, giro pizza, senza glutine, compleanno, da non riprendere. */
  tag?: TagPrenotazione[];
  /**
   * Solo con il tag "da non riprendere": il motivo, breve e sui fatti. Il numero di telefono della prenotazione
   * resta segnato: in una nuova prenotazione con lo stesso numero compare l'avviso.
   */
  motivoBlocco?: string;
  tavoliIds: Id[];
  /** Sedie scelte a mano dalla piantina (versione 23); senza, le decide l'app. */
  sedie?: SedieScelte;
  /** Sala scelta quando il tavolo non è ancora deciso (es. una sala senza piantina). Solo con `tavoliIds` vuoto. */
  salaId?: Id;
  /** 1 o 2. Nelle serate a turno unico è sempre 1. */
  turno: 1 | 2;
  /**
   * Solo per il 1° turno: la prenotazione tiene i suoi tavoli per tutta la sera, quindi al 2° turno restano
   * occupati (e uniti come al 1°). Di solito per i gruppi grandi. Assente = solo il suo turno.
   */
  tuttaSera?: true;
  stato: StatoPrenotazione;
  arrivatoAlle?: string;
  /** Quando i clienti se ne sono andati e il tavolo si è liberato. Solo con lo stato 'andato_via'. */
  andatoViaAlle?: string;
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
/**
 * Disposizione di una sala per una sola serata (versione 16): tavoli e unioni di quella sera. I tavoli che
 * c'erano già tengono lo stesso id, così le prenotazioni restano al loro posto; quelli aggiunti per la serata
 * hanno un id nuovo.
 */
export interface DisposizioneSerata {
  tavoli: Tavolo[];
  unioni: Unione[];
}

export interface Serata extends ConfigTurni {
  data: string;
  /** La sala tavoloni (ex sala sotterranea) è aperta: i gruppi grandi vanno prima lì. Di solito è chiusa in settimana. */
  salaSottoAperta: boolean;
  /** Sale disposte in modo diverso solo per questa serata, per id della sala. */
  disposizioni?: Record<Id, DisposizioneSerata>;
  /**
   * Ultima modifica (versione 28): passando i dati tra due dispositivi vince la serata modificata per ultima.
   * Assente nelle serate salvate prima.
   */
  modificataIl?: string;
}

/**
 * Ricordo di una prenotazione eliminata o di una serata rimessa ai turni predefiniti (versione 28): passando i dati
 * a un altro dispositivo, lì sparisce anche lei. `chiave` = "prenotazione:<id>" o "serata:<data>".
 */
export interface Eliminazione {
  chiave: string;
  tipo: 'prenotazione' | 'serata';
  /** Id della prenotazione, o data della serata. */
  id: Id;
  /** Data della serata a cui apparteneva (AAAA-MM-GG). */
  data: string;
  eliminataIl: string;
}

export const chiaveEliminazione = (tipo: Eliminazione['tipo'], id: Id) => `${tipo}:${id}`;

export interface Impostazioni {
  turniPredefiniti: ConfigTurni;
  /** Da quante persone un gruppo è "grande" (va nella sala tavoloni, se aperta). */
  sogliaGruppoGrande: number;
  /** Seggioloni disponibili nel locale. */
  seggioloni: number;
  tema: 'scuro' | 'chiaro' | 'sistema';
  ultimoBackup?: string;
}
