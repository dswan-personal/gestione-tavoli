// Configurazione iniziale della sala principale, ricostruita dalla piantina disegnata a mano.
// Unità: centimetri (approssimati). Tutto è modificabile dall'app.
// Sedie: nere ai tavoli 7, 8, 9 e 10, verdi ai tavoli a muro e al 6 (dati dell'utente, 2026-12-03).

import type { ColoreSedia, ElementoPianta, Impostazioni, Lato, Sala, Seduta, Tavolo, Unione } from './tipi';

export const ID_SALA_PRINCIPALE = 'sala-principale';
export const ID_SALA_SOTTERRANEA = 'sala-sotterranea';
/**
 * Con la sala tavoloni aperta, i gruppi da tanti in su vanno prima giù (dal più grande): sopra restano liberi i
 * tavoli per chi arriva senza prenotare. Era 8, portata a 5 dal titolare il 2026-12-05 (versione 21).
 */
export const SOGLIA_GRUPPO_GRANDE = 5;
/** Soglia delle versioni fino alla 20. */
export const SOGLIA_GRUPPO_GRANDE_V20 = 8;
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
  { id: 'el-scale', tipo: 'passaggio', x: 840, y: 1340, larghezza: 160, altezza: 110, etichetta: 'Scale – sala tavoloni' },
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

/**
 * Sala sotterranea com'era fino alla versione 11 (usata dalle migrazioni 2 e 8). Dalla versione 12 si chiama
 * "Sala tavoloni": vedi `SALA_TAVOLONI`.
 */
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
// lato ai tavoli d'angolo 1, 3, 11, 13, 14, 16, sui lati lunghi del 6 e sul lato corto del 5 (il 15 ha i braccioli).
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
  // Colonna centrale distribuita tra l'ingresso e il banco pizza, 130 cm tra un tavolo e l'altro: le sedie di testa
  // di due tavoli vicini non si toccano e l'ultimo non arriva al banco pizza (versioni 18 e 19).
  ['10', 465, 235, 3, 3, nere(centrale())],
  ['9', 465, 435, 3, 3, centraleDue()],
  ['8', 465, 635, 3, 3, centraleDue()],
  ['7', 465, 835, 3, 3, nere(metaCentrale('nord'))],
  ['7b', 465, 905, 3, 3, nere(metaCentrale('sud'))],
  ['6', 465, 1105, 3, 3, senzaBraccioli(verdi(metaCentrale('nord')), 'ovest', 'est')],
  ['6b', 465, 1175, 3, 3, senzaBraccioli(verdi(metaCentrale('sud')), 'ovest', 'est')],
  ['11', 40, 240, 3, 2, senzaBraccioli(verdi(angolo('11')), 'sud')],
  ['12', 40, 420, 2, 2, verdi(mezzoSx())],
  ['13', 40, 600, 3, 2, senzaBraccioli(verdi(angolo('13')), 'nord')],
  ['14', 40, 775, 3, 2, senzaBraccioli(verdi(angolo('14')), 'sud')],
  // 15: la sedia ha i braccioli; 16: quella di lato (verso la colonna) no (correzione dell'utente, versione 17).
  ['15', 40, 955, 2, 2, verdi(mezzoSx())],
  ['16', 40, 1120, 3, 2, senzaBraccioli(verdi(angolo('16')), 'nord')],
];

export const idTavolo = (nome: string) => `t-${nome}`;

/** Tavoli centrali: si uniscono e si dividono liberamente. Quelli a muro no. */
export const TAVOLI_UNIBILI_INIZIALI: readonly string[] = ['10', '9', '8', '7', '7b', '6', '6b'].map(idTavolo);

/** Unioni che il suggerimento può dividere: solo quelle dei tavoli centrali. */
/**
 * Tavoli da tenere liberi da soli: nelle unioni si usano solo se le altre non bastano (il 10 resta per chi arriva
 * senza prenotare; per 4 persone meglio 9 + 8 che 10 + 9, decisione del titolare 2026-12-05).
 */
export const TAVOLI_DA_TENERE_LIBERI: readonly string[] = [idTavolo('10')];
export const UNIONI_DIVISIBILI_INIZIALI: readonly string[] = ['u-6', 'u-7', 'u-10-9'];

/**
 * Colonna centrale della sala principale, dall'ingresso verso il fondo: i camerieri la numerano dal 10 in giù,
 * un numero per ogni tavolo che vedono (doppi e tavoli uniti contano uno). Vedi src/logic/numerazione.ts.
 */
export const FILA_CENTRALE = {
  ids: ['10', '9', '8', '7', '7b', '6', '6b'].map((n) => `t-${n}`),
  passo: -1 as const,
};

