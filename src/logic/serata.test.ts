import { describe, expect, it } from 'vitest';
import { TAVOLI_INIZIALI, UNIONI_INIZIALI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import { minutiRitardo, oraArrotondata, oraAttuale, riepilogoSerata } from './serata';

let n = 0;
function pren(tavoli: string[], over: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: `p${n++}`,
    data: '2026-12-05',
    ora: '20:00',
    nome: 'X',
    persone: 2,
    tavoliIds: tavoli.map((t) => `t-${t}`),
    turno: 1,
    stato: 'in_attesa',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

describe('riepilogo della serata', () => {
  it('sala vuota: 16 tavoli come li contano i camerieri', () => {
    const r = riepilogoSerata([], 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r.tavoliTotali).toBe(16);
    expect(r.tavoliLiberi).toBe(16);
    expect(r.personeAttese).toBe(0);
  });

  it('conta persone e tavoli per stato e turno', () => {
    const lista = [
      pren(['2'], { persone: 2 }),
      pren(['6', '6b'], { persone: 6, stato: 'arrivato' }),
      pren(['8'], { persone: 3, stato: 'non_presentato' }),
      pren(['9'], { persone: 3, stato: 'cancellata' }),
      pren(['1'], { persone: 2, turno: 2 }),
      pren([], { persone: 4 }),
    ];
    const r = riepilogoSerata(lista, 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r).toMatchObject({
      personeAttese: 6,
      personeArrivate: 6,
      prenotazioniDaArrivare: 2,
      prenotazioniArrivate: 1,
      nonPresentati: 1,
      daAssegnare: 1,
      tavoliLiberi: 14,
    });
  });

  it('un doppio diviso conta come due tavoli', () => {
    const r = riepilogoSerata([pren(['7'])], 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r.tavoliTotali).toBe(17);
    expect(r.tavoliLiberi).toBe(16);
  });

  it('ignora i tavoli disattivati', () => {
    const tavoli = TAVOLI_INIZIALI.map((t) => (t.nome === '12' ? { ...t, attivo: false } : t));
    expect(riepilogoSerata([], 1, tavoli, UNIONI_INIZIALI).tavoliTotali).toBe(15);
  });
});

describe('ritardi e orari', () => {
  it('in ritardo solo se in attesa e oltre 15 minuti, anche dopo mezzanotte', () => {
    expect(minutiRitardo(pren([], { ora: '20:00' }), '20:15')).toBe(0);
    expect(minutiRitardo(pren([], { ora: '20:00' }), '20:20')).toBe(20);
    expect(minutiRitardo(pren([], { ora: '20:00', stato: 'arrivato' }), '21:00')).toBe(0);
    expect(minutiRitardo(pren([], { ora: '23:50' }), '00:10')).toBe(20);
  });

  it('formatta l\'ora attuale e la arrotonda ai 5 minuti', () => {
    expect(oraAttuale(new Date(2026, 11, 5, 9, 7))).toBe('09:07');
    expect(oraArrotondata(new Date(2026, 11, 5, 20, 33))).toBe('20:35');
    expect(oraArrotondata(new Date(2026, 11, 5, 23, 58))).toBe('00:00');
  });
});
