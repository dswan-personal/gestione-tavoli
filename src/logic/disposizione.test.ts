import { describe, expect, it } from 'vitest';
import { ID_SALETTA, TAVOLI_INIZIALI, TAVOLI_SALETTA, UNIONI_INIZIALI } from '../data/datiIniziali';
import { copiaPerSerata, piantinaSerata, salaDispostaPerSerata } from './disposizione';

const tutti = [...TAVOLI_INIZIALI, ...TAVOLI_SALETTA];

describe('piantina della serata', () => {
  it('senza disposizioni è quella di sempre', () => {
    const p = piantinaSerata(tutti, UNIONI_INIZIALI, {});
    expect(p.tavoli).toBe(tutti);
    expect(p.unioni).toBe(UNIONI_INIZIALI);
  });

  it('una sala disposta per la serata sostituisce solo i suoi tavoli e le sue unioni', () => {
    const copia = copiaPerSerata(ID_SALETTA, tutti, UNIONI_INIZIALI);
    expect(copia.tavoli.map((t) => t.id)).toEqual(TAVOLI_SALETTA.map((t) => t.id));
    // Stasera il 18 è spostato, il 21 non c'è, c'è un tavolo in più e il 19 e il 20 sono uniti.
    copia.tavoli = copia.tavoli
      .filter((t) => t.nome !== '21')
      .map((t) => (t.nome === '18' ? { ...t, x: 10, y: 10 } : t));
    copia.tavoli.push({ ...TAVOLI_SALETTA[0]!, id: 'sera-22', nome: '22' });
    copia.unioni.push({ id: 'u-sera', nome: '19 + 20', tipo: 'frequente', tavoliIds: ['t-saletta-19', 't-saletta-20'], postiMax: 4, postiIdeali: 4, divisibile: true });

    const p = piantinaSerata(tutti, UNIONI_INIZIALI, { disposizioni: { [ID_SALETTA]: copia } });
    const saletta = p.tavoli.filter((t) => t.salaId === ID_SALETTA);
    expect(saletta.map((t) => t.nome).sort()).toEqual(['18', '19', '20', '22']);
    expect(saletta.find((t) => t.nome === '18')).toMatchObject({ x: 10, y: 10 });
    expect(p.tavoli.filter((t) => t.salaId !== ID_SALETTA)).toEqual(TAVOLI_INIZIALI);
    expect(p.unioni.map((u) => u.id)).toEqual([...UNIONI_INIZIALI.map((u) => u.id), 'u-sera']);
    expect(salaDispostaPerSerata({ disposizioni: { [ID_SALETTA]: copia } }, ID_SALETTA)).toBe(true);
    // La piantina di sempre non è stata toccata.
    expect(TAVOLI_SALETTA.find((t) => t.nome === '18')!.x).not.toBe(10);
  });
});
