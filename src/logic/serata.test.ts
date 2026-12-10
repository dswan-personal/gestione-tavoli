import { describe, expect, it } from 'vitest';
import { TAVOLI_INIZIALI, UNIONI_INIZIALI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import { corrispondeRicerca, minutiRitardo, oraArrotondata, oraAttuale, prenotazioniAltroTurno, riepilogoSerata, secondoTurnoDopoAndatiVia } from './serata';

let n = 0;
function pren(tavoli: string[], over: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: `p${n++}`,
    data: '2026-12-05',
    ora: '20:00',
    nome: 'X',
    persone: 2,
    tavoliIds: tavoli.map((t) => `t-${t}`),
    turno: 1,
    stato: 'in_attesa',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

describe('riepilogo della serata', () => {
  it('sala vuota: 16 tavoli come li contano i camerieri', () => {
    const r = riepilogoSerata([], 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r.tavoliTotali).toBe(16);
    expect(r.tavoliLiberi).toBe(16);
    expect(r.personeAttese).toBe(0);
  });

  it('conta persone e tavoli per stato e turno', () => {
    const lista = [
      pren(['2'], { persone: 2 }),
      pren(['6', '6b'], { persone: 6, stato: 'arrivato' }),
      pren(['8'], { persone: 3, stato: 'non_presentato' }),
      pren(['9'], { persone: 3, stato: 'cancellata' }),
      pren(['1'], { persone: 2, turno: 2 }),
      pren([], { persone: 4 }),
    ];
    const r = riepilogoSerata(lista, 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r).toMatchObject({
      personeAttese: 6,
      personeArrivate: 6,
      prenotazioniDaArrivare: 2,
      prenotazioniArrivate: 1,
      nonPresentati: 1,
      daAssegnare: 1,
      tavoliLiberi: 14,
    });
  });

  it("a tavola: solo chi è arrivato e non è ancora andato via", () => {
    const lista = [pren(['2'], { persone: 2, stato: 'arrivato' }), pren(['3'], { persone: 4, stato: 'andato_via' })];
    const r = riepilogoSerata(lista, 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r.personeATavola).toBe(2);
    expect(r.personeArrivate).toBe(6);
  });

  it('un doppio diviso conta come due tavoli', () => {
    const r = riepilogoSerata([pren(['7'])], 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r.tavoliTotali).toBe(17);
    expect(r.tavoliLiberi).toBe(16);
  });

  it('i tavoli uniti per una prenotazione contano come un tavolo solo', () => {
    // 10 + 9 + 8 per un gruppo: da 16 tavoli a 14.
    const r = riepilogoSerata([pren(['10', '9', '8'], { persone: 8 })], 1, TAVOLI_INIZIALI, UNIONI_INIZIALI);
    expect(r.tavoliTotali).toBe(14);
    expect(r.tavoliLiberi).toBe(13);
  });

  it("un'unione con i tavoli attaccati conta come un tavolo solo, anche libera", () => {
    const [a, b] = TAVOLI_INIZIALI.filter((t) => t.nome === '9' || t.nome === '8');
    const attaccato = { ...b!, x: a!.x + a!.larghezza, y: a!.y };
    const tavoli = TAVOLI_INIZIALI.map((t) => (t.id === b!.id ? attaccato : t));
    const u = { id: 'u', nome: '8', tipo: 'frequente' as const, tavoliIds: [a!.id, b!.id], postiMax: 8, postiIdeali: 6, divisibile: true };
    expect(riepilogoSerata([], 1, tavoli, [...UNIONI_INIZIALI, u]).tavoliTotali).toBe(15);
    // Se i tavoli sono staccati, l'unione è solo un suggerimento: restano due.
    expect(riepilogoSerata([], 1, TAVOLI_INIZIALI, [...UNIONI_INIZIALI, u]).tavoliTotali).toBe(16);
  });

  it('ignora i tavoli disattivati', () => {
    const tavoli = TAVOLI_INIZIALI.map((t) => (t.nome === '12' ? { ...t, attivo: false } : t));
    expect(riepilogoSerata([], 1, tavoli, UNIONI_INIZIALI).tavoliTotali).toBe(15);
  });
});

describe('ritardi e orari', () => {
  it('in ritardo solo se in attesa e oltre 15 minuti, anche dopo mezzanotte', () => {
    expect(minutiRitardo(pren([], { ora: '20:00' }), '20:15')).toBe(0);
    expect(minutiRitardo(pren([], { ora: '20:00' }), '20:20')).toBe(20);
    expect(minutiRitardo(pren([], { ora: '20:00', stato: 'arrivato' }), '21:00')).toBe(0);
    expect(minutiRitardo(pren([], { ora: '23:50' }), '00:10')).toBe(20);
  });

  it('formatta l\'ora attuale e la arrotonda ai 5 minuti', () => {
    expect(oraAttuale(new Date(2026, 11, 5, 9, 7))).toBe('09:07');
    expect(oraArrotondata(new Date(2026, 11, 5, 20, 33))).toBe('20:35');
    expect(oraArrotondata(new Date(2026, 11, 5, 23, 58))).toBe('00:00');
  });
});

describe('ricerca della prenotazione', () => {
  it('per una parte del nome, senza maiuscole né accenti, o per il telefono', () => {
    const p = { nome: 'Compleanno Nicolò Fontana', telefono: '+39 333 123 4567' };
    expect(corrispondeRicerca(p, 'fontana')).toBe(true);
    expect(corrispondeRicerca(p, 'NICOLO')).toBe(true);
    expect(corrispondeRicerca(p, '  ')).toBe(true);
    expect(corrispondeRicerca(p, 'rossi')).toBe(false);
    expect(corrispondeRicerca(p, '1234')).toBe(true);
    expect(corrispondeRicerca(p, '99')).toBe(false);
    expect(corrispondeRicerca({ nome: 'Rossi' }, '333')).toBe(false);
  });
});

describe('tavoli con una prenotazione per turno', () => {
  it("trova i tavoli presi in tutti e due i turni, con la prenotazione dell'altro turno", () => {
    const primo = pren(['2'], { nome: 'Rossi' });
    const secondo = pren(['2'], { nome: 'Bianchi', turno: 2, ora: '21:30' });
    const soloPrimo = pren(['3']);
    const soloSecondo = pren(['8'], { turno: 2 });
    const lista = [primo, secondo, soloPrimo, soloSecondo];
    expect([...prenotazioniAltroTurno(lista, 1)]).toEqual([['t-2', secondo]]);
    expect([...prenotazioniAltroTurno(lista, 2)]).toEqual([['t-2', primo]]);
  });

  it('chi resta tutta la sera non conta come due prenotazioni', () => {
    const lista = [pren(['6', '6b'], { tuttaSera: true })];
    expect(prenotazioniAltroTurno(lista, 1).size).toBe(0);
    expect(prenotazioniAltroTurno(lista, 2).size).toBe(0);
  });

  it('cancellate e non presentati non occupano il tavolo', () => {
    const lista = [pren(['2']), pren(['2'], { turno: 2, stato: 'cancellata' })];
    expect(prenotazioniAltroTurno(lista, 1).size).toBe(0);
  });
});

describe('piantina del 1° turno dopo "Andati via"', () => {
  it('sul tavolo lasciato da chi è andato via si mostra la prenotazione del 2° turno', () => {
    const bianchi = pren(['2'], { nome: 'Bianchi', turno: 2, ora: '21:30' });
    const neri = pren(['6', '6b'], { nome: 'Neri', turno: 2, ora: '21:30' });
    const lista = [
      pren(['2'], { nome: 'Rossi', stato: 'andato_via' }),
      bianchi,
      pren(['6', '6b'], { nome: 'Verdi', stato: 'andato_via' }),
      neri,
      pren(['3'], { stato: 'andato_via' }),
    ];
    expect([...secondoTurnoDopoAndatiVia(lista)]).toEqual([
      ['t-2', bianchi],
      ['t-6', neri],
      ['t-6b', neri],
    ]);
  });

  it('finché quelli del 1° turno sono seduti, o se non sono venuti, il tavolo resta loro', () => {
    const lista = [
      pren(['2'], { stato: 'arrivato' }),
      pren(['2'], { turno: 2 }),
      pren(['8'], { stato: 'non_presentato' }),
      pren(['8'], { turno: 2 }),
    ];
    expect(secondoTurnoDopoAndatiVia(lista).size).toBe(0);
  });

  it('se sul tavolo lasciato si siede un altro cliente del 1° turno, si vede lui', () => {
    const lista = [pren(['2'], { stato: 'andato_via' }), pren(['2'], { stato: 'arrivato' }), pren(['2'], { turno: 2 })];
    expect(secondoTurnoDopoAndatiVia(lista).size).toBe(0);
  });
});
