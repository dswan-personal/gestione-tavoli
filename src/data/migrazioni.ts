import type { IDBPDatabase, IDBPTransaction } from 'idb';
import {
  ID_SALA_PRINCIPALE,
  IMPOSTAZIONI_INIZIALI,
  SALA_PRINCIPALE,
  SALA_SOTTERRANEA,
  SALETTA,
  SALA_TAVOLONI,
  SEDUTE_ANGOLI,
  SEGGIOLONI,
  SOGLIA_GRUPPO_GRANDE,
  SOGLIA_GRUPPO_GRANDE_V20,
  idTavolo,
  TAVOLI_TAVOLONI,
  TAVOLI_INIZIALI,
  TAVOLI_SALETTA,
  TAVOLI_TAVOLONI_V21,
  ELEMENTI_TAVOLONI,
  TAVOLI_UNIBILI_INIZIALI,
  UNIONI_DIVISIBILI_INIZIALI,
  UNIONI_INIZIALI,
} from './datiIniziali';
import type { NomeStore, SchemaDb } from './schema';
import type { Seduta, Serata, Tavolo, Unione } from './tipi';

type Tx = IDBPTransaction<SchemaDb, NomeStore[], 'versionchange'>;

export interface Migrazione {
  versione: number;
  descrizione: string;
  /**
   * Le migrazioni che leggono dati restituiscono una promessa: la successiva parte solo quando è finita,
   * così due migrazioni non leggono e riscrivono lo stesso record in parallelo.
   */
  applica: (db: IDBPDatabase<SchemaDb>, tx: Tx) => void | Promise<void>;
}

// ---- Fotografia della disposizione fino alla versione 4 (serve alla migrazione 5: non modificare) ----

export const SALA_V4 = {
  larghezza: 784,
  altezza: 1092,
  elementi: [
    { id: 'el-ingresso', tipo: 'ingresso', x: 294, y: -10, larghezza: 112, altezza: 20, etichetta: 'Ingresso' },
    { id: 'el-bar', tipo: 'bancone', x: 0, y: 0, larghezza: 185, altezza: 155, etichetta: 'Bar' },
    { id: 'el-sala-festa', tipo: 'passaggio', x: 774, y: 70, larghezza: 20, altezza: 112, etichetta: 'Sala festa' },
    { id: 'el-banco-pizza', tipo: 'bancone', x: 238, y: 980, larghezza: 308, altezza: 106, etichetta: 'Banco pizza' },
    { id: 'el-bagni', tipo: 'passaggio', x: -10, y: 952, larghezza: 20, altezza: 84, etichetta: 'Bagni' },
    { id: 'el-scale', tipo: 'passaggio', x: 640, y: 1000, larghezza: 130, altezza: 80, etichetta: 'Scale – sala sotterranea' },
    { id: 'el-div-s1', tipo: 'divanetto', x: 0, y: 168, larghezza: 25, altezza: 350 },
    { id: 'el-div-s2', tipo: 'divanetto', x: 0, y: 574, larghezza: 25, altezza: 322 },
    { id: 'el-div-d1', tipo: 'divanetto', x: 759, y: 238, larghezza: 25, altezza: 280 },
    { id: 'el-div-d2', tipo: 'divanetto', x: 759, y: 574, larghezza: 25, altezza: 378 },
    { id: 'el-col-s1', tipo: 'colonna', x: 0, y: 518, larghezza: 42, altezza: 56 },
    { id: 'el-col-s2', tipo: 'colonna', x: 0, y: 896, larghezza: 42, altezza: 48 },
    { id: 'el-col-d1', tipo: 'colonna', x: 742, y: 182, larghezza: 42, altezza: 56 },
    { id: 'el-col-d2', tipo: 'colonna', x: 742, y: 518, larghezza: 42, altezza: 56 },
  ],
};

/** Posizione [x, y] di ogni tavolo fino alla versione 4. */
export const POSIZIONI_V4: Record<string, [number, number]> = {
  '1': [658, 259], '2': [658, 343], '3': [658, 427], '4': [658, 588], '4b': [658, 658], '5': [658, 756], '5b': [658, 826],
  '10': [357, 196], '9': [357, 301], '8': [357, 399], '7': [357, 518], '7b': [357, 588], '6': [357, 728], '6b': [357, 798],
  '11': [56, 196], '12': [56, 287], '13': [56, 392], '14': [56, 602], '15': [56, 700], '16': [56, 798],
};

