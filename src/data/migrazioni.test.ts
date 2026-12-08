import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { IMPOSTAZIONI_INIZIALI, SALA_PRINCIPALE, SALETTA, SALA_TAVOLONI, TAVOLI_INIZIALI, TAVOLI_SALETTA, TAVOLI_TAVOLONI } from './datiIniziali';
import { applicaMigrazioni, COLONNE_V6, ELEMENTI_V5_CAMBIATI, POSIZIONI_V4, POSIZIONI_V5, SALA_V4, X_TAVOLI_MURO_V6 } from './migrazioni';
import { creaDati } from './repository';
import { VERSIONE_SCHEMA, type SchemaDb } from './schema';
import type { Sala, Seduta, Serata, Tavolo } from './tipi';

describe('migrazioni dalla versione 1', () => {
  it('aggiungono sala sotterranea, tavoli unibili, unioni divisibili, soglia, sedie degli angoli, colori delle sedie e seggioloni, senza toccare i dati esistenti', async () => {
    const nome = `test-migrazione-${Date.now()}`;
    // Database com'era nella versione 1 (con una serata salvata senza il nuovo campo).
    const v1 = await openDB<SchemaDb>(nome, 1, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 1);
        for (const store of ['tavoli', 'unioni'] as const) {
          void (async () => {
            let c = await tx.objectStore(store).openCursor();
            while (c) {
              const { unibile: _u, divisibile: _d, ...vecchio } = c.value as unknown as Record<string, unknown>;
              // Nella versione 1 le sedie non avevano colore.
              if (Array.isArray(vecchio.sedute)) {
                vecchio.sedute = (vecchio.sedute as Seduta[]).map(({ tipo, lato, quantita }) => ({ tipo, lato, quantita }));
              }
              // Sedie provvisorie della versione 1: due affiancate sul lato opposto al muro.
              if (vecchio.id === 't-16' || vecchio.id === 't-1') {
                const muro = vecchio.id === 't-16' ? 'ovest' : 'est';
                vecchio.sedute = [
                  { tipo: 'divanetto', lato: muro, quantita: 1 },
                  { tipo: 'sedia', lato: muro === 'est' ? 'ovest' : 'est', quantita: 2 },
                ];
              }
              // Un tavolo d'angolo già modificato a mano non va toccato.
              if (vecchio.id === 't-3') vecchio.sedute = [];
              await c.update(vecchio as never);
              c = await c.continue();
            }
          })();
        }
        const { salaSottoAperta: _s, ...serataV1 }: Serata = {
          data: '2026-11-28', doppioTurno: true, inizioTurno1: '19:30', inizioTurno2: '21:15', salaSottoAperta: false,
        };
        void tx.objectStore('serate').put(serataV1 as Serata);
        void tx.objectStore('sale').delete('sala-sotterranea');
        const { sogliaGruppoGrande: _g, seggioloni: _sg, ...impV1 } = IMPOSTAZIONI_INIZIALI;
        void tx.objectStore('meta').put({ chiave: 'impostazioni', valore: { ...impV1, tema: 'scuro' } as never });
      },
    });
    const tavoloV1 = await v1.get('tavoli', 't-4');
    expect(tavoloV1 && 'unibile' in tavoloV1).toBe(false);
    v1.close();

    const d = await creaDati(nome);
    expect(await d.getVersioneSchema()).toBe(VERSIONE_SCHEMA);
    expect((await d.getSale()).map((s) => s.id)).toEqual(['sala-principale', 'saletta', 'sala-sotterranea']);
    const tavoli = await d.getTavoli();
    expect(tavoli.find((t) => t.id === 't-4')?.unibile).toBe(false);
    expect(tavoli.find((t) => t.id === 't-8')?.unibile).toBe(true);
    const iniziale = (id: string) => TAVOLI_INIZIALI.find((t) => t.id === id)?.sedute;
    expect(tavoli.find((t) => t.id === 't-16')?.sedute).toEqual(iniziale('t-16'));
    expect(tavoli.find((t) => t.id === 't-1')?.sedute).toEqual(iniziale('t-1'));
    // Colori delle sedie (versione 4)
    expect(tavoli.find((t) => t.id === 't-7')?.sedute.every((x) => x.colore === 'nera')).toBe(true);
    expect(tavoli.find((t) => t.id === 't-12')?.sedute.find((x) => x.tipo === 'sedia')?.colore).toBe('verde');
    expect(tavoli.find((t) => t.id === 't-8')?.sedute.find((x) => x.lato === 'sud')).toMatchObject({ colore: 'nera', aggiuntiva: true });
    expect(tavoli.find((t) => t.id === 't-3')?.sedute).toEqual([]);
    const unioni = await d.getUnioni();
    expect(unioni.find((u) => u.id === 'u-4')?.divisibile).toBe(false);
    expect(unioni.find((u) => u.id === 'u-6')?.divisibile).toBe(true);
    expect(await d.getSerata('2026-11-28')).toMatchObject({ doppioTurno: true, salaSottoAperta: false });
    // Soglia: 8 fino alla versione 20, poi 5 (migrazione 21).
    expect(await d.getImpostazioni()).toMatchObject({ sogliaGruppoGrande: 5, seggioloni: 3, tema: 'scuro' });
    d.chiudi();
  });
});

