// Configurazione iniziale della sala principale, ricostruita dalla piantina disegnata a mano.
// Unità: centimetri (approssimati). Tutto è modificabile dall'app.
// Le sedute sono provvisorie: i tipi di sedie verranno definiti più avanti.

import type { ElementoPianta, Impostazioni, Lato, Sala, Seduta, Tavolo, Unione } from './tipi';

export const ID_SALA_PRINCIPALE = 'sala-principale';

const LATO_TAVOLO = 70;

const elementi: ElementoPianta[] = [
  { id: 'el-ingresso', tipo: 'ingresso', x: 294, y: -10, larghezza: 112, altezza: 20, etichetta: 'Ingresso' },
  { id: 'el-bar', tipo: 'bancone', x: 0, y: 0, larghezza: 185, altezza: 155, etichetta: 'Bar' },
  { id: 'el-sala-festa', tipo: 'passaggio', x: 774, y: 70, larghezza: 20, altezza: 112, etichetta: 'Sala festa' },
  { id: 'el-banco-pizza', tipo: 'bancone', x: 238, y: 980, larghezza: 308, altezza: 106, etichetta: 'Banco pizza' },
  { id: 'el-bagni', tipo: 'passaggio', x: -10, y: 952, larghezza: 20, altezza: 84, etichetta: 'Bagni' },
  { id: 'el-scale', tipo: 'passaggio', x: 640, y: 1000, larghezza: 130, altezza: 80, etichetta: 'Scale – sala sotterranea' },
  // Divanetti lungo i muri, interrotti dalle colonne
  { id: 'el-div-s1', tipo: 'divanetto', x: 0, y: 168, larghezza: 25, altezza: 350 },
  { id: 'el-div-s2', tipo: 'divanetto', x: 0, y: 574, larghezza: 25, altezza: 322 },
  { id: 'el-div-d1', tipo: 'divanetto', x: 759, y: 238, larghezza: 25, altezza: 280 },
  { id: 'el-div-d2', tipo: 'divanetto', x: 759, y: 574, larghezza: 25, altezza: 378 },
  // Colonne
  { id: 'el-col-s1', tipo: 'colonna', x: 0, y: 518, larghezza: 42, altezza: 56 },
  { id: 'el-col-s2', tipo: 'colonna', x: 0, y: 896, larghezza: 42, altezza: 48 },
  { id: 'el-col-d1', tipo: 'colonna', x: 742, y: 182, larghezza: 42, altezza: 56 },
  { id: 'el-col-d2', tipo: 'colonna', x: 742, y: 518, larghezza: 42, altezza: 56 },
];

export const SALA_PRINCIPALE: Sala = {
  id: ID_SALA_PRINCIPALE,
  nome: 'Sala principale',
  ordine: 1,
  larghezza: 784,
  altezza: 1092,
  elementi,
};

function sedute(...voci: [Seduta['tipo'], Lato, number][]): Seduta[] {
  return voci.map(([tipo, lato, quantita]) => ({ tipo, lato, quantita }));
}

type Riga = [nome: string, x: number, y: number, postiMax: number, postiIdeali: number, sedute: Seduta[]];

// Tavoli contro il muro: divanetto sul lato del muro, sedie sul lato opposto.
const angoloSx = () => sedute(['divanetto', 'ovest', 1], ['sedia', 'est', 2]);
const mezzoSx = () => sedute(['divanetto', 'ovest', 1], ['sedia', 'est', 1]);
const angoloDx = () => sedute(['divanetto', 'est', 1], ['sedia', 'ovest', 2]);
const mezzoDx = () => sedute(['divanetto', 'est', 1], ['sedia', 'ovest', 1]);
const centrale = () => sedute(['sedia', 'ovest', 1], ['sedia', 'est', 1], ['sedia', 'sud', 1]);
const metaCentrale = (capo: Lato) => sedute(['sedia', 'ovest', 1], ['sedia', 'est', 1], ['sedia', capo, 1]);

// In ordine di conteggio dei camerieri: fila destra (1→5), centrale (10→6), sinistra (11→16).
const righe: Riga[] = [
  ['1', 658, 259, 3, 2, angoloDx()],
  ['2', 658, 343, 2, 2, mezzoDx()],
  ['3', 658, 427, 3, 2, angoloDx()],
  ['4', 658, 588, 3, 2, angoloDx()],
  ['4b', 658, 658, 3, 2, angoloDx()],
  ['5', 658, 756, 3, 3, angoloDx()],
  ['5b', 658, 826, 3, 2, angoloDx()],
  ['10', 357, 196, 3, 3, centrale()],
  ['9', 357, 301, 3, 3, centrale()],
  ['8', 357, 399, 3, 3, centrale()],
  ['7', 357, 518, 3, 3, metaCentrale('nord')],
  ['7b', 357, 588, 3, 3, metaCentrale('sud')],
  ['6', 357, 728, 3, 3, metaCentrale('nord')],
  ['6b', 357, 798, 3, 3, metaCentrale('sud')],
  ['11', 56, 196, 3, 2, angoloSx()],
  ['12', 56, 287, 2, 2, mezzoSx()],
  ['13', 56, 392, 3, 2, angoloSx()],
  ['14', 56, 602, 3, 2, angoloSx()],
  ['15', 56, 700, 2, 2, mezzoSx()],
  ['16', 56, 798, 3, 2, angoloSx()],
];

export const idTavolo = (nome: string) => `t-${nome}`;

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
}));

export const UNIONI_INIZIALI: Unione[] = [
  { id: 'u-4', nome: '4', tipo: 'standard', tavoliIds: [idTavolo('4'), idTavolo('4b')], postiMax: 5, postiIdeali: 4 },
  { id: 'u-5', nome: '5', tipo: 'standard', tavoliIds: [idTavolo('5'), idTavolo('5b')], postiMax: 5, postiIdeali: 5 },
  { id: 'u-7', nome: '7', tipo: 'standard', tavoliIds: [idTavolo('7'), idTavolo('7b')], postiMax: 6, postiIdeali: 6 },
  { id: 'u-6', nome: '6', tipo: 'standard', tavoliIds: [idTavolo('6'), idTavolo('6b')], postiMax: 6, postiIdeali: 6 },
  { id: 'u-10-9', nome: '10 + 9', tipo: 'frequente', tavoliIds: [idTavolo('10'), idTavolo('9')], postiMax: 6, postiIdeali: 6 },
];

export const IMPOSTAZIONI_INIZIALI: Impostazioni = {
  turniPredefiniti: { doppioTurno: false, inizioTurno1: '20:00', inizioTurno2: '21:30' },
  tema: 'sistema',
};
