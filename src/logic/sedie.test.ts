import { describe, expect, it } from 'vitest';
import { ID_SALA_PRINCIPALE, ID_SALA_TAVOLONI, SALA_PRINCIPALE, SEDIE_DEL_LOCALE, TAVOLI_INIZIALI, TAVOLI_SALETTA, TAVOLI_TAVOLONI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import { apparecchia, latiAttuali, latiNellaSala, latiSulloSchermo, latiDivanetto, latoSullaPiantina, postiAttorno, sedieSceltePer, tipiPerGruppo, type RichiestaApparecchiatura } from './sedie';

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

  it('sala tavoloni: al 45 per 4 persone solo 4 sedie, 2 per lato; le altre 2 fisse vanno fuori', () => {
    const rizzo = pren(['t-tavoloni-45'], 4, { nome: 'Rizzo' });
    const a = apparecchia(richiesta([rizzo]));
    expect(a.tavoliInGruppo.has('t-tavoloni-45')).toBe(true);
    expect(a.sedieGruppi).toHaveLength(4);
    expect(a.sedieGruppi.every((s) => s.tavoloId === 't-tavoloni-45')).toBe(true);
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
    const grande = pren(['t-10', 't-7', 't-7b'], 16, { nome: 'Grande' });
    const a = apparecchia(richiesta([...tre, grande], [{ ids: grande.tavoliIds, prenotazioneId: grande.id }]));
    expect(a.mancanti.length).toBeGreaterThan(0);
    expect(a.mancanti.flatMap((m) => m.perChi)).toContain('Grande');
    // Le sedie si disegnano comunque tutte: una per persona.
    expect(a.sedieGruppi.filter((s) => s.tavoloId === 't-10')).toHaveLength(16);
  });

  it("prima di dire che mancano, le sedie si prendono dall'altra sala", () => {
    const r = richiesta([pren(['t-8'], 3)]);
    r.totali.sopra['verde-senza'] = 0;
    const a = apparecchia(r);
    expect(a.mancanti).toEqual([]);
    expect(a.fuori.tavoloni['verde-senza']).toBe(2);
  });

  it('con meno persone le sedie restano al tavolo: quelle in più sono libere (tratteggiate) e si contano', () => {
    // Una persona sola all'8 e in saletta: le sedie restano, una per tavolo è libera.
    const uno = pren(['t-8'], 1);
    const saletta = pren(['t-saletta-18'], 1);
    const a = apparecchia(richiesta([uno, saletta]));
    expect(a.tavoliInGruppo.size).toBe(0);
    expect(a.sedieAlTavolo.get('t-8')!.filter((x) => x === 'libera')).toHaveLength(1);
    expect(a.sedieAlTavolo.get('t-saletta-18')!.filter((x) => x === 'libera')).toHaveLength(1);
    expect(a.fuori.sopra.nera).toBe(2);
    // 4 persone al 6 + 6b (6 sedie): libere le due verdi a capotavola.
    const b = apparecchia(richiesta([pren(['t-6', 't-6b'], 4)]));
    const tutte = [...b.sedieAlTavolo.values()].flat();
    expect(tutte.filter((x) => x === 'libera')).toHaveLength(2);
    expect(tutte.filter((x) => x === 'verde-senza')).toHaveLength(4);
    expect(b.fuori.sopra.verde).toBe(2);
  });

  it('ai tavoli uniti le sedie in più si prendono tra quelle libere dello stesso tipo, anche da un altro tavolo', () => {
    // 6 persone a 8 + 9 (4 nere): le 2 nere libere al 10 (una persona sola) vanno lì, non le verdi da fuori.
    const unito = pren(['t-8', 't-9'], 6);
    const solo = pren(['t-10'], 1);
    const a = apparecchia(richiesta([unito, solo], [{ ids: unito.tavoliIds, prenotazioneId: unito.id }]));
    expect(a.sedieGruppi.map((s) => s.tipo)).toEqual(['nera', 'nera', 'nera', 'nera', 'nera', 'nera']);
    // Al 10 le due nere prese non si vedono più.
    expect(a.sedieAlTavolo.get('t-10')!.filter((x) => x === 'spostata')).toHaveLength(2);
    expect(a.sedieAlTavolo.get('t-10')!.filter((x) => x === 'libera')).toHaveLength(0);
    expect(a.fuori.sopra).toEqual({ nera: 0, verde: 0, 'verde-senza': 2 });
    expect(a.mancanti).toEqual([]);
    // Con una sedia nera libera anche in saletta, si prendono prima quelle della stessa sala.
    const saletta = pren(['t-saletta-18'], 1);
    const b = apparecchia(richiesta([unito, solo, saletta], [{ ids: unito.tavoliIds, prenotazioneId: unito.id }]));
    expect(b.sedieAlTavolo.get('t-saletta-18')).toContain('libera');
    expect(b.sedieAlTavolo.get('t-10')!.filter((x) => x === 'spostata')).toHaveLength(2);
  });

  it('ai tavoli a muro con il divanetto le sedie restano quelle del tavolo', () => {
    const coppia = pren(['t-1'], 2);
    const a = apparecchia(richiesta([coppia]));
    expect(a.tavoliInGruppo.has('t-1')).toBe(false);
    expect(a.sedieGruppi).toHaveLength(0);
  });

  it('ai tavoli a muro, se le persone sono più dei posti, si aggiungono sedie ma mai sul divanetto', () => {
    const sulMuro = (ids: string[]) => latiDivanetto(tutti.filter((t) => ids.includes(t.id)));
    // 6 persone al 4 (4 + 4b: 2 sedie e 2 posti sul divanetto): 4 sedie, nessuna contro il muro.
    const quattro = pren(['t-4', 't-4b'], 6);
    const a = apparecchia(richiesta([quattro]));
    const sedie4 = a.sedieGruppi.filter((s) => quattro.tavoliIds.includes(s.tavoloId));
    expect(sedie4).toHaveLength(4);
    expect(sedie4.some((s) => sulMuro(quattro.tavoliIds).has(s.lato))).toBe(false);
    // 6 persone al 5 (5 + 5b: 3 sedie e 2 posti sul divanetto): 4 sedie.
    const cinque = pren(['t-5', 't-5b'], 6);
    expect(apparecchia(richiesta([cinque])).sedieGruppi).toHaveLength(4);
    // 3 persone al 4 da solo (1 sedia e 1 posto sul divanetto): 2 sedie.
    expect(apparecchia(richiesta([pren(['t-4'], 3)])).sedieGruppi).toHaveLength(2);
    // Tavoli a muro uniti (14 + 15) per 6: 4 sedie, nessuna contro il muro.
    const uniti = pren(['t-14', 't-15'], 6);
    const b = apparecchia(richiesta([uniti], [{ ids: uniti.tavoliIds, prenotazioneId: uniti.id }]));
    expect(b.sedieGruppi).toHaveLength(4);
    expect(b.sedieGruppi.some((s) => sulMuro(uniti.tavoliIds).has(s.lato))).toBe(false);
    // Se ci stanno, al tavolo a muro le sedie restano quelle del tavolo.
    expect(apparecchia(richiesta([pren(['t-5', 't-5b'], 5)])).sedieGruppi).toHaveLength(0);
  });

  it('nei tavoli uniti nessuna sedia sopra una colonna: si mette altrove, finché il tavolo non si sposta', () => {
    const colonne = SALA_PRINCIPALE.elementi.filter((e) => e.tipo === 'colonna');
    const conColonne = (): RichiestaApparecchiatura['ostacoli'] => new Map([[ID_SALA_PRINCIPALE, colonne]]);
    const sopraUnaColonna = (x: number, y: number) => colonne.some((c) => x + 10 > c.x && x - 10 < c.x + c.larghezza && y + 10 > c.y && y - 10 < c.y + c.altezza);
    // 14 + 15 per 6: il 14 ha la colonna subito sopra. 4 sedie, nessuna sulla colonna né contro il muro.
    const uniti = pren(['t-14', 't-15'], 6);
    const a = apparecchia({ ...richiesta([uniti], [{ ids: uniti.tavoliIds, prenotazioneId: uniti.id }]), ostacoli: conColonne() });
    expect(a.sedieGruppi).toHaveLength(4);
    expect(a.sedieGruppi.some((q) => sopraUnaColonna(q.x, q.y))).toBe(false);
    expect(a.sedieGruppi.filter((q) => q.lato === 'nord')).toHaveLength(0);
    // Spostando i tavoli verso il centro della sala, la sedia in testa torna.
    const spostati = tutti.map((t) => (t.id === 't-14' || t.id === 't-15' ? { ...t, x: t.x + 30 } : t));
    const b = apparecchia({ ...richiesta([uniti], [{ ids: uniti.tavoliIds, prenotazioneId: uniti.id }]), tavoli: spostati, ostacoli: conColonne() });
    expect(b.sedieGruppi.filter((q) => q.lato === 'nord')).toHaveLength(1);
  });

  it('nei tavoli uniti si usano meno tipi di sedia possibile', () => {
    const c = (nera: number, verde: number, senza: number) => ({ nera, verde, 'verde-senza': senza });
    // Un tipo solo basta: si usano solo nere, anche se al tavolo c'è una verde.
    expect(tipiPerGruppo(4, c(2, 1, 0), c(5, 1, 0))).toEqual(['nera']);
    // Un tipo solo non basta: due tipi, prima quelli già al tavolo.
    expect(tipiPerGruppo(4, c(2, 2, 0), c(2, 3, 2))).toEqual(['verde', 'nera']);
    // Tre tipi solo se proprio serve.
    expect(tipiPerGruppo(6, c(2, 2, 0), c(2, 2, 2))).toHaveLength(3);
    // Le sedie già ai tavoli si tengono: 1 + 2 per 5 (2 verdi e 1 senza braccioli, più 2 posti sul divanetto).
    const coppia = pren(['t-1', 't-2'], 5);
    const b = apparecchia(richiesta([coppia], [{ ids: coppia.tavoliIds, prenotazioneId: coppia.id }]));
    expect(b.sedieGruppi.map((q) => q.tipo).sort()).toEqual(['verde', 'verde', 'verde-senza']);
    // Meno persone delle sedie al tavolo: si tengono quelle di un tipo solo, se bastano.
    const pochi = pren(['t-1', 't-2'], 4);
    const e = apparecchia(richiesta([pochi], [{ ids: pochi.tavoliIds, prenotazioneId: pochi.id }]));
    expect(e.sedieGruppi.map((q) => q.tipo)).toEqual(['verde', 'verde']);
    // Nel disegno: 10 + 9 + 8 per 8 (tutte nere al tavolo) restano tutte nere se fuori ce n'è una.
    const greco = pren(['t-10', 't-9', 't-8'], 8);
    const a = apparecchia(richiesta([greco], [{ ids: greco.tavoliIds, prenotazioneId: greco.id }]));
    expect(new Set(a.sedieGruppi.map((q) => q.tipo)).size).toBeLessThanOrEqual(2);
  });

  it('i lati del tavolo girano con la rotazione', () => {
    expect(latoSullaPiantina('est', 0)).toBe('est');
    expect(latoSullaPiantina('est', 90)).toBe('sud');
    expect(latoSullaPiantina('nord', 270)).toBe('ovest');
    expect(latoSullaPiantina('ovest', 180)).toBe('est');
  });

  it('il seggiolone prende il posto di una sedia', () => {
    // 3 + 1 al 6 + 6b (6 sedie): 3 sedie e il seggiolone; le altre 2 restano libere, quella del seggiolone va fuori.
    const famiglia = pren(['t-6', 't-6b'], 3, { seggioloni: 1 });
    const a = apparecchia(richiesta([famiglia]));
    const alTavolo = [...a.sedieAlTavolo.values()].flat();
    expect(alTavolo.filter((x) => x === 'seggiolone')).toHaveLength(1);
    expect(alTavolo.filter((x) => x === 'libera')).toHaveLength(2);
    const fuoriSopra = (x: typeof a) => x.fuori.sopra.nera + x.fuori.sopra.verde + x.fuori.sopra['verde-senza'];
    expect(fuoriSopra(a)).toBe(2 + 3);
    // 5 + 1 al 6 + 6b: le 6 sedie tornano, il seggiolone ne sostituisce una che va fuori.
    const sei = apparecchia(richiesta([pren(['t-6', 't-6b'], 5, { seggioloni: 1 })]));
    expect([...sei.sedieAlTavolo.values()].flat().filter((x) => x === 'seggiolone')).toHaveLength(1);
    expect(fuoriSopra(sei)).toBe(2 + 1);
    // 2 + 1 all'8: 2 sedie e il seggiolone a capotavola, niente aggiuntiva da fuori.
    const piccola = pren(['t-8'], 2, { seggioloni: 1 });
    const b = apparecchia(richiesta([piccola]));
    expect(b.aggiuntiveUsate.get('t-8')).toBe(1);
    // Il seggiolone va al posto dell'aggiuntiva (l'ultima): nessuna sedia presa da fuori.
    expect(b.sedieAlTavolo.get('t-8')).toEqual(['nera', 'nera', 'seggiolone']);
    expect(fuoriSopra(b)).toBe(2);
    // In un gruppo: 7 persone e un seggiolone su 10 + 9 + 8: 7 sedie e il seggiolone a capotavola.
    const grande = pren(['t-10', 't-9', 't-8'], 7, { seggioloni: 1 });
    const c = apparecchia(richiesta([grande], [{ ids: grande.tavoliIds, prenotazioneId: grande.id }]));
    expect(c.sedieGruppi).toHaveLength(7);
    expect(c.seggioloniGruppi).toHaveLength(1);
    expect(['nord', 'sud']).toContain(c.seggioloniGruppi[0]!.lato);
  });

  it('il seggiolone al tavolo a muro: va fuori proprio la sedia che lascia il posto', () => {
    // Al tavolo 1 una verde con i braccioli e, per ultima, una verde senza: il seggiolone prende quella senza.
    const a = apparecchia(richiesta([pren(['t-1'], 2, { seggioloni: 1 })]));
    expect(a.sedieAlTavolo.get('t-1')).toEqual(['verde', 'seggiolone']);
    expect(a.fuori.sopra).toEqual({ nera: 0, verde: 0, 'verde-senza': 3 });
  });

  it('la sedia aggiuntiva si disegna del tipo che si è preso davvero', () => {
    // Nere fuori non ce ne sono: per il terzo all'8 si porta una verde senza braccioli, e così si disegna.
    const a = apparecchia(richiesta([pren(['t-8'], 3)]));
    expect(a.sedieAlTavolo.get('t-8')).toEqual(['nera', 'nera', 'verde-senza']);
    expect(a.fuori.sopra['verde-senza']).toBe(1);
  });

  it('due grandi a quadrato (45 + 46) per 10: 3 per lato lungo e 2 a ogni capo', () => {
    const bianchi = pren(['t-tavoloni-45', 't-tavoloni-46'], 10, { nome: 'Bianchi' });
    const a = apparecchia(richiesta([bianchi], [{ ids: bianchi.tavoliIds, prenotazioneId: bianchi.id }]));
    expect(a.sedieGruppi).toHaveLength(10);
    const perLato = (l: string) => a.sedieGruppi.filter((s) => s.lato === l).length;
    expect([perLato('ovest'), perLato('est'), perLato('nord'), perLato('sud')]).toEqual([3, 3, 2, 2]);
  });

  it('i posti attorno a 3 tavoli in colonna: prima i lati, poi i capotavola', () => {
    const r = { x: 0, y: 0, larghezza: 70, altezza: 210 };
    expect(postiAttorno(r, 6, 3).map((p) => p.lato).sort()).toEqual(['est', 'est', 'est', 'ovest', 'ovest', 'ovest']);
    expect(postiAttorno(r, 8, 3).filter((p) => p.lato === 'nord' || p.lato === 'sud')).toHaveLength(2);
  });
});

