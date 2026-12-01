import { describe, expect, it } from 'vitest';
import { erroriImpostazioni, erroriSala, erroriTavolo, erroriUnione } from '../logic/validazione';
import { IMPOSTAZIONI_INIZIALI, SALA_PRINCIPALE, TAVOLI_INIZIALI, UNIONI_INIZIALI } from './datiIniziali';

describe('dati iniziali della sala principale', () => {
  it('sono tutti validi', () => {
    expect(erroriSala(SALA_PRINCIPALE)).toEqual([]);
    for (const t of TAVOLI_INIZIALI) expect(erroriTavolo(t), t.nome).toEqual([]);
    for (const u of UNIONI_INIZIALI) expect(erroriUnione(u), u.nome).toEqual([]);
    expect(erroriImpostazioni(IMPOSTAZIONI_INIZIALI)).toEqual([]);
  });

  it('hanno 20 tavoli fisici con nomi e id unici', () => {
    expect(TAVOLI_INIZIALI).toHaveLength(20);
    expect(new Set(TAVOLI_INIZIALI.map((t) => t.id)).size).toBe(20);
    expect(new Set(TAVOLI_INIZIALI.map((t) => t.nome)).size).toBe(20);
  });

  it('seguono l\'ordine dei camerieri: 1→5, 10→6, 11→16', () => {
    const nomi = TAVOLI_INIZIALI.filter((t) => !t.nome.endsWith('b')).map((t) => t.nome);
    expect(nomi).toEqual(['1', '2', '3', '4', '5', '10', '9', '8', '7', '6', '11', '12', '13', '14', '15', '16']);
  });

  it('le unioni puntano a tavoli esistenti e un tavolo sta in una sola unione standard', () => {
    const ids = new Set(TAVOLI_INIZIALI.map((t) => t.id));
    for (const u of UNIONI_INIZIALI) for (const id of u.tavoliIds) expect(ids.has(id)).toBe(true);
    const inStandard = UNIONI_INIZIALI.filter((u) => u.tipo === 'standard').flatMap((u) => u.tavoliIds);
    expect(new Set(inStandard).size).toBe(inStandard.length);
  });

  it('rispettano i posti concordati', () => {
    const posti = (nome: string) => UNIONI_INIZIALI.find((u) => u.nome === nome);
    expect(posti('4')).toMatchObject({ postiMax: 5, postiIdeali: 4 });
    expect(posti('5')).toMatchObject({ postiMax: 5, postiIdeali: 5 });
    expect(posti('6')).toMatchObject({ postiMax: 6 });
    expect(posti('7')).toMatchObject({ postiMax: 6 });
    expect(posti('10 + 9')).toMatchObject({ postiMax: 6, tipo: 'frequente' });
    const t = (nome: string) => TAVOLI_INIZIALI.find((x) => x.nome === nome)!;
    for (const n of ['2', '12', '15']) expect(t(n).postiMax).toBe(2);
    for (const n of ['1', '3', '11', '13', '14', '16']) expect(t(n)).toMatchObject({ postiMax: 3, postiIdeali: 2 });
    for (const n of ['8', '9', '10']) expect(t(n).postiMax).toBe(3);
  });

  it('i tavoli stanno dentro la sala', () => {
    for (const t of TAVOLI_INIZIALI) {
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.y).toBeGreaterThanOrEqual(0);
      expect(t.x + t.larghezza).toBeLessThanOrEqual(SALA_PRINCIPALE.larghezza);
      expect(t.y + t.altezza).toBeLessThanOrEqual(SALA_PRINCIPALE.altezza);
    }
  });
});