describe('migrazione 5: nuova disposizione della sala principale', () => {
  async function databaseV4(modifica?: (t: Tavolo) => Tavolo) {
    const nome = `test-migrazione5-${Date.now()}-${Math.random()}`;
    const v4 = await openDB<SchemaDb>(nome, 4, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 4);
        // Riporta la sala e i tavoli com'erano nella versione 4.
        void tx.objectStore('sale').put({ ...SALA_PRINCIPALE, ...SALA_V4 } as Sala);
        for (const t of TAVOLI_INIZIALI) {
          const [x, y] = POSIZIONI_V4[t.nome]!;
          let vecchio: Tavolo = { ...t, x, y };
          if (['4', '4b', '5', '5b'].includes(t.nome)) {
            vecchio = { ...vecchio, sedute: [
              { tipo: 'divanetto', lato: 'est', quantita: 1 },
              { tipo: 'sedia', lato: 'ovest', quantita: 2, colore: 'verde' },
            ] };
          }
          void tx.objectStore('tavoli').put(modifica ? modifica(vecchio) : vecchio);
        }
      },
    });
    v4.close();
    return creaDati(nome);
  }

  it('allarga la sala, sposta i tavoli e lascia una sedia al 4 (fino alla versione attuale)', async () => {
    const d = await databaseV4((t) => (t.nome === '12' ? { ...t, x: 100 } : t));
    const sala = (await d.getSale()).find((s) => s.id === 'sala-principale')!;
    expect(sala.larghezza).toBe(SALA_PRINCIPALE.larghezza);
    // Le piante aggiunte dalla 5 le toglie la 7.
    expect(sala.elementi.filter((e) => e.tipo === 'pianta')).toHaveLength(0);
    expect(sala.elementi).toEqual(SALA_PRINCIPALE.elementi);
    const tavoli = await d.getTavoli();
    const t = (nome: string) => tavoli.find((x) => x.nome === nome)!;
    const iniziale = (nome: string) => TAVOLI_INIZIALI.find((x) => x.nome === nome)!;
    expect([t('10').x, t('10').y]).toEqual([iniziale('10').x, iniziale('10').y]);
    // Spostato a mano: resta dov'è.
    expect(t('12').x).toBe(100);
    expect(t('4').sedute.filter((s) => s.tipo === 'sedia').map((s) => s.quantita)).toEqual([1]);
    d.chiudi();
  });

  it('non tocca una sala modificata a mano', async () => {
    const nome = `test-migrazione5b-${Date.now()}`;
    const v4 = await openDB<SchemaDb>(nome, 4, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 4);
        void tx.objectStore('sale').put({ ...SALA_PRINCIPALE, ...SALA_V4, larghezza: 900 } as Sala);
        for (const t of TAVOLI_INIZIALI) {
          const [x, y] = POSIZIONI_V4[t.nome]!;
          void tx.objectStore('tavoli').put({ ...t, x, y });
        }
      },
    });
    v4.close();
    const d = await creaDati(nome);
    const sala = (await d.getSale()).find((s) => s.id === 'sala-principale')!;
    expect(sala.larghezza).toBe(900);
    const dieci = (await d.getTavoli()).find((x) => x.nome === '10')!;
    expect([dieci.x, dieci.y]).toEqual(POSIZIONI_V4['10']);
    d.chiudi();
  });
});