describe('sala tavoloni: solo verdi senza braccioli', () => {
  it('se mancano, si portano giù solo le verdi senza braccioli, mai nere o verdi con braccioli', () => {
    // Al 41 per 12: 6 fisse, 3 fuori giù, 2 verdi senza braccioli libere sopra; ne manca 1.
    const p = pren(['t-tavoloni-41'], 12, { nome: 'Fontana' });
    const a = apparecchia(richiesta([p]));
    expect(a.sedieGruppi).toHaveLength(12);
    expect(a.sedieGruppi.every((x) => x.tipo === 'verde-senza')).toBe(true);
    expect(a.fuori.sopra).toEqual({ nera: 0, verde: 0, 'verde-senza': 0 });
    expect(a.mancanti).toEqual([{ zona: 'tavoloni', tipo: 'verde-senza', quante: 1, perChi: ['Fontana'] }]);
  });

  it('anche scelte a mano, giù le sedie sono verdi senza braccioli', () => {
    const p = pren(['t-tavoloni-45'], 2, {
      sedie: { tavoliIds: ['t-tavoloni-45'], persone: 2, seggioloni: 0, lati: { nord: ['nera'], sud: ['verde'] } },
    });
    const a = apparecchia(richiesta([p]));
    expect(a.sedieGruppi.map((x) => x.tipo)).toEqual(['verde-senza', 'verde-senza']);
    expect(a.fuori.sopra).toEqual(SEDIE_FUORI_SOPRA_VUOTA);
    expect(a.mancanti).toEqual([]);
  });
});