// ---- Fotografia della disposizione della versione 5 (serve alla migrazione 6: non modificare) ----

export const ELEMENTI_V5_CAMBIATI: Record<string, { y: number; altezza: number }> = {
  'el-div-d1': { y: 260, altezza: 440 },
  'el-div-d2': { y: 780, altezza: 520 },
  'el-col-d2': { y: 700, altezza: 80 },
  'el-pianta-d2': { y: 715, altezza: 50 },
};

/** Posizione [x, y] dei tavoli spostati dalla versione 6, com'era nella versione 5. */
export const POSIZIONI_V5: Record<string, [number, number]> = {
  '2': [875, 445], '3': [875, 620], '4': [875, 795], '4b': [875, 865], '5': [875, 1030], '5b': [875, 1100],
  '9': [465, 390], '8': [465, 530], '7': [465, 670], '7b': [465, 740], '6': [465, 880], '6b': [465, 950],
};

// ---- Valori della versione 6 cambiati dalla versione 7 (servono alla migrazione 7: non modificare) ----

/** Colonne: x e larghezza nella versione 6. */
export const COLONNE_V6: Record<string, { x: number; larghezza: number }> = {
  'el-col-s1': { x: 0, larghezza: 60 },
  'el-col-s2': { x: 0, larghezza: 60 },
  'el-col-d1': { x: 940, larghezza: 60 },
  'el-col-d2': { x: 940, larghezza: 60 },
  'el-col-d3': { x: 940, larghezza: 60 },
};
export const PIANTE_V6 = ['el-pianta-s1', 'el-pianta-s2', 'el-pianta-d1', 'el-pianta-d2', 'el-pianta-d3'];
/** x dei tavoli a muro nella versione 6. */
export const X_TAVOLI_MURO_V6: Record<string, number> = {
  '1': 875, '2': 875, '3': 875, '4': 875, '4b': 875, '5': 875, '5b': 875,
  '11': 55, '12': 55, '13': 55, '14': 55, '15': 55, '16': 55,
};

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
  {
    versione: 2,
    descrizione: 'Sala sotterranea, tavoli unibili, unioni divisibili, soglia dei gruppi grandi',
    applica(_db, tx) {
      // Solo richieste IndexedDB dentro l'aggiornamento: la transazione resta aperta finché ce ne sono.
      // I campi vengono aggiunti solo se mancano, così la migrazione è sicura anche su un database nuovo.
      return (async () => {
        const sale = tx.objectStore('sale');
        if (!(await sale.get(SALA_SOTTERRANEA.id))) await sale.put(SALA_SOTTERRANEA);

        let ct = await tx.objectStore('tavoli').openCursor();
        while (ct) {
          const t: Partial<Tavolo> & Tavolo = ct.value;
          if (typeof t.unibile !== 'boolean') await ct.update({ ...t, unibile: TAVOLI_UNIBILI_INIZIALI.includes(t.id) });
          ct = await ct.continue();
        }

        let cu = await tx.objectStore('unioni').openCursor();
        while (cu) {
          const u: Partial<Unione> & Unione = cu.value;
          if (typeof u.divisibile !== 'boolean') {
            await cu.update({ ...u, divisibile: u.tipo === 'frequente' || UNIONI_DIVISIBILI_INIZIALI.includes(u.id) });
          }
          cu = await cu.continue();
        }

        let cs = await tx.objectStore('serate').openCursor();
        while (cs) {
          const s: Partial<Serata> & Serata = cs.value;
          if (typeof s.salaSottoAperta !== 'boolean') await cs.update({ ...s, salaSottoAperta: false });
          cs = await cs.continue();
        }

        const meta = tx.objectStore('meta');
        const imp = await meta.get('impostazioni');
        if (imp?.chiave === 'impostazioni' && typeof imp.valore.sogliaGruppoGrande !== 'number') {
          await meta.put({ chiave: 'impostazioni', valore: { ...imp.valore, sogliaGruppoGrande: SOGLIA_GRUPPO_GRANDE_V20 } });
        }
      })();
    },
  },
  {
    versione: 3,
    descrizione: "Sedie dei tavoli d'angolo: una per lato, non due affiancate",
    applica(_db, tx) {
      // Aggiorna solo i tavoli che hanno ancora le sedute provvisorie della versione 1.
      const provvisorie = (muro: 'est' | 'ovest') =>
        JSON.stringify([
          { tipo: 'divanetto', lato: muro, quantita: 1 },
          { tipo: 'sedia', lato: muro === 'est' ? 'ovest' : 'est', quantita: 2 },
        ]);
      return (async () => {
        const store = tx.objectStore('tavoli');
        for (const [nome, sedute] of Object.entries(SEDUTE_ANGOLI)) {
          const t = await store.get(idTavolo(nome));
          const muro = sedute[0]?.lato;
          if (!t || (muro !== 'est' && muro !== 'ovest')) continue;
          if (JSON.stringify(t.sedute) === provvisorie(muro)) await store.put({ ...t, sedute });
        }
      })();
    },
  },
  {
    versione: 4,
    descrizione: 'Colore delle sedie e seggioloni',
    applica(_db, tx) {
      // Colora le sedie solo dei tavoli che hanno ancora le sedute iniziali (stessi lati e quantità):
      // quelli modificati a mano restano come sono.
      const forma = (s: Seduta[]) => JSON.stringify(s.map(({ tipo, lato, quantita }) => ({ tipo, lato, quantita })));
      return (async () => {
        const store = tx.objectStore('tavoli');
        for (const iniziale of TAVOLI_INIZIALI) {
          const t = await store.get(iniziale.id);
          if (t && forma(t.sedute) === forma(iniziale.sedute)) await store.put({ ...t, sedute: iniziale.sedute });
        }
        const meta = tx.objectStore('meta');
        const imp = await meta.get('impostazioni');
        if (imp?.chiave === 'impostazioni' && typeof imp.valore.seggioloni !== 'number') {
          await meta.put({ chiave: 'impostazioni', valore: { ...imp.valore, seggioloni: SEGGIOLONI } });
        }
      })();
    },
  },
  {
    versione: 5,
    descrizione: 'Sala principale più ampia, divanetti tra le colonne, piante; una sedia ai tavoli 4 e 5',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        const sala = await sale.get(ID_SALA_PRINCIPALE);
        // La sala si ridisegna solo se è ancora quella iniziale; i tavoli si spostano solo in quel caso
        // e solo se sono ancora nella posizione iniziale.
        const salaIniziale =
          sala !== undefined &&
          sala.larghezza === SALA_V4.larghezza &&
          sala.altezza === SALA_V4.altezza &&
          JSON.stringify(sala.elementi) === JSON.stringify(SALA_V4.elementi);
        if (sala && salaIniziale) {
          await sale.put({
            ...sala,
            larghezza: SALA_PRINCIPALE.larghezza,
            altezza: SALA_PRINCIPALE.altezza,
            elementi: SALA_PRINCIPALE.elementi,
          });
        }
        const forma = (x: Seduta[]) => JSON.stringify(x.map(({ tipo, lato, quantita }) => ({ tipo, lato, quantita })));
        const doppioV4 = forma([
          { tipo: 'divanetto', lato: 'est', quantita: 1 },
          { tipo: 'sedia', lato: 'ovest', quantita: 2 },
        ]);
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_INIZIALI) {
          const t = await tavoli.get(nuovo.id);
          if (!t) continue;
          let agg = t;
          const vecchia = POSIZIONI_V4[nuovo.nome];
          if (salaIniziale && vecchia && t.x === vecchia[0] && t.y === vecchia[1]) agg = { ...agg, x: nuovo.x, y: nuovo.y };
          if (['4', '4b', '5', '5b'].includes(nuovo.nome) && forma(t.sedute) === doppioV4) agg = { ...agg, sedute: nuovo.sedute };
          if (agg !== t) await tavoli.put(agg);
        }
      })();
    },
  },
  {
    versione: 6,
    descrizione: 'Colonne allineate sui due lati (colonna accanto al 5) e più spazio tra i tavoli centrali',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        const sala = await sale.get(ID_SALA_PRINCIPALE);
        if (!sala) return;
        // Si aggiorna solo la disposizione della versione 5 rimasta com'era.
        const comeV5 =
          sala.larghezza === 1000 &&
          sala.altezza === 1450 &&
          Object.entries(ELEMENTI_V5_CAMBIATI).every(([id, v]) => {
            const el = sala.elementi.find((e) => e.id === id);
            return el !== undefined && el.y === v.y && el.altezza === v.altezza;
          }) &&
          !sala.elementi.some((e) => e.id === 'el-col-d3');
        if (!comeV5) return;
        await sale.put({ ...sala, elementi: SALA_PRINCIPALE.elementi });
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_INIZIALI) {
          const vecchia = POSIZIONI_V5[nuovo.nome];
          if (!vecchia) continue;
          const t = await tavoli.get(nuovo.id);
          if (t && t.x === vecchia[0] && t.y === vecchia[1]) await tavoli.put({ ...t, x: nuovo.x, y: nuovo.y });
        }
      })();
    },
  },
  {
    versione: 7,
    descrizione: 'Sedie verdi senza braccioli, sedia sul lato corto del 5, colonne fino a metà tavolo, niente piante',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        const sala = await sale.get(ID_SALA_PRINCIPALE);
        if (sala) {
          // Toglie le piante aggiunte dall'app e allarga le colonne rimaste come nella versione 6.
          const nuoveColonne = new Map(SALA_PRINCIPALE.elementi.map((e) => [e.id, e]));
          const elementi = sala.elementi
            .filter((e) => !PIANTE_V6.includes(e.id))
            .map((e) => {
              const v6 = COLONNE_V6[e.id];
              const nuova = nuoveColonne.get(e.id);
              return v6 && nuova && e.x === v6.x && e.larghezza === v6.larghezza
                ? { ...e, x: nuova.x, larghezza: nuova.larghezza }
                : e;
            });
          await sale.put({ ...sala, elementi });
        }
        // Sedie: solo i tavoli con le sedute ancora come all'inizio (stessi lati e quantità).
        const forma = (x: Seduta[]) => JSON.stringify(x.map(({ tipo, lato, quantita }) => ({ tipo, lato, quantita })));
        const doppioV6 = forma([
          { tipo: 'divanetto', lato: 'est', quantita: 1 },
          { tipo: 'sedia', lato: 'ovest', quantita: 1 },
        ]);
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_INIZIALI) {
          const t = await tavoli.get(nuovo.id);
          if (!t) continue;
          let agg = t;
          const formaV6 = nuovo.nome === '5' ? doppioV6 : forma(nuovo.sedute);
          if (forma(t.sedute) === formaV6) agg = { ...agg, sedute: nuovo.sedute };
          // Tavoli a muro un po' sopra il divanetto, se non sono stati spostati a mano.
          if (X_TAVOLI_MURO_V6[nuovo.nome] === t.x) agg = { ...agg, x: nuovo.x };
          if (agg !== t) await tavoli.put(agg);
        }
      })();
    },
  },
  {
    versione: 8,
    descrizione: 'Saletta: sala tonda con i tavoli 18, 19, 20 e 21',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        if (await sale.get(SALETTA.id)) return;
        await sale.put(SALETTA);
        // La saletta va subito dopo la sala principale: la sala sotterranea passa dopo (se non è stata spostata).
        const sotto = await sale.get(SALA_SOTTERRANEA.id);
        if (sotto && sotto.ordine === SALA_SOTTERRANEA.ordine) await sale.put({ ...sotto, ordine: 3 });
        const tavoli = tx.objectStore('tavoli');
        for (const t of TAVOLI_SALETTA) if (!(await tavoli.get(t.id))) await tavoli.put(t);
      })();
    },
  },
  {
    versione: 9,
    descrizione: 'Saletta: tavoli per lungo (70×90) con le sedie sui lati lunghi',
    applica(_db, tx) {
      return (async () => {
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_SALETTA) {
          const t = await tavoli.get(nuovo.id);
          // Solo i tavoli ancora 90×70 (versione 8): stesso centro, messi per lungo e senza rotazione.
          if (!t || t.larghezza !== 90 || t.altezza !== 70) continue;
          const cx = t.x + t.larghezza / 2;
          const cy = t.y + t.altezza / 2;
          // Sedie della versione 8 (nord e sud sui lati lunghi): passano sui nuovi lati lunghi.
          const sedieV8 = t.sedute.length === 2 && t.sedute.every((s) => s.tipo === 'sedia' && (s.lato === 'nord' || s.lato === 'sud'));
          await tavoli.put({
            ...t,
            x: Math.round(cx - nuovo.larghezza / 2),
            y: Math.round(cy - nuovo.altezza / 2),
            larghezza: nuovo.larghezza,
            altezza: nuovo.altezza,
            rotazione: 0,
            sedute: sedieV8 ? nuovo.sedute : t.sedute,
          });
        }
      })();
    },
  },
  {
    versione: 10,
    descrizione: 'Saletta: tavoli girati (90×70), con le sedie sui lati corti',
    applica(_db, tx) {
      return (async () => {
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_SALETTA) {
          const t = await tavoli.get(nuovo.id);
          // Solo i tavoli ancora 70×90 senza rotazione (versione 9): si gira il piano attorno al centro,
          // le sedie restano a sinistra e a destra, che ora sono i lati corti.
          if (!t || t.larghezza !== 70 || t.altezza !== 90 || t.rotazione !== 0) continue;
          const cx = t.x + t.larghezza / 2;
          const cy = t.y + t.altezza / 2;
          await tavoli.put({
            ...t,
            x: Math.round(cx - nuovo.larghezza / 2),
            y: Math.round(cy - nuovo.altezza / 2),
            larghezza: nuovo.larghezza,
            altezza: nuovo.altezza,
          });
        }
      })();
    },
  },
  {
    versione: 11,
    descrizione: 'Saletta: il 21 è girato (deciso dal titolare)',
    applica(_db, tx) {
      return (async () => {
        const tavoli = tx.objectStore('tavoli');
        const nuovo = TAVOLI_SALETTA.find((t) => t.nome === '21');
        const t = nuovo && (await tavoli.get(nuovo.id));
        // Solo se è ancora dove l'hanno lasciato le migrazioni 8–10 (database nuovo o versione 10 non toccata).
        const posizioniV10 = [[35, 295], [25, 290]];
        if (
          !nuovo || !t || t.rotazione !== 0 || t.larghezza !== nuovo.larghezza || t.altezza !== nuovo.altezza ||
          !posizioniV10.some(([x, y]) => t.x === x && t.y === y)
        ) return;
        await tavoli.put({ ...t, x: nuovo.x, y: nuovo.y, rotazione: nuovo.rotazione });
      })();
    },
  },
  {
    versione: 12,
    descrizione: 'La sala sotterranea diventa "Sala tavoloni": unioni libere e tavoli 41–46',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        const sala = await sale.get(SALA_TAVOLONI.id);
        if (sala) {
          const vuota = sala.elementi.length === 0 && sala.larghezza === SALA_SOTTERRANEA.larghezza && sala.altezza === SALA_SOTTERRANEA.altezza;
          await sale.put({
            ...sala,
            nome: sala.nome === SALA_SOTTERRANEA.nome ? SALA_TAVOLONI.nome : sala.nome,
            unioniLibere: true,
            ...(vuota ? { larghezza: SALA_TAVOLONI.larghezza, altezza: SALA_TAVOLONI.altezza, elementi: SALA_TAVOLONI.elementi } : {}),
          });
        } else {
          await sale.put(SALA_TAVOLONI);
        }
        // Le scale della sala principale portano alla sala tavoloni.
        const principale = await sale.get(ID_SALA_PRINCIPALE);
        if (principale) {
          const elementi = principale.elementi.map((e) =>
            e.id === 'el-scale' && e.etichetta === 'Scale – sala sotterranea' ? { ...e, etichetta: 'Scale – sala tavoloni' } : e,
          );
          await sale.put({ ...principale, elementi });
        }
        const tavoli = tx.objectStore('tavoli');
        for (const t of TAVOLI_TAVOLONI_V21) if (!(await tavoli.get(t.id))) await tavoli.put(t);
      })();
    },
  },
  {
    versione: 13,
    descrizione: 'Sala tavoloni: scale in basso a sinistra, due colonne, tavoli numerati dalle scale',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        const sala = await sale.get(SALA_TAVOLONI.id);
        if (!sala) return;
        // Scale: si spostano solo se sono ancora dove le aveva messe la versione 12. Colonne: si aggiungono.
        const nuovi = ELEMENTI_TAVOLONI();
        const elementi = sala.elementi.map((e) =>
          e.id === 'el-tavoloni-scale' && e.x === 560 && e.y === 990 ? nuovi.find((n) => n.id === e.id)! : e,
        );
        for (const n of nuovi) if (!elementi.some((e) => e.id === n.id)) elementi.push(n);
        await sale.put({ ...sala, elementi });

        // Numeri: dal 41 vicino alle scale, fila per fila dal basso, ogni fila da sinistra a destra.
        // Solo se i tavoli 41–46 della versione 12 hanno ancora i loro numeri (non rinominati a mano).
        const tavoli = tx.objectStore('tavoli');
        const nostri = (await tavoli.getAll()).filter((t) => t.id.startsWith('t-tavoloni-'));
        if (nostri.length === 0 || !nostri.every((t) => t.id === `t-tavoloni-${t.nome}`)) return;
        const centro = (t: Tavolo) => ({ x: t.x + t.larghezza / 2, y: t.y + t.altezza / 2 });
        const perAltezza = [...nostri].sort((a, b) => centro(b).y - centro(a).y);
        const file: Tavolo[][] = [];
        for (const t of perAltezza) {
          const fila = file[file.length - 1];
          if (fila && Math.abs(centro(fila[0]!).y - centro(t).y) < DISTANZA_FILE_TAVOLONI) fila.push(t);
          else file.push([t]);
        }
        const ordinati = file.flatMap((f) => f.sort((a, b) => centro(a).x - centro(b).x));
        for (const [i, t] of ordinati.entries()) await tavoli.put({ ...t, nome: String(41 + i), ordine: 200 + i });
      })();
    },
  },
  {
    versione: 14,
    descrizione: 'Saletta: forma ad arco e tavoli come nello schizzo del titolare',
    applica(_db, tx) {
      return (async () => {
        const sale = tx.objectStore('sale');
        const sala = await sale.get(SALETTA.id);
        if (sala?.forma === 'ovale') {
          await sale.put({ ...sala, forma: SALETTA.forma, larghezza: SALETTA.larghezza, altezza: SALETTA.altezza, elementi: SALETTA.elementi });
        }
        // Tavoli ancora dove li avevano lasciati le versioni 8–11 (oppure già al posto giusto ma non girati,
        // in un database nuovo): vanno dove dice lo schizzo.
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_SALETTA) {
          const t = await tavoli.get(nuovo.id);
          if (!t || t.larghezza !== nuovo.larghezza || t.altezza !== nuovo.altezza) continue;
          const v11 = POSIZIONI_SALETTA_V11[nuovo.nome];
          const comeV11 = v11 && t.x === v11[0] && t.y === v11[1] && t.rotazione === v11[2];
          const alPostoNonGirato = t.x === nuovo.x && t.y === nuovo.y && t.rotazione === 0;
          if (comeV11 || alPostoNonGirato) await tavoli.put({ ...t, x: nuovo.x, y: nuovo.y, rotazione: nuovo.rotazione });
        }
      })();
    },
  },
  {
    versione: 15,
    descrizione: "Nuovo stato 'andato_via' e campo andatoViaAlle (nessun dato da convertire)",
    applica() {
      // Le prenotazioni salvate restano valide: lo stato nuovo si usa solo da ora in poi.
    },
  },
  {
    versione: 16,
    descrizione: 'Disposizione delle sale per una sola serata (Serata.disposizioni; nessun dato da convertire)',
    applica() {
      // Le serate salvate restano valide: senza disposizioni vale la piantina di sempre.
    },
  },
  {
    versione: 17,
    descrizione: 'Sedie: al 15 con i braccioli, al 16 quella di lato senza (correzione del titolare)',
    applica(_db, tx) {
      return (async () => {
        const tavoli = tx.objectStore('tavoli');
        // Solo se le sedute sono ancora quelle della versione 7 (non cambiate a mano).
        const v7: Record<string, (s: Seduta) => boolean> = {
          't-15': (s) => s.tipo === 'sedia' && s.lato === 'est' && s.senzaBraccioli === true,
          't-16': (s) => s.tipo === 'sedia' && s.lato === 'nord' && !s.senzaBraccioli,
        };
        for (const nuovo of TAVOLI_INIZIALI.filter((t) => t.id in v7)) {
          const t = await tavoli.get(nuovo.id);
          if (!t || t.sedute.length !== nuovo.sedute.length || !t.sedute.some(v7[t.id]!)) continue;
          const forma = (x: Seduta[]) => JSON.stringify(x.map(({ tipo, lato, quantita, colore }) => ({ tipo, lato, quantita, colore })));
          if (forma(t.sedute) === forma(nuovo.sedute)) await tavoli.put({ ...t, sedute: nuovo.sedute });
        }
      })();
    },
  },
  {
    versione: 18,
    descrizione: 'Colonna centrale più distanziata: le sedie di due tavoli vicini non si toccano',
    applica(_db, tx) {
      return (async () => {
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_INIZIALI) {
          const prima = Y_CENTRALI_V17[nuovo.nome];
          if (prima === undefined) continue;
          const t = await tavoli.get(nuovo.id);
          // Solo i tavoli ancora dove li aveva messi la versione 7 (non spostati a mano).
          if (t && t.x === 465 && t.y === prima) await tavoli.put({ ...t, y: nuovo.y });
        }
      })();
    },
  },
  {
    versione: 19,
    descrizione: "Colonna centrale a 130 cm: l'ultimo tavolo non tocca il banco pizza",
    applica(_db, tx) {
      return (async () => {
        const tavoli = tx.objectStore('tavoli');
        for (const nuovo of TAVOLI_INIZIALI) {
          const prima = Y_CENTRALI_V18[nuovo.nome];
          if (prima === undefined) continue;
          const t = await tavoli.get(nuovo.id);
          if (t && t.x === 465 && t.y === prima) await tavoli.put({ ...t, y: nuovo.y });
        }
      })();
    },
  },
  {
    versione: 20,
    descrizione: 'Tag delle prenotazioni e motivo di "da non riprendere" (nessun dato da convertire)',
    applica() {
      // Le prenotazioni salvate restano valide: senza tag.
    },
  },
  {
    versione: 21,
    descrizione: 'Sala tavoloni: i gruppi da 5 in su vanno prima giù (soglia da 8 a 5, se non cambiata a mano)',
    applica(_db, tx) {
      return (async () => {
        const meta = tx.objectStore('meta');
        const imp = await meta.get('impostazioni');
        if (imp?.chiave === 'impostazioni' && imp.valore.sogliaGruppoGrande === SOGLIA_GRUPPO_GRANDE_V20) {
          await meta.put({ chiave: 'impostazioni', valore: { ...imp.valore, sogliaGruppoGrande: SOGLIA_GRUPPO_GRANDE } });
        }
      })();
    },
  },
  {
    versione: 22,
    descrizione: 'Sala tavoloni: numeri corretti dal titolare (il 41 in fondo a sinistra guardando dalle scale)',
    applica(_db, tx) {
      return (async () => {
        // Solo se i sei tavoli hanno ancora i numeri 41–46 (non rinominati a mano). Cambiano numero e id insieme,
        // così prenotazioni, unioni e disposizioni restano sullo stesso tavolo vero.
        const tavoli = tx.objectStore('tavoli');
        const nostri = (await tavoli.getAll()).filter((t) => t.id.startsWith('t-tavoloni-'));
        const nomi = nostri.map((t) => t.nome).sort();
        if (nomi.join() !== Object.keys(NUMERI_TAVOLONI_V22).sort().join()) return;
        const nuovoId = new Map(nostri.map((t) => [t.id, `t-tavoloni-${NUMERI_TAVOLONI_V22[t.nome]}`]));
        const cambia = (ids: string[]) => ids.map((id) => nuovoId.get(id) ?? id);
        const rinomina = (t: Tavolo): Tavolo => {
          const nome = NUMERI_TAVOLONI_V22[t.nome];
          return nome && nuovoId.has(t.id) ? { ...t, id: nuovoId.get(t.id)!, nome, ordine: 200 + Number(nome) - 41 } : t;
        };

        for (const t of nostri) await tavoli.delete(t.id);
        for (const t of nostri) await tavoli.put(rinomina(t));

        const unioni = tx.objectStore('unioni');
        for (const u of await unioni.getAll()) {
          if (u.tavoliIds.some((id) => nuovoId.has(id))) await unioni.put({ ...u, tavoliIds: cambia(u.tavoliIds) });
        }
        const prenotazioni = tx.objectStore('prenotazioni');
        for (const p of await prenotazioni.getAll()) {
          if (p.tavoliIds.some((id) => nuovoId.has(id))) await prenotazioni.put({ ...p, tavoliIds: cambia(p.tavoliIds) });
        }
        const serate = tx.objectStore('serate');
        for (const s of await serate.getAll()) {
          if (!s.disposizioni) continue;
          const disposizioni = Object.fromEntries(
            Object.entries(s.disposizioni).map(([salaId, d]) => [
              salaId,
              { tavoli: d.tavoli.map(rinomina), unioni: d.unioni.map((u) => ({ ...u, tavoliIds: cambia(u.tavoliIds) })) },
            ]),
          );
          await serate.put({ ...s, disposizioni });
        }
      })();
    },
  },
  {
    versione: 23,
    descrizione: 'Sedie scelte a mano per il tavolo di una prenotazione (campo facoltativo: niente da convertire)',
    applica() {},
  },
  {
    versione: 24,
    descrizione: 'Sedie scelte a mano: anche sedie lasciate al tavolo ma non usate (niente da convertire)',
    applica() {},
  },
  {
    versione: 25,
    descrizione: 'Prenotazioni del 1° turno che tengono i tavoli tutta la sera (niente da convertire)',
    applica() {},
  },
  {
    versione: 26,
    descrizione: 'Sala tavoloni: il tavolo piccolo in fondo a destra (43) e quello grande in mezzo (44)',
    applica(_db, tx) {
      return (async () => {
        // Solo se il 43 e il 44 sono ancora come nella piantina di prima (non spostati né cambiati a mano). Si
        // cambia la piantina, non le serate già disposte a parte: quelle restano come le ha lasciate l'utente.
        const tavoli = tx.objectStore('tavoli');
        const [t43, t44] = await Promise.all([tavoli.get('t-tavoloni-43'), tavoli.get('t-tavoloni-44')]);
        const com = (t: Tavolo | undefined, x: number, y: number, larghezza: number, rotazione: number) =>
          t?.x === x && t.y === y && t.larghezza === larghezza && t.rotazione === rotazione;
        if (!com(t43, 495, 155, 200, 90) || !com(t44, 415, 450, 130, 180)) return;
        for (const vecchio of [t43!, t44!]) {
          const nuovo = TAVOLI_TAVOLONI.find((t) => t.id === vecchio.id)!;
          await tavoli.put({ ...nuovo, nome: vecchio.nome, attivo: vecchio.attivo, unibile: vecchio.unibile });
        }
      })();
    },
  },
  {
    versione: 27,
    descrizione: 'Numero del tavolo scritto a mano, che non scala con le unioni (campo facoltativo: niente da convertire)',
    applica() {},
  },
  {
    versione: 28,
    descrizione:
      'Passaggio dei dati tra dispositivi: archivio delle prenotazioni eliminate e ora di modifica delle serate (campo facoltativo)',
    applica(db) {
      db.createObjectStore('eliminazioni', { keyPath: 'chiave' });
    },
  },
];

