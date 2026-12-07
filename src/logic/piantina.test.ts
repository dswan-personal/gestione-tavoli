import { describe, expect, it } from 'vitest';
import { TAVOLI_INIZIALI, TAVOLI_TAVOLONI } from '../data/datiIniziali';
import type { Tavolo, Unione } from '../data/tipi';
import { accostaGruppi, accostaTavoli, accostati, ingombro, tavoliDaSpostareInsieme } from './piantina';

const t = (nome: string) => TAVOLI_INIZIALI.find((x) => x.nome === nome)!;
const applica = (tavoli: Tavolo[]) => {
  const sp = accostaTavoli(tavoli);
  return tavoli.map((x) => ({ ...x, ...sp.find((s) => s.id === x.id) }));
};

describe('accostare i tavoli da unire', () => {
  it('10, 9 e 8 in colonna: il 9 resta fermo, il 10 e l\'8 gli si attaccano sopra e sotto', () => {
    const [d, n, o] = applica([t('10'), t('9'), t('8')]);
    expect(n).toMatchObject({ x: t('9').x, y: t('9').y });
    expect(d!.y + d!.altezza).toBe(n!.y);
    expect(n!.y + n!.altezza).toBe(o!.y);
    expect(new Set([d!.x, n!.x, o!.x]).size).toBe(1);
    expect(accostati([d!, n!, o!])).toBe(true);
    expect(accostati([t('10'), t('9'), t('8')])).toBe(false);
  });

  it('i tavoli già accostati non si muovono (5 e 5b)', () => {
    expect(accostaTavoli([t('5'), t('5b')])).toEqual([]);
    expect(accostati([t('5'), t('5b')])).toBe(true);
  });

  it('tavoli ruotati: si accostano per il loro ingombro vero', () => {
    const big = TAVOLI_TAVOLONI.filter((x) => x.nome === '45' || x.nome === '46');
    const mossi = applica(big);
    const [a, b] = mossi.map(ingombro).sort((p, q) => p.x - q.x);
    // 45 e 46 sono affiancati (girati per lungo): si toccano di fianco, alla stessa altezza.
    expect(a!.x + a!.larghezza).toBe(b!.x);
    expect(a!.y).toBe(b!.y);
    expect(accostati(mossi)).toBe(true);
  });
});

describe("spostare i tavoli uniti nell'editor", () => {
  const unione = (ids: string[], tipo: Unione['tipo'] = 'frequente'): Unione => ({
    id: `u-${ids.join('-')}`, nome: '', tipo, tavoliIds: ids, postiMax: 0, postiIdeali: 0, divisibile: true,
  });

  it('i tavoli uniti e attaccati si spostano insieme, anche a catena', () => {
    const [d, n, o] = applica([t('10'), t('9'), t('8')]);
    const tavoli = [d!, n!, o!, t('7')];
    const unioni = [unione([d!.id, n!.id]), unione([n!.id, o!.id])];
    expect(tavoliDaSpostareInsieme(d!.id, tavoli, unioni).sort()).toEqual([d!.id, n!.id, o!.id].sort());
    expect(tavoliDaSpostareInsieme(t('7').id, tavoli, unioni)).toEqual([t('7').id]);
  });

  it("un'unione con i tavoli lontani non li trascina; un doppio sì", () => {
    const tavoli = [t('10'), t('9'), t('5'), t('5b')];
    expect(tavoliDaSpostareInsieme(t('10').id, tavoli, [unione([t('10').id, t('9').id])])).toEqual([t('10').id]);
    const doppio = unione([t('5').id, t('5b').id], 'standard');
    expect(tavoliDaSpostareInsieme(t('5b').id, tavoli, [doppio]).sort()).toEqual([t('5').id, t('5b').id].sort());
  });
});

describe('accostare gruppi di tavoli', () => {
  it('due tavoli vicini vengono attaccati', () => {
    const r = accostaGruppi(TAVOLI_INIZIALI, [{ ids: [t('10').id, t('9').id] }]);
    expect(r.attaccati.has(0)).toBe(true);
    expect(r.posizioni.size).toBeGreaterThan(0);
  });

  it('un gruppo il cui blocco finirebbe sopra un terzo tavolo non viene attaccato', () => {
    // Tre tavoli in fila su una riga: A e C sono lontani; attaccandoli il blocco copre B.
    const base = t('9');
    const larg = base.larghezza;
    const A = { ...base, id: 'a', x: 0, y: 0 };
    const B = { ...base, id: 'b', x: larg * 1.5, y: 0 };
    const C = { ...base, id: 'c', x: larg * 4, y: 0 };
    const r = accostaGruppi([A, B, C], [{ ids: ['a', 'c'] }]);
    expect(r.attaccati.has(0)).toBe(false);
    expect(r.posizioni.size).toBe(0);
  });

  it('un gruppo con un solo tavolo non viene toccato', () => {
    const r = accostaGruppi(TAVOLI_INIZIALI, [{ ids: [t('10').id] }]);
    expect(r.attaccati.size).toBe(0);
    expect(r.posizioni.size).toBe(0);
  });
});