const SEDIE_FUORI_SOPRA_VUOTA = { nera: 0, verde: 0, 'verde-senza': 2 };

describe('sedie scelte a mano', () => {
  it('ci sono esattamente le sedie scelte, lato per lato; quelle del tavolo in più vanno fuori', () => {
    // Al 10 (3 nere) per 2: una nera sopra e una verde con braccioli sotto.
    const p = pren(['t-10'], 2, {
      sedie: { tavoliIds: ['t-10'], persone: 2, seggioloni: 0, lati: { nord: ['nera'], sud: ['verde'] } },
    });
    const a = apparecchia(richiesta([p]));
    expect(a.tavoliInGruppo.has('t-10')).toBe(true);
    expect(a.sedieGruppi.map((x) => [x.lato, x.tipo])).toEqual([
      ['nord', 'nera'],
      ['sud', 'verde'],
    ]);
    // 2 nere del 10 tornano fuori; la verde si prende fuori (non ce ne sono libere): manca.
    expect(a.fuori.sopra.nera).toBe(2);
    expect(a.mancanti).toEqual([{ zona: 'sopra', tipo: 'verde', quante: 1, perChi: [p.nome] }]);
  });

  it('la verde che manca si prende da un altro tavolo che la ha libera', () => {
    const p = pren(['t-10'], 2, {
      sedie: { tavoliIds: ['t-10'], persone: 2, seggioloni: 0, lati: { nord: ['nera'], sud: ['verde'] } },
    });
    const altro = pren(['t-6', 't-6b'], 4);
    const a = apparecchia(richiesta([p, altro]));
    expect(a.mancanti).toEqual([]);
    expect([...a.sedieAlTavolo.values()].flat().filter((x) => x === 'spostata')).toHaveLength(1);
  });

  it('le sedie non usate restano al tavolo tratteggiate, si contano libere e possono andare a un altro tavolo', () => {
    // 6 + 6b per 4: le 4 verdi senza braccioli ai lati e le 2 verdi in testa rimesse ma non usate.
    const sedie = {
      tavoliIds: ['t-6', 't-6b'],
      persone: 4,
      seggioloni: 0,
      lati: {
        nord: ['verde-libera' as const],
        sud: ['verde-libera' as const],
        ovest: ['verde-senza' as const, 'verde-senza' as const],
        est: ['verde-senza' as const, 'verde-senza' as const],
      },
    };
    const sei = pren(['t-6', 't-6b'], 4, { sedie });
    const a = apparecchia(richiesta([sei]));
    expect(a.sedieGruppi).toHaveLength(6);
    expect(a.sedieGruppi.filter((x) => x.libera).map((x) => x.lato).sort()).toEqual(['nord', 'sud']);
    expect(a.fuori.sopra.verde).toBe(2);
    expect(a.mancanti).toEqual([]);
    // Al 10 servono 2 verdi con braccioli scelte a mano: si prendono le 2 non usate del 6, che lì spariscono.
    const dieci = pren(['t-10'], 2, {
      sedie: { tavoliIds: ['t-10'], persone: 2, seggioloni: 0, lati: { nord: ['verde'], sud: ['verde'] } },
    });
    const b = apparecchia(richiesta([sei, dieci]));
    expect(b.mancanti).toEqual([]);
    expect(b.sedieGruppi.filter((x) => x.tavoloId === 't-6' && x.libera)).toHaveLength(0);
    expect(b.fuori.sopra.verde).toBe(0);
  });

  it('una prenotazione non prende le sedie che ha lasciato libere lei stessa', () => {
    // Al 10 (3 nere) una verde usata e una verde non usata: la verde usata manca, non si prende quella non usata.
    const p = pren(['t-10'], 1, {
      sedie: { tavoliIds: ['t-10'], persone: 1, seggioloni: 0, lati: { nord: ['verde'], sud: ['verde-libera'] } },
    });
    const a = apparecchia(richiesta([p]));
    expect(a.mancanti).toEqual([{ zona: 'sopra', tipo: 'verde', quante: 2, perChi: [p.nome] }]);
    expect(a.sedieGruppi).toHaveLength(2);
  });

  it('il seggiolone va dove si è scelto', () => {
    const p = pren(['t-8'], 2, {
      seggioloni: 1,
      sedie: { tavoliIds: ['t-8'], persone: 2, seggioloni: 1, lati: { ovest: ['nera', 'nera'], est: ['seggiolone'] } },
    });
    const a = apparecchia(richiesta([p]));
    expect(a.seggioloniGruppi.map((x) => x.lato)).toEqual(['est']);
    expect(a.sedieGruppi).toHaveLength(2);
  });

  it('se cambiano tavoli o persone la scelta non vale più', () => {
    const sedie = { tavoliIds: ['t-10'], persone: 2, seggioloni: 0, lati: { nord: ['nera' as const] } };
    expect(sedieSceltePer(pren(['t-10'], 2, { sedie }))).toBe(sedie);
    expect(sedieSceltePer(pren(['t-10'], 3, { sedie }))).toBeUndefined();
    expect(sedieSceltePer(pren(['t-9'], 2, { sedie }))).toBeUndefined();
    expect(sedieSceltePer(pren(['t-10'], 2, { sedie, seggioloni: 1 }))).toBeUndefined();
  });

  it('le sedie di adesso, lato per lato, come punto di partenza', () => {
    const p = pren(['t-6', 't-6b'], 4);
    const a = apparecchia(richiesta([p]));
    const lati = latiAttuali(a, p, tutti);
    // Le 4 usate e, in testa, le 2 verdi lasciate libere ("non usate").
    expect(lati.nord.length + lati.sud.length + lati.est.length + lati.ovest.length).toBe(6);
    expect([...lati.est, ...lati.ovest].every((x) => x === 'verde-senza')).toBe(true);
    expect([...lati.nord, ...lati.sud]).toEqual(['verde-libera', 'verde-libera']);
    // Ai tavoli uniti: quelle disegnate attorno.
    const g = pren(['t-8', 't-9'], 6);
    const b = apparecchia(richiesta([g], [{ ids: g.tavoliIds, prenotazioneId: g.id }]));
    const lg = latiAttuali(b, g, tutti);
    expect(lg.nord.length + lg.sud.length + lg.est.length + lg.ovest.length).toBe(6);
  });

  it('lati come si vedono sullo schermo con la piantina girata, e ritorno', () => {
    const lati = { nord: [1, 2], sud: [3], est: [4, 5], ovest: [6] };
    // Sala principale in orizzontale (girata in senso antiorario): il lato destro della sala va in alto.
    const ccw = latiSulloSchermo(lati, -90);
    expect(ccw).toEqual({ nord: [4, 5], ovest: [2, 1], sud: [6], est: [3] });
    expect(latiNellaSala(ccw, -90)).toEqual(lati);
    // Sala tavoloni (in senso orario): il lato in alto va a destra.
    const cw = latiSulloSchermo(lati, 90);
    expect(cw.est).toEqual([1, 2]);
    expect(cw.nord).toEqual([6]);
    expect(cw.sud).toEqual([5, 4]);
    expect(latiNellaSala(cw, 90)).toEqual(lati);
    expect(latiSulloSchermo(lati, 0)).toEqual(lati);
  });
});
