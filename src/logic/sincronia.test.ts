import { describe, expect, it } from 'vitest';
import type { Eliminazione, Prenotazione, Serata } from '../data/tipi';
import { datiDal, datiDeiMesi, mesiDaMandare, riassunto, testoUnione, unisci, type DatiSincronia } from './sincronia';

const pren = (id: string, modificataIl: string, over: Partial<Prenotazione> = {}): Prenotazione => ({
  id,
  data: '2026-12-05',
  ora: '20:00',
  nome: id,
  persone: 2,
  tavoliIds: [],
  turno: 1,
  stato: 'in_attesa',
  creataIl: '2026-12-01T10:00:00Z',
  modificataIl,
  ...over,
});
const serata = (data: string, modificataIl?: string): Serata => ({
  data,
  doppioTurno: true,
  inizioTurno1: '20:00',
  inizioTurno2: '21:30',
  salaSottoAperta: false,
  ...(modificataIl ? { modificataIl } : {}),
});
const elimina = (id: string, eliminataIl: string, data = '2026-12-05'): Eliminazione => ({
  chiave: `prenotazione:${id}`,
  tipo: 'prenotazione',
  id,
  data,
  eliminataIl,
});
const dati = (over: Partial<DatiSincronia> = {}): DatiSincronia => ({ prenotazioni: [], serate: [], eliminazioni: [], ...over });

describe('riassunto per mese', () => {
  it('uguale se i dati sono uguali (in qualsiasi ordine), diverso se cambia una modifica', () => {
    const a = dati({ prenotazioni: [pren('a', 'T1'), pren('b', 'T1')] });
    const b = dati({ prenotazioni: [pren('b', 'T1'), pren('a', 'T1')] });
    expect(riassunto(a)).toEqual(riassunto(b));
    const c = dati({ prenotazioni: [pren('a', 'T2'), pren('b', 'T1')] });
    expect(riassunto(c)['2026-12']).not.toBe(riassunto(a)['2026-12']);
  });

  it('si mandano solo i mesi diversi o che l’altro non ha', () => {
    const mio = riassunto(dati({ prenotazioni: [pren('a', 'T1'), pren('b', 'T1', { data: '2027-01-02' })] }));
    const altro = riassunto(dati({ prenotazioni: [pren('a', 'T1')] }));
    expect(mesiDaMandare(mio, altro)).toEqual(['2027-01']);
    const d = dati({ prenotazioni: [pren('a', 'T1'), pren('b', 'T1', { data: '2027-01-02' })] });
    expect(datiDeiMesi(d, ['2027-01']).prenotazioni.map((p) => p.id)).toEqual(['b']);
  });
});

describe('in un verso solo', () => {
  it('si mandano solo i dati dalla serata indicata in poi', () => {
    const d = dati({
      prenotazioni: [pren('ieri', 'T', { data: '2026-12-09' }), pren('oggi', 'T', { data: '2026-12-10' })],
      eliminazioni: [elimina('x', 'T', '2026-12-01'), elimina('y', 'T', '2026-12-20')],
    });
    const scelti = datiDal(d, '2026-12-10');
    expect(scelti.prenotazioni.map((p) => p.id)).toEqual(['oggi']);
    expect(scelti.eliminazioni.map((e) => e.id)).toEqual(['y']);
  });
});

describe('unione dei dati ricevuti', () => {
  it('aggiunge le nuove e vince la modifica più recente', () => {
    const qui = dati({ prenotazioni: [pren('a', '2026-12-05T10:00:00Z'), pren('b', '2026-12-05T12:00:00Z')] });
    const arrivati = dati({
      prenotazioni: [pren('a', '2026-12-05T11:00:00Z', { persone: 4 }), pren('b', '2026-12-05T11:00:00Z'), pren('c', 'T')],
    });
    const u = unisci(qui, arrivati);
    expect(u.prenotazioniDaSalvare.map((p) => p.id)).toEqual(['a', 'c']);
    expect(u.conteggi).toMatchObject({ nuove: 1, aggiornate: 1 });
    expect(testoUnione(u)).toBe('1 prenotazione nuova, 1 aggiornata');
  });

  it('una prenotazione eliminata di là sparisce anche qui, se non è stata cambiata dopo', () => {
    const qui = dati({ prenotazioni: [pren('a', '2026-12-05T10:00:00Z'), pren('b', '2026-12-05T13:00:00Z')] });
    const arrivati = dati({ eliminazioni: [elimina('a', '2026-12-05T12:00:00Z'), elimina('b', '2026-12-05T12:00:00Z')] });
    const u = unisci(qui, arrivati);
    expect(u.prenotazioniDaTogliere).toEqual(['a']);
    expect(u.eliminazioniDaSalvare).toHaveLength(2);
    expect(u.conteggi.eliminate).toBe(1);
  });

  it('non riprende una prenotazione già eliminata qui', () => {
    const qui = dati({ eliminazioni: [elimina('a', '2026-12-05T12:00:00Z')] });
    const u = unisci(qui, dati({ prenotazioni: [pren('a', '2026-12-05T10:00:00Z')] }));
    expect(u.prenotazioniDaSalvare).toHaveLength(0);
  });

  it('serate: vince quella modificata dopo; senza ora di modifica perde', () => {
    const qui = dati({ serate: [serata('2026-12-05'), serata('2026-12-06', '2026-12-06T10:00:00Z')] });
    const u = unisci(qui, dati({ serate: [serata('2026-12-05', '2026-12-01T00:00:00Z'), serata('2026-12-06', '2026-12-05T00:00:00Z')] }));
    expect(u.serateDaSalvare.map((s) => s.data)).toEqual(['2026-12-05']);
  });

  it('niente da cambiare: "Nessuna novità"', () => {
    const d = dati({ prenotazioni: [pren('a', 'T1')] });
    expect(testoUnione(unisci(d, d))).toBe('Nessuna novità');
  });
});
