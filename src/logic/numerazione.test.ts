import { describe, expect, it } from 'vitest';
import { FILE_NUMERATE, TAVOLI_INIZIALI, TAVOLI_TAVOLONI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import { accostaTavoli } from './piantina';
import { nomeConNumeri, numeriDelleFile } from './numerazione';

let n = 0;
const pren = (nomi: string[], over: Partial<Prenotazione> = {}): Prenotazione => ({
  id: `p${n++}`,
  data: '2026-12-05',
  ora: '20:00',
  nome: 'X',
  persone: 2,
  tavoliIds: nomi.map((x) => `t-${x}`),
  turno: 1,
  stato: 'in_attesa',
  creataIl: '',
  modificataIl: '',
  ...over,
});
const numeri = (prenotazioni: Prenotazione[], tavoli = TAVOLI_INIZIALI) => {
  const m = numeriDelleFile(tavoli, prenotazioni, FILE_NUMERATE);
  return ['10', '9', '8', '7', '7b', '6', '6b'].map((x) => m.get(`t-${x}`));
};

describe('numeri della colonna centrale', () => {
  it('senza unioni sono quelli di sempre: i doppi 7 e 6 contano uno', () => {
    expect(numeri([])).toEqual(['10', '9', '8', '7', '7', '6', '6']);
  });

  it('10, 9 e 8 uniti per una prenotazione diventano il 10; il 7 diventa il 9 e il 6 l\'8', () => {
    expect(numeri([pren(['10', '9', '8'])])).toEqual(['10', '10', '10', '9', '9', '8', '8']);
  });

  it('10 e 9 uniti: l\'8 diventa il 9', () => {
    expect(numeri([pren(['10', '9'])])).toEqual(['10', '10', '9', '8', '8', '7', '7']);
  });

  it('contano anche i tavoli attaccati senza prenotazione (es. uniti per la serata)', () => {
    const scelti = TAVOLI_INIZIALI.filter((t) => ['t-9', 't-8'].includes(t.id));
    const sp = accostaTavoli(scelti);
    const tavoli = TAVOLI_INIZIALI.map((t) => ({ ...t, ...sp.find((s) => s.id === t.id) }));
    expect(numeri([], tavoli)).toEqual(['10', '9', '9', '8', '8', '7', '7']);
  });

  it('le prenotazioni cancellate o di chi è andato via non uniscono i tavoli', () => {
    expect(numeri([pren(['10', '9'], { stato: 'cancellata' }), pren(['8', '7', '7b'], { stato: 'andato_via' })])).toEqual(
      ['10', '9', '8', '7', '7', '6', '6'],
    );
  });

  it('il nome di un gruppo è il suo numero, se i tavoli ne hanno uno solo', () => {
    const m = numeriDelleFile(TAVOLI_INIZIALI, [pren(['10', '9', '8'])], FILE_NUMERATE);
    expect(nomeConNumeri(['t-10', 't-9', 't-8'], m, '10 + 9 + 8')).toBe('10');
    expect(nomeConNumeri(['t-7', 't-7b'], m, '7')).toBe('9');
    expect(nomeConNumeri(['t-12'], m, '12')).toBe('12');
  });
});

describe('numeri della sala tavoloni', () => {
  const giu = (...unite: string[][]) => {
    const m = numeriDelleFile(TAVOLI_TAVOLONI, unite.map((g) => pren(g.map((x) => `tavoloni-${x}`))), FILE_NUMERATE);
    return ['41', '42', '43', '44', '45', '46'].map((x) => m.get(`t-tavoloni-${x}`));
  };

  it('senza unioni sono quelli di sempre', () => {
    expect(giu()).toEqual(['41', '42', '43', '44', '45', '46']);
  });

  it('42 e 43 uniti diventano il 42 e quelli dopo scalano', () => {
    expect(giu(['42', '43'])).toEqual(['41', '42', '42', '43', '44', '45']);
  });

  it('45 e 46 uniti diventano il 45', () => {
    expect(giu(['45', '46'])).toEqual(['41', '42', '43', '44', '45', '45']);
  });

  it('anche tavoli lontani nella numerazione (43 + 45 per lungo) contano uno', () => {
    expect(giu(['43', '45'])).toEqual(['41', '42', '43', '44', '43', '45']);
  });

  const rinominati = (nomi: Record<string, string>) =>
    TAVOLI_TAVOLONI.map((t) => (nomi[t.nome] ? { ...t, nome: nomi[t.nome]! } : t));

  it('i numeri seguono i nomi: 41 e 43 scambiati di posto e rinominati', () => {
    const m = numeriDelleFile(rinominati({ '41': '43', '43': '41' }), [], FILE_NUMERATE);
    expect(m.get('t-tavoloni-41')).toBe('43');
    expect(m.get('t-tavoloni-43')).toBe('41');
    expect(m.get('t-tavoloni-42')).toBe('42');
  });

  it('con i nomi scambiati, unendo il "41" e il "42" il "43" diventa il 42', () => {
    const m = numeriDelleFile(rinominati({ '41': '43', '43': '41' }), [pren(['tavoloni-43', 'tavoloni-42'])], FILE_NUMERATE);
    expect(['43', '42', '41', '44'].map((x) => m.get(`t-tavoloni-${x}`))).toEqual(['41', '41', '42', '43']);
  });

  it('un numero fuori sequenza resta quello; un nome senza numero non è nella fila', () => {
    const m = numeriDelleFile(rinominati({ '46': '50', '45': 'Finestra' }), [], FILE_NUMERATE);
    expect(m.get('t-tavoloni-46')).toBe('50');
    expect(m.has('t-tavoloni-45')).toBe(false);
    expect(m.get('t-tavoloni-44')).toBe('44');
  });

  it('un tavolo disattivato fa scalare quelli dopo', () => {
    const tavoli = TAVOLI_TAVOLONI.map((t) => (t.nome === '42' ? { ...t, attivo: false } : t));
    const m = numeriDelleFile(tavoli, [], FILE_NUMERATE);
    expect(['41', '43', '44'].map((x) => m.get(`t-tavoloni-${x}`))).toEqual(['41', '42', '43']);
  });

  const aMano = (nomi: Record<string, string>) =>
    TAVOLI_TAVOLONI.map((t) => (nomi[t.nome] ? { ...t, nome: nomi[t.nome]!, nomeAMano: true as const } : t));

  it('un numero scritto a mano non scala: 42 + 43 uniti e il 41 chiamato "44" resta 44', () => {
    const m = numeriDelleFile(aMano({ '41': '44' }), [pren(['tavoloni-42', 'tavoloni-43'])], FILE_NUMERATE);
    expect(m.get('t-tavoloni-41')).toBe('44');
    expect(['42', '43', '44'].map((x) => m.get(`t-tavoloni-${x}`))).toEqual(['42', '42', '43']);
  });

  it('un’unione rinominata a mano prende quel numero e non fa scalare gli altri', () => {
    const m = numeriDelleFile(aMano({ '42': '41', '43': '41' }), [pren(['tavoloni-42', 'tavoloni-43'])], FILE_NUMERATE);
    expect(['42', '43', '44', '45'].map((x) => m.get(`t-tavoloni-${x}`))).toEqual(['41', '41', '44', '45']);
  });

  it('anche un nome a mano senza numero resta nella fila con il suo gruppo', () => {
    const m = numeriDelleFile(aMano({ '42': 'Lungo', '43': 'Lungo' }), [pren(['tavoloni-42', 'tavoloni-43'])], FILE_NUMERATE);
    expect(m.get('t-tavoloni-42')).toBe('Lungo');
    expect(m.get('t-tavoloni-43')).toBe('Lungo');
  });
});