describe('migrazione 6: colonne allineate e più spazio al centro', () => {
  it('aggiunge la colonna accanto al 5 e sposta i tavoli rimasti dove erano nella versione 5', async () => {
    const nome = `test-migrazione6-${Date.now()}`;
    const v5 = await openDB<SchemaDb>(nome, 5, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 5);
        // Disposizione della versione 5: colonne strette, piante, niente colonna accanto al 5.
        const pianta = (id: string, x: number, y: number) =>
          ({ id, tipo: 'pianta', x, y, larghezza: 50, altezza: 50 }) as const;
        const elementiV5 = [
          ...SALA_PRINCIPALE.elementi
            .filter((e) => e.id !== 'el-col-d3')
            .map((e) => ({ ...e, ...COLONNE_V6[e.id], ...ELEMENTI_V5_CAMBIATI[e.id] })),
          pianta('el-pianta-s1', 68, 695),
          pianta('el-pianta-s2', 68, 1210),
          pianta('el-pianta-d1', 882, 200),
          pianta('el-pianta-d2', 882, 715),
        ];
        void tx.objectStore('sale').put({ ...SALA_PRINCIPALE, elementi: elementiV5 });
        for (const t of TAVOLI_INIZIALI) {
          const v = POSIZIONI_V5[t.nome];
          // L'8 era stato spostato a mano: non va toccato.
          const pos = t.nome === '8' ? { x: 500, y: 500 } : v ? { x: v[0], y: v[1] } : {};
          void tx.objectStore('tavoli').put({ ...t, ...pos });
        }
      },
    });
    v5.close();
    const d = await creaDati(nome);
    const sala = (await d.getSale()).find((s) => s.id === 'sala-principale')!;
    const colonne = sala.elementi.filter((e) => e.tipo === 'colonna');
    const sx = colonne.filter((c) => c.x === 0).map((c) => c.y).sort((a, b) => a - b);
    const dx = colonne.filter((c) => c.x > 0).map((c) => c.y).sort((a, b) => a - b);
    // Le colonne di sinistra hanno una colonna di fronte, alla stessa altezza.
    for (const y of sx) expect(dx).toContain(y);
    const tavoli = await d.getTavoli();
    const t = (n: string) => tavoli.find((x) => x.nome === n)!;
    expect(t('5b').y).toBe(TAVOLI_INIZIALI.find((x) => x.nome === '5b')!.y);
    expect([t('8').x, t('8').y]).toEqual([500, 500]);
    d.chiudi();
  });
});

describe('migrazione 7: sedie senza braccioli, colonne, niente piante', () => {
  it('aggiorna sedie e colonne rimaste come nella versione 6', async () => {
    const nome = `test-migrazione7-${Date.now()}`;
    const v6 = await openDB<SchemaDb>(nome, 6, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 6);
        const elementiV6 = [
          ...SALA_PRINCIPALE.elementi.map((e) => ({ ...e, ...COLONNE_V6[e.id] })),
          { id: 'el-pianta-s1', tipo: 'pianta' as const, x: 68, y: 695, larghezza: 50, altezza: 50 },
        ];
        void tx.objectStore('sale').put({ ...SALA_PRINCIPALE, elementi: elementiV6 });
        for (const t of TAVOLI_INIZIALI) {
          const x = X_TAVOLI_MURO_V6[t.nome] ?? t.x;
          // Nella versione 6 non c'erano sedie senza braccioli né la sedia sul lato corto del 5.
          const sedute = t.sedute
            .filter((s) => !(t.nome === '5' && s.lato === 'nord'))
            .map(({ senzaBraccioli: _s, ...resto }) => resto);
          // Il 16 è stato spostato a mano.
          void tx.objectStore('tavoli').put({ ...t, x: t.nome === '16' ? 120 : x, sedute });
        }
      },
    });
    v6.close();
    const d = await creaDati(nome);
    const sala = (await d.getSale()).find((s) => s.id === 'sala-principale')!;
    expect(sala.elementi).toEqual(SALA_PRINCIPALE.elementi);
    const tavoli = await d.getTavoli();
    const t = (n: string) => tavoli.find((x) => x.nome === n)!;
    const iniziale = (n: string) => TAVOLI_INIZIALI.find((x) => x.nome === n)!;
    for (const n of ['1', '5', '6', '13', '15']) expect(t(n).sedute, n).toEqual(iniziale(n).sedute);
    expect(t('11').x).toBe(iniziale('11').x);
    expect(t('16').x).toBe(120);
    d.chiudi();
  });
});

