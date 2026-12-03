// Configurazione iniziale della sala principale, ricostruita dalla piantina disegnata a mano.
// Unità: centimetri (approssimati). Tutto è modificabile dall'app.
// Sedie: nere ai tavoli 7, 8, 9 e 10, verdi ai tavoli a muro e al 6 (dati dell'utente, 2026-12-03).

import type { ColoreSedia, ElementoPianta, Impostazioni, Lato, Sala, Seduta, Tavolo, Unione } from './tipi';

export const ID_SALA_PRINCIPALE = 'sala-principale';
export const ID_SALA_SOTTERRANEA = 'sala-sotterranea';
export const SOGLIA_GRUPPO_GRANDE = 8;
/** Seggioloni nel locale. */
export const SEGGIOLONI = 3;

const LATO_TAVOLO = 70;

// Disposizione rivista il 2026-12-03 (versioni 5 e 6): sala più ampia, divanetti profondi addossati ai muri
// tra una colonna e l'altra. Le colonne dei due lati sono alla stessa altezza (quella del 16 è di fronte a
// quella del 5) e sporgono dal muro fino a circa metà dei tavoli a muro, che stanno un po' sopra il
// divanetto (versione 7). Misure ancora indicative.
const elementi: ElementoPianta[] = [
  { id: 'el-ingresso', tipo: 'ingresso', x: 440, y: -10, larghezza: 120, altezza: 20, etichetta: 'Ingresso' },
  { id: 'el-bar', tipo: 'bancone', x: 0, y: 0, larghezza: 230, altezza: 200, etichetta: 'Bar' },
  { id: 'el-sala-festa', tipo: 'passaggio', x: 990, y: 70, larghezza: 20, altezza: 120, etichetta: 'Sala festa' },
  { id: 'el-banco-pizza', tipo: 'bancone', x: 330, y: 1310, larghezza: 340, altezza: 110, etichetta: 'Banco pizza' },
  { id: 'el-bagni', tipo: 'passaggio', x: -10, y: 1310, larghezza: 20, altezza: 100, etichetta: 'Bagni' },
  { id: 'el-scale', tipo: 'passaggio', x: 840, y: 1340, larghezza: 160, altezza: 110, etichetta: 'Scale – sala sotterranea' },
  // Divanetti lungo i muri, tra una colonna e l'altra
  { id: 'el-div-s1', tipo: 'divanetto', x: 0, y: 230, larghezza: 55, altezza: 450 },
  { id: 'el-div-s2', tipo: 'divanetto', x: 0, y: 760, larghezza: 55, altezza: 440 },
  { id: 'el-div-d1', tipo: 'divanetto', x: 945, y: 260, larghezza: 55, altezza: 420 },
  { id: 'el-div-d2', tipo: 'divanetto', x: 945, y: 760, larghezza: 55, altezza: 440 },
  // Colonne
  { id: 'el-col-s1', tipo: 'colonna', x: 0, y: 680, larghezza: 75, altezza: 80 },
  { id: 'el-col-s2', tipo: 'colonna', x: 0, y: 1200, larghezza: 75, altezza: 70 },
  { id: 'el-col-d1', tipo: 'colonna', x: 925, y: 190, larghezza: 75, altezza: 70 },
  { id: 'el-col-d2', tipo: 'colonna', x: 925, y: 680, larghezza: 75, altezza: 80 },
  { id: 'el-col-d3', tipo: 'colonna', x: 925, y: 1200, larghezza: 75, altezza: 70 },
];

export const SALA_PRINCIPALE: Sala = {
  id: ID_SALA_PRINCIPALE,
  nome: 'Sala principale',
  ordine: 1,
  larghezza: 1000,
  altezza: 1450,
  elementi,
};

/** Sala sotterranea: la piantina verrà disegnata più avanti (i tavoli si aggiungono dall'app). */
export const SALA_SOTTERRANEA: Sala = {
  id: ID_SALA_SOTTERRANEA,
  nome: 'Sala sotterranea',
  ordine: 2,
  larghezza: 800,
  altezza: 800,
  elementi: [],
};

