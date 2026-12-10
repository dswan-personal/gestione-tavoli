import { describe, expect, it } from 'vitest';
import { SALA_PRINCIPALE, SALA_TAVOLONI, TAVOLI_INIZIALI, TAVOLI_TAVOLONI, UNIONI_INIZIALI } from '../data/datiIniziali';
import { nomeTavoliCambiati, proponiIngrandimento, proponiRimpicciolimento } from './ridimensiona';

const T = (...nomi: string[]) => nomi.map((n) => `t-${n}`);
const c = { tavoli: TAVOLI_INIZIALI, unioni: UNIONI_INIZIALI, sale: [SALA_PRINCIPALE] };
const nessuno = new Set<string>();

describe('tavolo più piccolo', () => {
  it('10 + 9 + 8 da 8 persone, ne vengono 6: si stacca l’8 e resta il 10 + 9', () => {
    const r = proponiRimpicciolimento(T('10', '9', '8'), 6, c);
    expect(r?.cambiati).toEqual(T('8'));
    expect(r?.tavoliIds).toEqual(T('10', '9'));
    expect(r?.posti.ideali).toBe(6);
  });

  it('i doppi si staccano interi: dal 10 al 7 per 12, in 7 si stacca tutto il 7', () => {
    const r = proponiRimpicciolimento(T('10', '9', '8', '7', '7b'), 7, c);
    expect(r?.cambiati.sort()).toEqual(T('7', '7b').sort());
  });

  it('niente da staccare: tavolo singolo, doppio intero o posti che non basterebbero', () => {
    expect(proponiRimpicciolimento(T('2'), 1, c)).toBeNull();
    expect(proponiRimpicciolimento(T('6', '6b'), 3, c)).toBeNull();
    expect(proponiRimpicciolimento(T('10', '9'), 3, c)).toBeNull();
    expect(proponiRimpicciolimento(T('10', '9', '8'), 7, c)).toBeNull();
  });
});

describe('tavolo più grande', () => {
  it('10 + 9 da 6, diventano 8: si aggiunge l’8 libero attaccato', () => {
    const r = proponiIngrandimento(T('10', '9'), 8, c, nessuno);
    expect(r?.cambiati).toEqual(T('8'));
    expect(r?.posti.ideali).toBeGreaterThanOrEqual(8);
  });

  it('un doppio si aggiunge intero', () => {
    const r = proponiIngrandimento(T('9', '8'), 8, c, new Set(T('10')));
    expect(r?.cambiati.sort()).toEqual(T('7', '7b').sort());
  });

  it('niente da aggiungere: tavolo vicino occupato, o tavolo a muro', () => {
    expect(proponiIngrandimento(T('10', '9'), 8, c, new Set(T('8')))).toBeNull();
    expect(proponiIngrandimento(T('2'), 4, c, nessuno)).toBeNull();
  });
});

describe('nome dei tavoli staccati o aggiunti', () => {
  it('un doppio intero col suo numero', () => {
    expect(nomeTavoliCambiati(T('8'), TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('il tavolo 8');
    expect(nomeTavoliCambiati(T('7', '7b'), TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('il tavolo 7');
    expect(nomeTavoliCambiati(T('7', '7b', '8'), TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('i tavoli 7 e 8');
  });
});

describe('sala tavoloni', () => {
  const giu = { tavoli: TAVOLI_TAVOLONI, unioni: [], sale: [SALA_TAVOLONI] };
  const id = (n: string) => `t-tavoloni-${n}`;

  it('si aggiunge un tavolo libero dello stesso verso, anche lontano, e poi si può staccare', () => {
    const su = proponiIngrandimento([id('41')], 12, giu, nessuno);
    expect(su).not.toBeNull();
    expect(su!.posti.ideali).toBeGreaterThanOrEqual(12);
    const dopo = proponiRimpicciolimento(su!.tavoliIds, 8, giu);
    expect(dopo?.tavoliIds).toHaveLength(1);
  });
});