describe('migrazione 8: saletta', () => {
  it('aggiunge la saletta con i tavoli 18–21 dopo la sala principale, senza toccare gli altri tavoli', async () => {
    const nome = `test-migrazione8-${Date.now()}`;
    const v7 = await openDB<SchemaDb>(nome, 7, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 7);
        // Un tavolo aggiunto a mano nella sala sotterranea, con lo stesso nome di uno della saletta.
        void tx.objectStore('tavoli').put({ ...TAVOLI_INIZIALI[0]!, id: 'mio-18', nome: '18', salaId: 'sala-sotterranea' });
      },
    });
    v7.close();
    const d = await creaDati(nome);
    const sale = await d.getSale();
    expect(sale.map((s) => s.id)).toEqual(['sala-principale', 'saletta', 'sala-sotterranea']);
    expect(sale.find((s) => s.id === 'saletta')).toEqual(SALETTA);
    const tavoli = await d.getTavoli('saletta');
    expect(tavoli.map((t) => t.nome)).toEqual(['18', '19', '20', '21']);
    expect(tavoli).toEqual(TAVOLI_SALETTA);
    expect((await d.getTavoli()).some((t) => t.id === 'mio-18')).toBe(true);
    d.chiudi();
  });
});

describe('migrazioni 9 e 10: tavoli della saletta', () => {
  it('tengono il centro dei tavoli 90×70 (anche ruotati a mano) e lasciano le sedie sui lati corti', async () => {
    const nome = `test-migrazione9-${Date.now()}`;
    const v8 = await openDB<SchemaDb>(nome, 8, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 8);
        const nordSud: Seduta[] = [
          { tipo: 'sedia', lato: 'nord', quantita: 1, colore: 'nera' },
          { tipo: 'sedia', lato: 'sud', quantita: 1, colore: 'nera' },
        ];
        const v8Tavolo = (id: string, x: number, y: number, rotazione: 0 | 90) =>
          void tx.objectStore('tavoli').put({ ...TAVOLI_SALETTA.find((t) => t.id === id)!, x, y, larghezza: 90, altezza: 70, rotazione, sedute: nordSud });
        v8Tavolo('t-saletta-19', 345, 130, 90);
        v8Tavolo('t-saletta-21', 35, 295, 0);
      },
    });
    v8.close();
    const d = await creaDati(nome);
    const t = (n: string) => d.getTavoli('saletta').then((l) => l.find((x) => x.nome === n)!);
    // Il 19 era ruotato a mano (sedie a sinistra e a destra): il centro resta, il tavolo diventa 90×70 senza rotazione.
    // Poi la migrazione 14 lo porta dove dice lo schizzo della saletta.
    expect(await t('19')).toMatchObject({ x: 340, y: 190, larghezza: 90, altezza: 70, rotazione: 0 });
    expect((await t('19')).sedute.map((s) => s.lato)).toEqual(['ovest', 'est']);
    // Rimasto com'era: la migrazione 11 lo gira come ha deciso il titolare.
    expect(await t('21')).toMatchObject({ x: 0, y: 400, larghezza: 90, altezza: 70, rotazione: 90 });
    expect((await t('21')).sedute.map((s) => s.lato)).toEqual(['ovest', 'est']);
    d.chiudi();
  });
});

describe('migrazione 10: tavoli della saletta girati', () => {
  it('gira i tavoli 70×90 attorno al centro e non tocca quelli cambiati a mano', async () => {
    const nome = `test-migrazione10-${Date.now()}`;
    const v9 = await openDB<SchemaDb>(nome, 9, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 9);
        const v9Tavolo = (id: string, x: number, y: number, rotazione: 0 | 90) =>
          void tx.objectStore('tavoli').put({ ...TAVOLI_SALETTA.find((t) => t.id === id)!, x, y, larghezza: 70, altezza: 90, rotazione });
        v9Tavolo('t-saletta-18', 360, 320, 0);
        v9Tavolo('t-saletta-20', 205, 15, 90);
      },
    });
    v9.close();
    const d = await creaDati(nome);
    const t = (n: string) => d.getTavoli('saletta').then((l) => l.find((x) => x.nome === n)!);
    expect(await t('18')).toMatchObject({ x: 340, y: 400, larghezza: 90, altezza: 70 });
    expect(await t('20')).toMatchObject({ x: 205, y: 15, larghezza: 70, altezza: 90, rotazione: 90 });
    d.chiudi();
  });
});

