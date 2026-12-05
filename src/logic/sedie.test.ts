import { describe, expect, it } from 'vitest';
import { ID_SALA_TAVOLONI, SEDIE_DEL_LOCALE, TAVOLI_INIZIALI, TAVOLI_SALETTA, TAVOLI_TAVOLONI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import { apparecchia, postiAttorno, type RichiestaApparecchiatura } from './sedie';

let n = 0;
const pren = (tavoli: string[], persone: number, over: Partial<Prenotazione> = {}): Prenotazione => ({
  id: `p${n++}`,
  data: '2026-12-05',
  ora: '20:00',
  nome: `P${n}`,
  persone,
  tavoliIds: tavoli,
  turno: 1,
  stato: 'in_attesa',
  creataIl: '',
  modificataIl: '',
  ...over,
});
const tutti = [...TAVOLI_INIZIALI, ...TAVOLI_SALETTA, ...TAVOLI_TAVOLONI];
const richiesta = (prenotazioni: Prenotazione[], gruppi: RichiestaApparecchiatura['gruppi'] = []): RichiestaApparecchiatura => ({
  tavoli: tutti,
  prenotazioni,
  gruppi,
  totali: { sopra: { ...SEDIE_DEL_LOCALE.sopra }, tavoloni: { ...SEDIE_DEL_LOCALE.tavoloni } },
  zonaDi: (salaId) => (salaId === ID_SALA_TAVOLONI ? 'tavoloni' : 'sopra'),
});

describe('sedie della serata', () => {
  it('senza prenotazioni: sopra restano fuori 2 verdi senza braccioli, nella sala tavoloni 3', () => {
    const a = apparecchia(richiesta([]));
    expect(a.fuori.sopra).toEqual({ nera: 0, verde: 0, 'verde-senza': 2 });
    expect(a.fuori.tavoloni).toEqual({ nera: 0, verde: 0, 'verde-senza': 3 });
    expect(a.mancanti).toEqual([]);
  });

  it('Greco in 8 su 10 + 9 + 8: 8 sedie, 3 per lato e i due capotavola; quella in più si prende da fuori', () => {
    const greco = pren(['t-10', 't-9', 't-8'], 8, { nome: 'Greco' });
    const a = apparecchia(richiesta([greco], [{ ids: greco.tavoliIds, prenotazioneId: greco.id }]));
    expect(a.sedieGruppi).toHaveLength(8);
    const lati = a.sedieGruppi.map((s) => s.lato).sort();
    expect(lati).toEqual(['est', 'est', 'est', 'nord', 'ovest', 'ovest', 'ovest', 'sud']);
    // 7 nere dei tre tavoli, l'ottava è una verde senza braccioli presa da fuori.
    expect(a.sedieGruppi.filter((s) => s.tipo === 'nera')).toHaveLength(7);
    expect(a.fuori.sopra['verde-senza']).toBe(1);
    expect(a.tavoliInGruppo).toEqual(new Set(greco.tavoliIds));
    expect(a.mancanti).toEqual([]);
  });

  it('sala tavoloni: al 42 per 4 persone solo 4 sedie, 2 per lato; le altre 2 fisse vanno fuori', () => {
    const rizzo = pren(['t-tavoloni-42'], 4, { nome: 'Rizzo' });
    const a = apparecchia(richiesta([rizzo]));
    expect(a.tavoliInGruppo.has('t-tavoloni-42')).toBe(true);
    expect(a.sedieGruppi).toHaveLength(4);
    expect(a.sedieGruppi.every((s) => s.tavoloId === 't-tavoloni-42')).toBe(true);
    expect(a.fuori.tavoloni['verde-senza']).toBe(3 + 2);
  });

  it('sala tavoloni: 8 persone al 41 usano le 6 fisse e i 2 capotavola presi da fuori', () => {
    const caruso = pren(['t-tavoloni-41'], 8, { nome: 'Caruso' });
    const a = apparecchia(richiesta([caruso]));
    expect(a.sedieGruppi).toHaveLength(8);
    expect(a.fuori.tavoloni['verde-senza']).toBe(1);
    expect(a.mancanti).toEqual([]);
  });

  it('i tavoli uniti per meno persone lasciano fuori le sedie che non servono', () => {
    const coppia = pren(['t-10', 't-9'], 2);
    const a = apparecchia(richiesta([coppia], [{ ids: coppia.tavoliIds, prenotazioneId: coppia.id }]));
    expect(a.sedieGruppi).toHaveLength(2);
    expect(a.fuori.sopra.nera).toBe(3);
  });

  it('la sedia aggiuntiva dell\'8 si usa solo con 3 persone, presa da fuori', () => {
    expect(apparecchia(richiesta([pren(['t-8'], 2)])).aggiuntiveUsate.size).toBe(0);
    const a = apparecchia(richiesta([pren(['t-8'], 3)]));
    expect(a.aggiuntiveUsate.get('t-8')).toBe(1);
    // Nere fuori non ce ne sono: si prende una verde senza braccioli.
    expect(a.fuori.sopra['verde-senza']).toBe(1);
  });

  it('se le sedie fuori finiscono, avvisa per chi', () => {
    const tre = ['t-8', 't-9'].map((id) => pren([id], 3, { nome: `Su ${id}` }));
    const grande = pren(['t-10', 't-7', 't-7b'], 12, { nome: 'Grande' });
    const a = apparecchia(richiesta([...tre, grande], [{ ids: grande.tavoliIds, prenotazioneId: grande.id }]));
    expect(a.mancanti.length).toBeGreaterThan(0);
    expect(a.mancanti.flatMap((m) => m.perChi)).toContain('Grande');
  });

  it('i posti attorno a 3 tavoli in colonna: prima i lati, poi i capotavola', () => {
    const r = { x: 0, y: 0, larghezza: 70, altezza: 210 };
    expect(postiAttorno(r, 6, 3).map((p) => p.lato).sort()).toEqual(['est', 'est', 'est', 'ovest', 'ovest', 'ovest']);
    expect(postiAttorno(r, 8, 3).filter((p) => p.lato === 'nord' || p.lato === 'sud')).toHaveLength(2);
  });
});