/**
 * Sala tavoloni (2026-12-06, dal titolare): i tavoli uniti prendono il numero più basso e quelli dopo scalano
 * (42 + 43 uniti = "42", il 44 diventa "43", il 45 "44", il 46 "45").
 */
export const FILA_TAVOLONI = {
  ids: ['41', '42', '43', '44', '45', '46'].map((n) => `t-tavoloni-${n}`),
  passo: 1 as const,
};

export const FILE_NUMERATE = [FILA_CENTRALE, FILA_TAVOLONI];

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
  tema: 'scuro',
};

// ---- Saletta (dalla foto dell'utente, 2026-12-03) ----
// Sala piccola a sinistra dell'ingresso: pareti dritte e il fondo ad arco (schizzo dell'utente, versione 14).
// Dall'ingresso (in basso): il 21 a sinistra contro il muro, girato; il 18 a destra con una colonna sotto;
// il 19 a destra più in fondo; il 20 in fondo, sotto l'arco. Tavoli un po' più lunghi di
// quelli della sala principale (90×70), da 2 persone, con le due sedie nere con i braccioli sui lati corti,
// una di fronte all'altra (versione 10).
// Si uniscono solo tra di loro e solo come ultima spiaggia: niente unioni automatiche, si uniscono a mano.
// Gli sgabellini del 18, 19 e 20 non sono disegnati. Misure a occhio.

export const ID_SALETTA = 'saletta';

export const SALETTA: Sala = {
  id: ID_SALETTA,
  nome: 'Saletta',
  ordine: 2,
  larghezza: 460,
  altezza: 540,
  forma: 'arco',
  elementi: [
    { id: 'el-saletta-ingresso', tipo: 'ingresso', x: 60, y: 530, larghezza: 220, altezza: 20, etichetta: 'Ingresso' },
    { id: 'el-saletta-colonna', tipo: 'colonna', x: 345, y: 505, larghezza: 115, altezza: 35 },
  ],
};

export const LUNGHEZZA_TAVOLO_SALETTA = 90;

/** [nome, x, y, rotazione] in ordine di conteggio: 18 → 21. Il 21 è girato (deciso dall'utente). */
const righeSaletta: [string, number, number, Tavolo['rotazione']][] = [
  ['18', 340, 400, 0],
  ['19', 340, 190, 0],
  ['20', 185, 20, 0],
  ['21', 0, 400, 90],
];

export const TAVOLI_SALETTA: Tavolo[] = righeSaletta.map(([nome, x, y, rotazione], i) => ({
  id: `t-saletta-${nome}`,
  salaId: ID_SALETTA,
  nome,
  ordine: 100 + i,
  x,
  y,
  larghezza: LUNGHEZZA_TAVOLO_SALETTA,
  altezza: LATO_TAVOLO,
  rotazione,
  postiMax: 2,
  postiIdeali: 2,
  sedute: nere(sedute(['sedia', 'ovest', 1], ['sedia', 'est', 1])),
  attivo: true,
  unibile: false,
}));

// ---- Sala tavoloni (ex sala sotterranea; foto dell'utente, 2026-12-03) ----
// Sala lunga con le volte, sotto la sala principale (si scende dalle scale). 4 tavoli grandi da 8 e
// 2 piccoli da 6 (42 e 44), sedie verdi senza braccioli. Ogni sera le unioni cambiano: tutti i tavoli
// si possono unire tra loro (`unioniLibere`), i posti sono la somma meno i capotavola persi a ogni giunzione.
// In tutto il locale le sedie verdi senza braccioli sono 48: i capotavola qui sono "aggiuntivi" (si portano solo
// se servono), così le sedie fisse non superano quelle che ci sono. Disposizione sistemata dall'utente nell'app
// (versione 13): scale nell'angolo in basso a sinistra, due colonne sui muri all'altezza del tavolo 43 come nella
// sala principale. Numeri: vedi TAVOLI_TAVOLONI (corretti dal titolare nella versione 22).

export const ID_SALA_TAVOLONI = ID_SALA_SOTTERRANEA;

/** Scale e colonne della sala tavoloni (versione 13). */
export function ELEMENTI_TAVOLONI(): ElementoPianta[] {
  return [
    { id: 'el-tavoloni-scale', tipo: 'passaggio', x: 0, y: 880, larghezza: 140, altezza: 120, etichetta: 'Scale' },
    { id: 'el-tavoloni-col-s', tipo: 'colonna', x: 0, y: 455, larghezza: 75, altezza: 80 },
    { id: 'el-tavoloni-col-d', tipo: 'colonna', x: 625, y: 455, larghezza: 75, altezza: 80 },
  ];
}

export const SALA_TAVOLONI: Sala = {
  id: ID_SALA_TAVOLONI,
  nome: 'Sala tavoloni',
  ordine: 3,
  larghezza: 700,
  altezza: 1000,
  unioniLibere: true,
  elementi: ELEMENTI_TAVOLONI(),
};

