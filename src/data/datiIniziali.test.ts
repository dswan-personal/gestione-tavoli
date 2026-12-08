import { describe, expect, it } from 'vitest';
import { ingombro } from '../logic/piantina';
import { erroriImpostazioni, erroriSala, erroriTavolo, erroriUnione } from '../logic/validazione';
import { IMPOSTAZIONI_INIZIALI, SALA_PRINCIPALE, SALETTA, SALA_TAVOLONI, TAVOLI_INIZIALI, TAVOLI_SALETTA, TAVOLI_TAVOLONI, UNIONI_INIZIALI } from './datiIniziali';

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
      { tipo: 'sedia', lato: 'nord', quantita: 1, colore: 'verde', senzaBraccioli: true },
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
    expect([...new Set(senza.map((s) => s.tavolo))].sort()).toEqual(['1', '11', '13', '14', '16', '3', '5', '6', '6b']);
    // Al 16 una sedia con i braccioli e una senza; al 15 la sedia ha i braccioli.
    const del16 = sedie.filter((s) => s.tavolo === '16');
    expect(del16.map((s) => Boolean(s.senzaBraccioli)).sort()).toEqual([false, true]);
    expect(sedie.filter((s) => s.tavolo === '15').every((s) => !s.senzaBraccioli)).toBe(true);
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

describe('saletta', () => {
  it('è valida: sala ad arco con i tavoli 18–21 da 2, più lunghi di quelli della sala principale, sedie sui lati corti, non unibili in automatico', () => {
    expect(erroriSala(SALETTA)).toEqual([]);
    expect(SALETTA.forma).toBe('arco');
    for (const t of TAVOLI_SALETTA) expect(erroriTavolo(t), t.nome).toEqual([]);
    expect(TAVOLI_SALETTA.map((t) => t.nome)).toEqual(['18', '19', '20', '21']);
    for (const t of TAVOLI_SALETTA) {
      expect(t).toMatchObject({ salaId: SALETTA.id, postiMax: 2, postiIdeali: 2, unibile: false });
      expect(t.larghezza).toBeGreaterThan(TAVOLI_INIZIALI[0]!.larghezza);
      expect(t.altezza).toBe(TAVOLI_INIZIALI[0]!.altezza);
      // Le sedie stanno sui lati corti (sinistra e destra), una di fronte all'altra.
      expect(t.sedute.map((s) => s.lato)).toEqual(['ovest', 'est']);
      // Dentro la sala: pareti dritte e arco in alto (angoli del tavolo, tenendo conto della rotazione).
      const g = ingombro(t);
      const r = SALETTA.larghezza / 2;
      for (const [x, y] of [[g.x, g.y], [g.x + g.larghezza, g.y], [g.x, g.y + g.altezza], [g.x + g.larghezza, g.y + g.altezza]] as const) {
        expect(x >= 0 && x <= SALETTA.larghezza && y <= SALETTA.altezza, t.nome).toBe(true);
        if (y < r) expect(Math.hypot(x - r, y - r), t.nome).toBeLessThan(r);
      }
    }
  });

  it('in tutto ci sono 21 sedie nere con i braccioli (sala principale + saletta)', () => {
    const nere = [...TAVOLI_INIZIALI, ...TAVOLI_SALETTA]
      .flatMap((t) => t.sedute)
      .filter((s) => s.tipo === 'sedia' && s.colore === 'nera' && !s.aggiuntiva && !s.senzaBraccioli)
      .reduce((n, s) => n + s.quantita, 0);
    expect(nere).toBe(21);
  });
});

describe('sala tavoloni', () => {
  it('è valida: tavoli 41–46, i grandi da 8 e i piccoli da 6, dentro la sala, con le unioni libere', () => {
    expect(erroriSala(SALA_TAVOLONI)).toEqual([]);
    expect(SALA_TAVOLONI).toMatchObject({ nome: 'Sala tavoloni', unioniLibere: true });
    expect(TAVOLI_TAVOLONI.map((t) => t.nome)).toEqual(['41', '42', '43', '44', '45', '46']);
    // I piccoli sono il 42 e il 43 (in fondo, al centro e a destra); il 44 in mezzo è grande (versione 26).
    expect(TAVOLI_TAVOLONI.map((t) => t.postiMax)).toEqual([8, 6, 6, 8, 8, 8]);
    for (const t of TAVOLI_TAVOLONI) {
      expect(erroriTavolo(t), t.nome).toEqual([]);
      expect(t.postiIdeali, t.nome).toBe(t.postiMax);
      const sedie = t.sedute.filter((x) => x.tipo === 'sedia').reduce((n, x) => n + x.quantita, 0);
      expect(sedie, t.nome).toBe(t.postiMax);
      const r = ingombro(t);
      expect(r.x, t.nome).toBeGreaterThanOrEqual(0);
      expect(r.x + r.larghezza, t.nome).toBeLessThanOrEqual(SALA_TAVOLONI.larghezza);
      expect(r.y + r.altezza, t.nome).toBeLessThanOrEqual(SALA_TAVOLONI.altezza);
    }
  });

  it('le sedie verdi senza braccioli fisse non superano le 48 del locale', () => {
    const fisse = [...TAVOLI_INIZIALI, ...TAVOLI_SALETTA, ...TAVOLI_TAVOLONI]
      .flatMap((t) => t.sedute)
      .filter((x) => x.tipo === 'sedia' && x.colore === 'verde' && x.senzaBraccioli && !x.aggiuntiva)
      .reduce((n, x) => n + x.quantita, 0);
    expect(fisse).toBeLessThanOrEqual(48);
  });
});
