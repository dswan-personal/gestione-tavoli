import { describe, expect, it } from 'vitest';
import { TAVOLI_INIZIALI, TAVOLI_TAVOLONI } from '../data/datiIniziali';
import type { Tavolo } from '../data/tipi';
import { accostaTavoli, accostati, ingombro } from './piantina';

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
    const big = TAVOLI_TAVOLONI.filter((x) => x.nome === '41' || x.nome === '42');
    const mossi = applica(big);
    const [a, b] = mossi.map(ingombro).sort((p, q) => p.x - q.x);
    // 41 e 42 sono affiancati (girati per lungo): si toccano di fianco, alla stessa altezza.
    expect(a!.x + a!.larghezza).toBe(b!.x);
    expect(a!.y).toBe(b!.y);
    expect(accostati(mossi)).toBe(true);
  });
});