function sedute(...voci: [Seduta['tipo'], Lato, number][]): Seduta[] {
  return voci.map(([tipo, lato, quantita]) => ({ tipo, lato, quantita }));
}

type Riga = [nome: string, x: number, y: number, postiMax: number, postiIdeali: number, sedute: Seduta[]];

const opposto: Record<Lato, Lato> = { nord: 'sud', sud: 'nord', est: 'ovest', ovest: 'est' };

/**
 * Tavolo d'angolo (accanto a una colonna o al bar): divanetto sul lato del muro, niente sul lato
 * della colonna, una sedia su ciascuno degli altri due lati.
 */
export const sediAngolo = (muro: Lato, colonna: Lato): Seduta[] =>
  sedute(['divanetto', muro, 1], ['sedia', opposto[muro], 1], ['sedia', opposto[colonna], 1]);

// Tavoli contro il muro: divanetto sul lato del muro, sedie sul lato opposto.
// Doppi 4 e 5: una sola sedia per tavolo fisico (dato dell'utente, 2026-12-03).
const doppioDx = () => sedute(['divanetto', 'est', 1], ['sedia', 'ovest', 1]);
const mezzoSx = () => sedute(['divanetto', 'ovest', 1], ['sedia', 'est', 1]);
const mezzoDx = () => sedute(['divanetto', 'est', 1], ['sedia', 'ovest', 1]);
const centrale = () => sedute(['sedia', 'ovest', 1], ['sedia', 'est', 1], ['sedia', 'sud', 1]);
const metaCentrale = (capo: Lato) => sedute(['sedia', 'ovest', 1], ['sedia', 'est', 1], ['sedia', capo, 1]);

// Tavoli d'angolo: 1 e 14 hanno la colonna a nord, 3, 13 e 16 a sud; l'11 ha il bar a nord.
export const SEDUTE_ANGOLI: Record<string, Seduta[]> = {
  '1': sediAngolo('est', 'nord'),
  '3': sediAngolo('est', 'sud'),
  '11': sediAngolo('ovest', 'nord'),
  '13': sediAngolo('ovest', 'sud'),
  '14': sediAngolo('ovest', 'nord'),
  '16': sediAngolo('ovest', 'sud'),
};
const angolo = (nome: string) => SEDUTE_ANGOLI[nome] ?? [];

// Colori delle sedie (dati dell'utente): 21 nere con braccioli, tutte ai tavoli 7 (6), 8 (2), 9 (2), 10 (3) e
// in saletta; verdi ai tavoli a muro e al 6. Le verdi con braccioli sono 15; quelle senza braccioli stanno di
// lato ai tavoli d'angolo 1, 3, 11, 13, 14, al 15, sui lati lunghi del 6 e sul lato corto del 5.
const colora = (colore: ColoreSedia, s: Seduta[]): Seduta[] =>
  s.map((x) => (x.tipo === 'sedia' ? { ...x, colore } : x));
const verdi = (s: Seduta[]) => colora('verde', s);
const nere = (s: Seduta[]) => colora('nera', s);
/** Sedie verdi senza braccioli sui lati indicati (le altre hanno i braccioli). */
const senzaBraccioli = (s: Seduta[], ...lati: Lato[]): Seduta[] =>
  s.map((x) => (x.tipo === 'sedia' && lati.includes(x.lato) ? { ...x, senzaBraccioli: true } : x));

/** 8 e 9: due sedie nere fisse, la terza (capotavola a sud) si aggiunge solo quando serve. */
const centraleDue = (): Seduta[] =>
  nere(centrale()).map((x) => (x.lato === 'sud' ? { ...x, aggiuntiva: true } : x));