/** Altezze (y) dei tavoli centrali nella versione 18. */
export const Y_CENTRALI_V18: Readonly<Record<string, number>> = {
  '10': 235,
  '9': 440,
  '8': 645,
  '7': 850,
  '7b': 920,
  '6': 1125,
  '6b': 1195,
};

/** Altezze (y) dei tavoli centrali fino alla versione 17. */
export const Y_CENTRALI_V17: Readonly<Record<string, number>> = {
  '10': 250,
  '9': 420,
  '8': 590,
  '7': 760,
  '7b': 830,
  '6': 1000,
  '6b': 1070,
};

/** Posizioni [x, y, rotazione] dei tavoli della saletta nella versione 11 (sala ovale). */
export const POSIZIONI_SALETTA_V11: Readonly<Record<string, [number, number, number]>> = {
  '18': [350, 330, 0],
  '19': [345, 130, 0],
  '20': [195, 25, 0],
  '21': [25, 290, 90],
};

/** Versione 22: numero vecchio → numero giusto dei tavoli della sala tavoloni (detto dal titolare, 2026-12-05). */
export const NUMERI_TAVOLONI_V22: Readonly<Record<string, string>> = {
  '44': '41',
  '45': '42',
  '46': '43',
  '43': '44',
  '42': '45',
  '41': '46',
};

