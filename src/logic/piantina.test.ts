import { describe, expect, it } from 'vitest';
import { TAVOLI_INIZIALI, TAVOLI_TAVOLONI } from '../data/datiIniziali';
import type { Tavolo, Unione } from '../data/tipi';
import { accostaGruppi, accostaTavoli, accostati, contorno, ingombro, modoUnione, riattacca, ruotaBlocco, siSovrappongono, tavoliDaSpostareInsieme } from './piantina';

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

describe('ruotare insieme i tavoli uniti', () => {
  const sala = { larghezza: 1000, altezza: 1000 };
  const tavolo = (id: string, x: number, y: number, larghezza: number, altezza: number, rotazione: Tavolo['rotazione'] = 0): Tavolo => ({
    ...t('9'),
    id,
    nome: id,
    x,
    y,
    larghezza,
    altezza,
    rotazione,
  });
  const ruotati = (tavoli: Tavolo[]) => {
    const r = ruotaBlocco(tavoli, sala);
    return tavoli.map((v) => ({ ...v, ...r.find((x) => x.id === v.id)! }));
  };

  it('un tavolo solo gira sul posto', () => {
    const a = tavolo('a', 100, 100, 200, 90);
    expect(ruotaBlocco([a], sala)).toEqual([{ id: 'a', x: 100, y: 100, rotazione: 90 }]);
  });

  it('due tavoli in fila diventano una colonna, sempre attaccati e con lo stesso centro', () => {
    const a = tavolo('a', 300, 400, 200, 90);
    const b = tavolo('b', 500, 400, 200, 90);
    const prima = contorno([a, b].map(ingombro));
    const dopo = ruotati([a, b]);
    expect(dopo.map((v) => v.rotazione)).toEqual([90, 90]);
    const r = dopo.map(ingombro);
    expect(accostati(dopo)).toBe(true);
    expect(siSovrappongono(r[0]!, r[1]!)).toBe(false);
    const c = contorno(r);
    expect(c.larghezza).toBe(prima.altezza);
    expect(c.altezza).toBe(prima.larghezza);
    expect(c.x + c.larghezza / 2).toBe(prima.x + prima.larghezza / 2);
    expect(c.y + c.altezza / 2).toBe(prima.y + prima.altezza / 2);
    // In senso orario il primo della fila (a sinistra) finisce in alto.
    expect(r[0]!.y).toBeLessThan(r[1]!.y);
  });

  it('quattro rotazioni riportano il blocco com’era', () => {
    let blocco = [tavolo('a', 300, 400, 200, 90), tavolo('b', 300, 490, 200, 90), tavolo('c', 500, 400, 130, 90)];
    const inizio = blocco.map(({ id, x, y, rotazione }) => ({ id, x, y, rotazione }));
    for (let i = 0; i < 4; i++) blocco = ruotati(blocco);
    expect(blocco.map(({ id, x, y, rotazione }) => ({ id, x, y, rotazione }))).toEqual(inizio);
  });

  it('il blocco girato resta dentro la sala', () => {
    const a = tavolo('a', 0, 0, 200, 90);
    const b = tavolo('b', 200, 0, 200, 90);
    for (const r of ruotati([a, b]).map(ingombro)) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
    }
  });
});


describe('riattaccare i tavoli uniti dal lato corto o dal lato lungo', () => {
  const sala = { larghezza: 1000, altezza: 800 };
  const tav = (id: string, x: number, y: number, rotazione: Tavolo['rotazione'] = 0): Tavolo =>
    ({ ...TAVOLI_TAVOLONI[0]!, id, nome: id, x, y, larghezza: 180, altezza: 80, rotazione }) as Tavolo;
  const applicaR = (ts: Tavolo[], modo: 'per-lungo' | 'quadrato') => {
    const r = riattacca(ts, modo, sala)!;
    return ts.map((x) => ({ ...x, ...r.find((n) => n.id === x.id) }));
  };

  it('due tavoli uno dopo l\'altro diventano affiancati sul lato lungo, e tornano come prima', () => {
    const prima = [tav('a', 100, 300), tav('b', 280, 300)];
    expect(modoUnione(prima)).toBe('per-lungo');
    const affiancati = applicaR(prima, 'quadrato');
    expect(modoUnione(affiancati)).toBe('quadrato');
    expect(accostati(affiancati)).toBe(true);
    expect(affiancati.every((x) => x.rotazione === 0)).toBe(true);
    const ancora = applicaR(affiancati, 'per-lungo');
    expect(modoUnione(ancora)).toBe('per-lungo');
    expect(accostati(ancora)).toBe(true);
  });

  it('mai mezzo e mezzo: un tavolo girato si mette nel verso degli altri', () => {
    const misti = [tav('a', 100, 300), tav('b', 280, 300), tav('c', 460, 250, 90)];
    expect(modoUnione(misti)).toBeUndefined();
    const dopo = applicaR(misti, 'per-lungo');
    expect(new Set(dopo.map((x) => x.rotazione % 180)).size).toBe(1);
    expect(modoUnione(dopo)).toBe('per-lungo');
    expect(accostati(dopo)).toBe(true);
  });

  it('il blocco resta dentro la sala', () => {
    const r = applicaR([tav('a', 0, 0), tav('b', 180, 0)], 'quadrato').map(ingombro);
    expect(Math.min(...r.map((x) => x.x))).toBeGreaterThanOrEqual(0);
    expect(Math.min(...r.map((x) => x.y))).toBeGreaterThanOrEqual(0);
  });

  it('tavoli quadrati: niente da cambiare', () => {
    const q = (id: string, x: number) => ({ ...tav(id, x, 0), larghezza: 80, altezza: 80 }) as Tavolo;
    expect(riattacca([q('a', 0), q('b', 80)], 'quadrato', sala)).toBeUndefined();
  });
});
