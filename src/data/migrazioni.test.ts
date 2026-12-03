import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { IMPOSTAZIONI_INIZIALI, SALA_PRINCIPALE, TAVOLI_INIZIALI } from './datiIniziali';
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
    expect((await d.getSale()).map((s) => s.id)).toEqual(['sala-principale', 'sala-sotterranea']);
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
    expect(await d.getImpostazioni()).toMatchObject({ sogliaGruppoGrande: 8, seggioloni: 3, tema: 'scuro' });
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