const tavolone = (nome: string, x: number, y: number, grande: boolean, rotazione: Tavolo['rotazione'], i: number): Tavolo => {
  const perLato = grande ? 3 : 2;
  return {
    id: `t-tavoloni-${nome}`,
    salaId: ID_SALA_TAVOLONI,
    nome,
    ordine: 200 + i,
    x,
    y,
    larghezza: grande ? 200 : 130,
    altezza: 90,
    rotazione,
    postiMax: grande ? 8 : 6,
    postiIdeali: grande ? 8 : 6,
    sedute: [
      { tipo: 'sedia', lato: 'nord', quantita: perLato, colore: 'verde', senzaBraccioli: true },
      { tipo: 'sedia', lato: 'sud', quantita: perLato, colore: 'verde', senzaBraccioli: true },
      { tipo: 'sedia', lato: 'ovest', quantita: 1, colore: 'verde', senzaBraccioli: true, aggiuntiva: true },
      { tipo: 'sedia', lato: 'est', quantita: 1, colore: 'verde', senzaBraccioli: true, aggiuntiva: true },
    ],
    attivo: true,
    unibile: true,
  };
};

/**
 * Numeri dati dal titolare (2026-12-05): il 41 è il primo in fondo a sinistra guardando dalle scale, poi verso
 * destra (42, 43); in mezzo il 44; nella fila vicino alle scale il 45 a destra e il 46 a sinistra.
 * Dal 2026-12-08 (versione 26) il tavolo piccolo sta in fondo a destra e quello grande in mezzo: i numeri seguono
 * il posto, quindi il 43 è piccolo e il 44 grande.
 */
export const TAVOLI_TAVOLONI: Tavolo[] = [
  // In fondo, da sinistra a destra
  tavolone('41', 0, 155, true, 90, 0),
  tavolone('42', 295, 110, false, 90, 1),
  tavolone('43', 530, 110, false, 90, 2),
  // In mezzo, all'altezza delle colonne
  tavolone('44', 380, 450, true, 180, 3),
  // Vicino alle scale, da destra a sinistra
  tavolone('45', 460, 730, true, 90, 4),
  tavolone('46', 225, 725, true, 270, 5),
];

/** Fotografia dei tavoli della sala tavoloni fino alla versione 21 (serve alla migrazione 12: non modificare). */
export const TAVOLI_TAVOLONI_V21: Tavolo[] = [
  tavolone('41', 225, 725, true, 270, 0),
  tavolone('42', 460, 730, true, 90, 1),
  tavolone('43', 415, 450, false, 180, 2),
  tavolone('44', 0, 155, true, 90, 3),
  tavolone('45', 295, 110, false, 90, 4),
  tavolone('46', 495, 155, true, 90, 5),
];

// ---- Piantine standard, per il pulsante "Ripristina la piantina standard" ----

export interface PiantinaStandard {
  sala: Sala;
  tavoli: Tavolo[];
  unioni: Unione[];
}

/** Disposizione standard di ogni sala che ne ha una (sala principale, saletta, sala tavoloni). */
export const PIANTINE_STANDARD: Readonly<Record<string, PiantinaStandard>> = {
  [ID_SALA_PRINCIPALE]: { sala: SALA_PRINCIPALE, tavoli: TAVOLI_INIZIALI, unioni: UNIONI_INIZIALI },
  [ID_SALETTA]: { sala: SALETTA, tavoli: TAVOLI_SALETTA, unioni: [] },
  [ID_SALA_TAVOLONI]: { sala: SALA_TAVOLONI, tavoli: TAVOLI_TAVOLONI, unioni: [] },
};

// ---- Sedie del locale (dati dell'utente, 2026-12-03) ----
// 21 nere con braccioli, 15 verdi con braccioli, 48 verdi senza braccioli: di solito 12–13 sopra (sala principale
// e saletta), le altre nella sala tavoloni. Servono per contare le sedie "fuori" e quelle che mancano.
export const SEDIE_DEL_LOCALE = {
  sopra: { nera: 21, verde: 15, 'verde-senza': 13 },
  tavoloni: { nera: 0, verde: 0, 'verde-senza': 35 },
} as const;

// ---- Linee guida per spostare i tavoli a mano (richiesta dell'utente, 2026-12-03) ----
// Tre file della sala principale, dall'ingresso verso il fondo: tavoli a muro 11–16, colonna centrale, tavoli a
// muro 1–5. Sono le x dei centri dei tavoli: trascinando un tavolo vicino a una linea, ci si aggancia.
export const GUIDE_TAVOLI: Readonly<Record<string, readonly number[]>> = {
  [ID_SALA_PRINCIPALE]: [75, 500, 925],
};