/** Tavoli della sala tavoloni nella stessa fila: centri a meno di questa distanza in altezza (cm). */
const DISTANZA_FILE_TAVOLONI = 150;

/** Applica, in ordine, le migrazioni successive a `daVersione` fino a `aVersione`. */
export function applicaMigrazioni(
  db: IDBPDatabase<SchemaDb>,
  tx: Tx,
  daVersione: number,
  aVersione: number,
): void {
  // Le migrazioni sincrone (come la creazione degli archivi) girano subito; dalla prima asincrona in poi
  // ognuna aspetta la precedente.
  let catena: Promise<void> | undefined;
  for (const m of MIGRAZIONI) {
    if (m.versione <= daVersione || m.versione > aVersione) continue;
    if (catena) catena = catena.then(() => m.applica(db, tx));
    else catena = m.applica(db, tx) || undefined;
  }
  const segnaVersione = () => {
    void tx.objectStore('meta').put({
      chiave: 'schema',
      versione: aVersione,
      aggiornatoIl: new Date().toISOString(),
    });
  };
  if (catena) {
    catena.then(segnaVersione, (errore: unknown) => {
      // Una migrazione fallita annulla tutto l'aggiornamento: il database resta alla versione precedente.
      console.error('Migrazione non riuscita', errore);
      tx.abort();
    });
  } else {
    segnaVersione();
  }
}
