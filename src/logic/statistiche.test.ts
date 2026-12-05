import { describe, expect, it } from 'vitest';
import { TAVOLI_INIZIALI, UNIONI_INIZIALI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import {
  intervalloPeriodo,
  riassuntoPerGiorno,
  settimaneDelMese,
  spostaMese,
  ultimoDelMese,
} from './calendario';
import { calcolaStatistiche } from './statistiche';

let n = 0;
function pren(over: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: `p${n++}`,
    data: '2026-12-05', // sabato
    ora: '20:00',
    nome: 'X',
    persone: 2,
    tavoliIds: [],
    turno: 1,
    stato: 'arrivato',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

describe('calendario', () => {
  it('dicembre 2026: inizia di martedì, 5 settimane da lunedì', () => {
    const s = settimaneDelMese(2026, 12);
    expect(s).toHaveLength(5);
    expect(s[0]![0]).toEqual({ data: '2026-11-30', giorno: 30, delMese: false });
    expect(s[0]![1]).toEqual({ data: '2026-12-01', giorno: 1, delMese: true });
    expect(s[4]![3]).toEqual({ data: '2026-12-31', giorno: 31, delMese: true });
  });

  it('febbraio 2027 inizia di lunedì: 4 settimane esatte', () => {
    const s = settimaneDelMese(2027, 2);
    expect(s).toHaveLength(4);
    expect(s[0]![0]!.data).toBe('2027-02-01');
  });

  it('mesi e periodi', () => {
    expect(spostaMese(2026, 12, 1)).toEqual({ anno: 2027, mese: 1 });
    expect(spostaMese(2026, 1, -1)).toEqual({ anno: 2025, mese: 12 });
    expect(ultimoDelMese(2028, 2)).toBe('2028-02-29');
    const oggi = new Date(2026, 11, 1);
    expect(intervalloPeriodo('mese', oggi)).toEqual({ da: '2026-12-01', a: '2026-12-31' });
    expect(intervalloPeriodo('mese-precedente', oggi)).toEqual({ da: '2026-11-01', a: '2026-11-30' });
    expect(intervalloPeriodo('ultimi-30', oggi)).toEqual({ da: '2026-11-02', a: '2026-12-01' });
    expect(intervalloPeriodo('anno', oggi)).toEqual({ da: '2026-01-01', a: '2026-12-31' });
  });

  it('riassunto per giorno senza le cancellate', () => {
    const m = riassuntoPerGiorno([pren({ persone: 4 }), pren({ persone: 2 }), pren({ stato: 'cancellata' }), pren({ data: '2026-12-06' })]);
    expect(m.get('2026-12-05')).toEqual({ prenotazioni: 2, persone: 6 });
    expect(m.get('2026-12-06')).toEqual({ prenotazioni: 1, persone: 2 });
  });
});

describe('statistiche', () => {
  it('nessuna prenotazione: tutto a zero', () => {
    const s = calcolaStatistiche([], TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(s).toMatchObject({ prenotazioni: 0, persone: 0, mediaPersone: 0, percentualeNonPresentati: 0 });
    expect(s.perGiornoSettimana).toHaveLength(7);
  });

  it('totali, medie, non presentati, giorni, gruppi, orari e tavoli', () => {
    const lista = [
      pren({ persone: 4, tavoliIds: ['t-4', 't-4b'] }),
      pren({ persone: 2, tavoliIds: ['t-2'], ora: '21:45' }),
      pren({ persone: 12, data: '2026-12-04', stato: 'non_presentato' }),
      pren({ persone: 3, stato: 'cancellata' }),
      pren({ persone: 2, tavoliIds: ['t-2'], data: '2026-12-07', stato: 'in_attesa', ora: '20:15' }),
    ];
    const s = calcolaStatistiche(lista, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(s).toMatchObject({
      prenotazioni: 4,
      persone: 20,
      mediaPersone: 5,
      arrivate: 2,
      nonPresentati: 1,
      percentualeNonPresentati: 33,
      cancellate: 1,
      serateConPrenotazioni: 3,
    });
    expect(s.perGiornoSettimana[5]).toEqual({ etichetta: 'Sabato', prenotazioni: 2, persone: 6 });
    expect(s.perGiornoSettimana[4]!.persone).toBe(12);
    expect(s.perGrandezza.map((v) => v.prenotazioni)).toEqual([2, 1, 0, 0, 1]);
    expect(s.perOrario.map((v) => [v.etichetta, v.prenotazioni])).toEqual([
      ['20:00', 3],
      ['21:30', 1],
    ]);
    expect(s.giorniPiuPieni[0]).toMatchObject({ etichetta: '2026-12-04', persone: 12 });
    expect(s.tavoliPiuUsati[0]).toMatchObject({ etichetta: '2', prenotazioni: 2 });
    expect(s.tavoliPiuUsati[1]).toMatchObject({ etichetta: '4', prenotazioni: 1 });
  });
});

describe('statistiche con i clienti andati via', () => {
  it('contano come venuti', () => {
    const base = { data: '2026-12-05', ora: '20:00', nome: 'X', persone: 2, tavoliIds: [], turno: 1 as const, creataIl: '', modificataIl: '' };
    const lista: Prenotazione[] = [
      { ...base, id: 'a', stato: 'arrivato' },
      { ...base, id: 'b', stato: 'andato_via' },
      { ...base, id: 'c', stato: 'non_presentato' },
    ];
    const st = calcolaStatistiche(lista, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(st).toMatchObject({ arrivate: 2, nonPresentati: 1 });
  });
});