describe('migrazione 12: sala tavoloni', () => {
  it('rinomina la sala sotterranea, la disegna se era vuota, aggiunge i tavoli 41–46 e tiene quelli fatti a mano', async () => {
    const nome = `test-migrazione12-${Date.now()}`;
    const v11 = await openDB<SchemaDb>(nome, 11, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 11);
        void tx.objectStore('tavoli').put({ ...TAVOLI_INIZIALI[0]!, id: 'mio-17', nome: '17', salaId: 'sala-sotterranea' });
        void tx.objectStore('sale').put({ ...SALA_PRINCIPALE, elementi: SALA_PRINCIPALE.elementi.map((e) => (e.id === 'el-scale' ? { ...e, etichetta: 'Scale – sala sotterranea' } : e)) });
      },
    });
    v11.close();
    const d = await creaDati(nome);
    const sale = await d.getSale();
    const tavoloni = sale.find((s) => s.id === 'sala-sotterranea')!;
    expect(tavoloni).toMatchObject({ nome: 'Sala tavoloni', unioniLibere: true, larghezza: SALA_TAVOLONI.larghezza, elementi: SALA_TAVOLONI.elementi });
    expect(sale.find((s) => s.id === 'sala-principale')!.elementi.find((e) => e.id === 'el-scale')?.etichetta).toBe('Scale – sala tavoloni');
    const tavoli = await d.getTavoli('sala-sotterranea');
    expect(tavoli.filter((t) => t.id.startsWith('t-tavoloni-'))).toEqual(TAVOLI_TAVOLONI);
    expect(tavoli.some((t) => t.id === 'mio-17')).toBe(true);
    d.chiudi();
  });
});

describe('migrazione 13: sala tavoloni sistemata', () => {
  it('sposta le scale, aggiunge le colonne e rinumera i tavoli dalle scale, fila per fila da sinistra a destra', async () => {
    const nome = `test-migrazione13-${Date.now()}`;
    // Disposizione della versione 12 spostata a mano dall'utente, con i vecchi numeri.
    const spostati: Record<string, [number, number, 0 | 90 | 180 | 270]> = {
      '41': [0, 155, 90], '42': [495, 155, 90], '43': [225, 725, 270], '44': [460, 730, 90], '45': [415, 450, 180], '46': [295, 110, 90],
    };
    const v12 = await openDB<SchemaDb>(nome, 12, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 12);
        const piccoli = ['45', '46'];
        for (const [n, [x, y, rotazione]] of Object.entries(spostati)) {
          const base = TAVOLI_TAVOLONI.find((t) => (piccoli.includes(n) ? t.postiMax === 6 : t.postiMax === 8))!;
          void tx.objectStore('tavoli').put({ ...base, id: `t-tavoloni-${n}`, nome: n, x, y, rotazione, ordine: 200 + Number(n) - 41 });
        }
        void tx.objectStore('sale').put({ ...SALA_TAVOLONI, elementi: [{ id: 'el-tavoloni-scale', tipo: 'passaggio', x: 560, y: 990, larghezza: 120, altezza: 20, etichetta: 'Scale' }] });
      },
    });
    v12.close();
    const d = await creaDati(nome);
    const sala = (await d.getSale()).find((s) => s.id === 'sala-sotterranea')!;
    expect(sala.elementi.find((e) => e.id === 'el-tavoloni-scale')).toMatchObject({ x: 0, y: 880 });
    expect(sala.elementi.filter((e) => e.tipo === 'colonna')).toHaveLength(2);
    // Dopo la 13 (numeri dalle scale) la 22 mette i numeri giusti: 41 in fondo a sinistra, poi 42 e 43; il 44 in
    // mezzo; vicino alle scale il 45 a destra e il 46 a sinistra. Ogni id segue il suo numero. La 26 mette il
    // piccolo in fondo a destra (43) e il grande in mezzo (44).
    const nomi = Object.fromEntries((await d.getTavoli('sala-sotterranea')).map((t) => [`${t.x},${t.y}`, t.nome]));
    expect(nomi).toEqual({ '0,155': '41', '295,110': '42', '530,110': '43', '380,450': '44', '460,730': '45', '225,725': '46' });
    for (const t of await d.getTavoli('sala-sotterranea')) expect(t.id).toBe(`t-tavoloni-${t.nome}`);
    d.chiudi();
  });
});