// In ordine di conteggio dei camerieri: fila destra (1→5), centrale (10→6), sinistra (11→16).
const righe: Riga[] = [
  ['1', 890, 270, 3, 2, senzaBraccioli(verdi(angolo('1')), 'sud')],
  ['2', 890, 440, 2, 2, verdi(mezzoDx())],
  ['3', 890, 605, 3, 2, senzaBraccioli(verdi(angolo('3')), 'nord')],
  ['4', 890, 775, 3, 2, verdi(doppioDx())],
  ['4b', 890, 845, 3, 2, verdi(doppioDx())],
  ['5', 890, 1060, 3, 3, [...verdi(doppioDx()), { tipo: 'sedia', lato: 'nord', quantita: 1, colore: 'verde', senzaBraccioli: true }]],
  ['5b', 890, 1130, 3, 2, verdi(doppioDx())],
  ['10', 465, 250, 3, 3, nere(centrale())],
  ['9', 465, 420, 3, 3, centraleDue()],
  ['8', 465, 590, 3, 3, centraleDue()],
  ['7', 465, 760, 3, 3, nere(metaCentrale('nord'))],
  ['7b', 465, 830, 3, 3, nere(metaCentrale('sud'))],
  ['6', 465, 1000, 3, 3, senzaBraccioli(verdi(metaCentrale('nord')), 'ovest', 'est')],
  ['6b', 465, 1070, 3, 3, senzaBraccioli(verdi(metaCentrale('sud')), 'ovest', 'est')],
  ['11', 40, 240, 3, 2, senzaBraccioli(verdi(angolo('11')), 'sud')],
  ['12', 40, 420, 2, 2, verdi(mezzoSx())],
  ['13', 40, 600, 3, 2, senzaBraccioli(verdi(angolo('13')), 'nord')],
  ['14', 40, 775, 3, 2, senzaBraccioli(verdi(angolo('14')), 'sud')],
  ['15', 40, 955, 2, 2, senzaBraccioli(verdi(mezzoSx()), 'est')],
  ['16', 40, 1120, 3, 2, verdi(angolo('16'))],
];

export const idTavolo = (nome: string) => `t-${nome}`;

/** Tavoli centrali: si uniscono e si dividono liberamente. Quelli a muro no. */
export const TAVOLI_UNIBILI_INIZIALI: readonly string[] = ['10', '9', '8', '7', '7b', '6', '6b'].map(idTavolo);

/** Unioni che il suggerimento può dividere: solo quelle dei tavoli centrali. */
export const UNIONI_DIVISIBILI_INIZIALI: readonly string[] = ['u-6', 'u-7', 'u-10-9'];

export const TAVOLI_INIZIALI: Tavolo[] = righe.map(([nome, x, y, postiMax, postiIdeali, sed], i) => ({
  id: idTavolo(nome),
  salaId: ID_SALA_PRINCIPALE,
  nome,
  ordine: i + 1,
  x,
  y,
  larghezza: LATO_TAVOLO,
  altezza: LATO_TAVOLO,
  rotazione: 0,
  postiMax,
  postiIdeali,
  sedute: sed,
  attivo: true,
  unibile: TAVOLI_UNIBILI_INIZIALI.includes(idTavolo(nome)),
}));

const unione = (id: string, nome: string, tipo: Unione['tipo'], nomi: string[], postiMax: number, postiIdeali: number): Unione => ({
  id,
  nome,
  tipo,
  tavoliIds: nomi.map(idTavolo),
  postiMax,
  postiIdeali,
  divisibile: UNIONI_DIVISIBILI_INIZIALI.includes(id),
});

export const UNIONI_INIZIALI: Unione[] = [
  unione('u-4', '4', 'standard', ['4', '4b'], 5, 4),
  unione('u-5', '5', 'standard', ['5', '5b'], 5, 5),
  unione('u-7', '7', 'standard', ['7', '7b'], 6, 6),
  unione('u-6', '6', 'standard', ['6', '6b'], 6, 6),
  unione('u-10-9', '10 + 9', 'frequente', ['10', '9'], 6, 6),
];

export const IMPOSTAZIONI_INIZIALI: Impostazioni = {
  turniPredefiniti: { doppioTurno: false, inizioTurno1: '20:00', inizioTurno2: '21:30' },
  sogliaGruppoGrande: SOGLIA_GRUPPO_GRANDE,
  seggioloni: SEGGIOLONI,
  tema: 'sistema',
};
