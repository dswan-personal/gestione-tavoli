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

  it("i tavoli d'angolo hanno divanetto sul muro e una sedia su ciascuno dei due lati liberi", () => {
    const t = (nome: string) => TAVOLI_INIZIALI.find((x) => x.nome === nome)!;
    expect(t('16').sedute).toEqual([
      { tipo: 'divanetto', lato: 'ovest', quantita: 1 },
      { tipo: 'sedia', lato: 'est', quantita: 1, colore: 'verde' },
      { tipo: 'sedia', lato: 'nord', quantita: 1, colore: 'verde' },
    ]);
    for (const n of ['1', '3', '11', '13', '14', '16']) {
      const sedie = t(n).sedute.filter((s) => s.tipo === 'sedia');
      expect(sedie, n).toHaveLength(2);
      expect(new Set(sedie.map((s) => s.lato)).size, n).toBe(2);
      expect(sedie.every((s) => s.quantita === 1), n).toBe(true);
    }
  });

  it('sedie nere: 6 al 7, 3 al 10, 2 fisse all\'8 e al 9; verdi ai tavoli a muro', () => {
    const fisse = (nome: string, colore: string) =>
      TAVOLI_INIZIALI.filter((t) => t.nome === nome || t.nome === `${nome}b`)
        .flatMap((t) => t.sedute)
        .filter((s) => s.tipo === 'sedia' && s.colore === colore && !s.aggiuntiva)
        .reduce((n, s) => n + s.quantita, 0);
    expect(fisse('7', 'nera')).toBe(6);
    expect(fisse('10', 'nera')).toBe(3);
    expect(fisse('8', 'nera')).toBe(2);
    expect(fisse('9', 'nera')).toBe(2);
    for (const n of ['1', '2', '3', '4', '5', '6', '11', '12', '13', '14', '15', '16']) expect(fisse(n, 'nera'), n).toBe(0);
    for (const n of ['1', '2', '3', '11', '12', '13', '14', '15', '16']) expect(fisse(n, 'verde'), n).toBeGreaterThan(0);
  });

  it('15 sedie verdi con braccioli nella sala principale, le altre senza', () => {
    const sedie = TAVOLI_INIZIALI.flatMap((t) => t.sedute.map((s) => ({ ...s, tavolo: t.nome })))
      .filter((s) => s.tipo === 'sedia' && s.colore === 'verde' && !s.aggiuntiva);
    const conta = (l: typeof sedie) => l.reduce((n, s) => n + s.quantita, 0);
    expect(conta(sedie.filter((s) => !s.senzaBraccioli))).toBe(15);
    const senza = sedie.filter((s) => s.senzaBraccioli);
    expect([...new Set(senza.map((s) => s.tavolo))].sort()).toEqual(['1', '11', '13', '14', '15', '3', '5', '6', '6b']);
    // Al 6 i capotavola hanno i braccioli, i lati lunghi no.
    expect(sedie.filter((s) => s.tavolo.startsWith('6') && !s.senzaBraccioli).map((s) => s.lato).sort()).toEqual(['nord', 'sud']);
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