describe('migrazione 14: saletta ad arco', () => {
  it('cambia la forma e sposta solo i tavoli rimasti come nella versione 11', async () => {
    const nome = `test-migrazione14-${Date.now()}`;
    const v13 = await openDB<SchemaDb>(nome, 13, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 13);
        void tx.objectStore('sale').put({ ...SALETTA, forma: 'ovale', larghezza: 480, altezza: 520, elementi: [] });
        const posti: Record<string, [number, number, 0 | 90]> = { '18': [350, 330, 0], '19': [345, 130, 0], '20': [100, 100, 0], '21': [25, 290, 90] };
        for (const t of TAVOLI_SALETTA) {
          const [x, y, rotazione] = posti[t.nome]!;
          void tx.objectStore('tavoli').put({ ...t, x, y, rotazione });
        }
      },
    });
    v13.close();
    const d = await creaDati(nome);
    expect((await d.getSale()).find((s) => s.id === 'saletta')).toMatchObject({ forma: 'arco', larghezza: SALETTA.larghezza, elementi: SALETTA.elementi });
    const tavoli = await d.getTavoli('saletta');
    const t = (n: string) => tavoli.find((x) => x.nome === n)!;
    const standard = (n: string) => TAVOLI_SALETTA.find((x) => x.nome === n)!;
    for (const n of ['18', '19', '21']) expect(t(n), n).toEqual(standard(n));
    // Il 20 era stato spostato a mano: resta dov'è.
    expect(t('20')).toMatchObject({ x: 100, y: 100 });
    d.chiudi();
  });
});

describe('migrazione 17: sedie del 15 e del 16', () => {
  it('scambia i braccioli solo se le sedie sono ancora quelle della versione 7', async () => {
    const nome = `test-migrazione17-${Date.now()}`;
    const v16 = await openDB<SchemaDb>(nome, 16, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 16);
        const t = (n: string) => TAVOLI_INIZIALI.find((x) => x.nome === n)!;
        // Come nella versione 7: al 15 la sedia senza braccioli, al 16 entrambe con.
        void tx.objectStore('tavoli').put({ ...t('15'), sedute: t('15').sedute.map((x) => (x.tipo === 'sedia' ? { ...x, senzaBraccioli: true } : x)) });
        void tx.objectStore('tavoli').put({ ...t('16'), sedute: t('16').sedute.map(({ senzaBraccioli: _s, ...x }) => x) });
      },
    });
    v16.close();
    const d = await creaDati(nome);
    const tavoli = await d.getTavoli();
    const iniziale = (n: string) => TAVOLI_INIZIALI.find((x) => x.nome === n)!;
    expect(tavoli.find((x) => x.nome === '15')!.sedute).toEqual(iniziale('15').sedute);
    expect(tavoli.find((x) => x.nome === '16')!.sedute).toEqual(iniziale('16').sedute);
    d.chiudi();
  });
});

describe('migrazione 18: colonna centrale distanziata', () => {
  it('sposta solo i tavoli centrali rimasti al loro posto', async () => {
    const nome = `test-migrazione18-${Date.now()}`;
    const v17 = await openDB<SchemaDb>(nome, 17, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 17);
        const vecchie: Record<string, number> = { '10': 250, '9': 420, '8': 590, '7': 760, '7b': 830, '6': 1000, '6b': 1070 };
        for (const t of TAVOLI_INIZIALI.filter((x) => x.nome in vecchie)) {
          // Il 9 era stato spostato a mano.
          void tx.objectStore('tavoli').put({ ...t, y: t.nome === '9' ? 400 : vecchie[t.nome]! });
        }
      },
    });
    v17.close();
    const d = await creaDati(nome);
    const tavoli = await d.getTavoli('sala-principale');
    const y = (n: string) => tavoli.find((x) => x.nome === n)!.y;
    for (const n of ['10', '8', '7', '7b', '6', '6b']) expect(y(n), n).toBe(TAVOLI_INIZIALI.find((x) => x.nome === n)!.y);
    expect(y('9')).toBe(400);
    d.chiudi();
  });
});

describe('migrazione 22: numeri giusti della sala tavoloni', () => {
  it('cambia numero e id insieme: prenotazioni, unioni e disposizioni restano sullo stesso tavolo vero', async () => {
    const nome = `test-migrazione22-${Date.now()}`;
    const v21 = await openDB<SchemaDb>(nome, 21, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 21);
        // Ferrara al vecchio 44 (in fondo a sinistra), Bianchi sul vecchio 43 + 45.
        const base = { data: '2026-12-05', ora: '20:00', turno: 1 as const, stato: 'in_attesa' as const, creataIl: '', modificataIl: '' };
        void tx.objectStore('prenotazioni').put({ ...base, id: 'p-ferrara', nome: 'Ferrara', persone: 6, tavoliIds: ['t-tavoloni-44'] });
        void tx.objectStore('prenotazioni').put({ ...base, id: 'p-bianchi', nome: 'Bianchi', persone: 10, tavoliIds: ['t-tavoloni-43', 't-tavoloni-45'] });
        void tx.objectStore('prenotazioni').put({ ...base, id: 'p-sopra', nome: 'Sopra', persone: 2, tavoliIds: ['t-1'] });
        void tx.objectStore('unioni').put({ id: 'u-giu', nome: '41 + 42', tipo: 'frequente', tavoliIds: ['t-tavoloni-41', 't-tavoloni-42'], postiIdeali: 14, postiMax: 14, divisibile: false });
      },
    });
    v21.close();
    const d = await creaDati(nome);
    const giu = await d.getTavoli('sala-sotterranea');
    expect(giu.find((t) => t.nome === '41')).toMatchObject({ id: 't-tavoloni-41', x: 0, y: 155, postiMax: 8, ordine: 200 });
    expect(giu.find((t) => t.nome === '44')).toMatchObject({ id: 't-tavoloni-44', x: 380, y: 450, postiMax: 8 });
    expect([...giu].sort((a, b) => a.ordine - b.ordine)).toEqual(TAVOLI_TAVOLONI);
    const pren = Object.fromEntries((await d.getPrenotazioni('2026-12-05')).map((p) => [p.id, p.tavoliIds]));
    expect(pren['p-ferrara']).toEqual(['t-tavoloni-41']);
    expect(pren['p-bianchi']).toEqual(['t-tavoloni-44', 't-tavoloni-42']);
    expect(pren['p-sopra']).toEqual(['t-1']);
    expect((await d.getUnioni()).find((u) => u.id === 'u-giu')?.tavoliIds).toEqual(['t-tavoloni-46', 't-tavoloni-45']);
    d.chiudi();
  });
});

describe('migrazione 26: 43 piccolo in fondo a destra, 44 grande in mezzo', () => {
  const versione25 = async (nome: string, cambia?: (t: Tavolo) => Tavolo) => {
    const v25 = await openDB<SchemaDb>(nome, 25, {
      upgrade(db, vecchia, _nuova, tx) {
        applicaMigrazioni(db, tx, vecchia, 25);
      },
    });
    if (cambia) await v25.put('tavoli', cambia((await v25.get('tavoli', 't-tavoloni-44'))!));
    v25.close();
  };

  it('scambia il piccolo e il grande se sono ancora al loro posto, tenendo i numeri del posto', async () => {
    const nome = `test-migrazione26-${Date.now()}`;
    await versione25(nome);
    const d = await creaDati(nome);
    const giu = await d.getTavoli('sala-sotterranea');
    expect(giu.find((t) => t.id === 't-tavoloni-43')).toMatchObject({ nome: '43', x: 530, y: 110, postiMax: 6 });
    expect(giu.find((t) => t.id === 't-tavoloni-44')).toMatchObject({ nome: '44', x: 380, y: 450, postiMax: 8 });
    expect([...giu].sort((a, b) => a.ordine - b.ordine)).toEqual(TAVOLI_TAVOLONI);
    d.chiudi();
  });

  it('non tocca i tavoli spostati a mano', async () => {
    const nome = `test-migrazione26-mano-${Date.now()}`;
    await versione25(nome, (t) => ({ ...t, x: 300 }));
    const d = await creaDati(nome);
    const giu = await d.getTavoli('sala-sotterranea');
    expect(giu.find((t) => t.id === 't-tavoloni-44')).toMatchObject({ x: 300, y: 450, postiMax: 6 });
    expect(giu.find((t) => t.id === 't-tavoloni-43')).toMatchObject({ x: 495, y: 155, postiMax: 8 });
    d.chiudi();
  });
});
