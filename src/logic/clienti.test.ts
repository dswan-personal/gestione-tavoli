import { describe, expect, it } from 'vitest';
import type { Prenotazione } from '../data/tipi';
import { cercaClienti, chiaveCliente, clientiNoti, nomeOSenzaNome, nomeSulTavolo, normalizzaNome, segnalazioneTelefono, SENZA_NOME, tavoliUltimaVolta } from './clienti';

let n = 0;
function pren(over: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: `p${n++}`,
    data: '2026-12-05',
    ora: '20:00',
    nome: 'Marco',
    persone: 2,
    tavoliIds: [],
    turno: 1,
    stato: 'arrivato',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

describe('clienti noti', () => {
  it('riconosce lo stesso cliente ignorando maiuscole, accenti, spazi e simboli del telefono', () => {
    expect(normalizzaNome('  Nicolò   ROSSI ')).toBe('nicolo rossi');
    expect(chiaveCliente({ nome: 'Marco', telefono: '333 123 4567' })).toBe(chiaveCliente({ nome: 'marco ', telefono: '3331234567' }));
    expect(chiaveCliente({ nome: 'Marco', telefono: '333' })).not.toBe(chiaveCliente({ nome: 'Marco' }));
  });

  it("usa i dati dell'ultima prenotazione non cancellata e conta le volte", () => {
    const clienti = clientiNoti([
      pren({ data: '2026-11-01', persone: 4, ora: '21:00', note: 'vecchia' }),
      pren({ data: '2026-11-20', persone: 3, seggioloni: 1, ora: '20:30', note: 'allergico' }),
      pren({ data: '2026-11-25', persone: 8, stato: 'cancellata' }),
      pren({ nome: 'Anna', data: '2026-11-10' }),
    ]);
    const marco = clienti.find((c) => c.nome === 'Marco')!;
    expect(marco).toMatchObject({ persone: 3, seggioloni: 1, ora: '20:30', note: 'allergico', ultimaData: '2026-11-20', volte: 2 });
    expect(clienti).toHaveLength(2);
  });

  it('la ricerca parte da 2 lettere e mette prima i nomi che iniziano così', () => {
    const clienti = clientiNoti([
      pren({ nome: 'Ramarco' }),
      pren({ nome: 'Marco Bianchi' }),
      pren({ nome: 'Luca' }),
    ]);
    expect(cercaClienti(clienti, 'm')).toEqual([]);
    expect(cercaClienti(clienti, 'MAR').map((c) => c.nome)).toEqual(['Marco Bianchi', 'Ramarco']);
    expect(cercaClienti(clienti, 'bia').map((c) => c.nome)).toEqual(['Marco Bianchi']);
  });

  it("trova i tavoli dell'ultima volta solo nei giorni precedenti e se il cliente è venuto", () => {
    const oggi = pren({ data: '2026-12-05', stato: 'in_attesa' });
    const storico = [
      pren({ data: '2026-11-01', tavoliIds: ['t-1'] }),
      pren({ data: '2026-11-20', tavoliIds: ['t-12'] }),
      pren({ data: '2026-11-28', tavoliIds: ['t-3'], stato: 'non_presentato' }),
      pren({ data: '2026-12-05', tavoliIds: ['t-5'] }),
      pren({ data: '2026-11-30', tavoliIds: ['t-7'], nome: 'Anna' }),
      oggi,
    ];
    expect(tavoliUltimaVolta(oggi, storico)).toEqual(['t-12']);
    expect(tavoliUltimaVolta(pren({ nome: 'Nuovo' }), storico)).toEqual([]);
  });
});

describe('clienti senza nome', () => {
  it('il nome vuoto diventa "Senza nome", che non è un cliente da ricordare', () => {
    expect(nomeOSenzaNome('   ')).toBe(SENZA_NOME);
    expect(nomeOSenzaNome('  Marco   Rossi ')).toBe('Marco Rossi');
    const clienti = clientiNoti([pren({ nome: SENZA_NOME }), pren({ nome: 'senza nome' }), pren({ nome: 'Marco' })]);
    expect(clienti.map((c) => c.nome)).toEqual(['Marco']);
  });

  it('sul tavolo si scrive "S.N."', () => {
    expect(nomeSulTavolo(SENZA_NOME, 10)).toBe('S.N.');
    expect(nomeSulTavolo('Compleanno Fontana', 10)).toBe('Compleanno');
  });
});

describe('numeri da non riprendere', () => {
  const segnata = (over: Partial<Prenotazione> = {}) =>
    pren({ telefono: '333 123 4567', tag: ['da-non-riprendere'], motivoBlocco: 'Scortesi con il personale', data: '2026-11-20', ...over });

  it('riconosce lo stesso numero scritto in un altro modo, anche con +39', () => {
    const storico = [segnata()];
    expect(segnalazioneTelefono('+39 3331234567', storico)).toEqual({ data: '2026-11-20', nome: 'Marco', motivo: 'Scortesi con il personale' });
    expect(segnalazioneTelefono('333-123-4567', storico)?.data).toBe('2026-11-20');
  });

  it('non segnala numeri diversi, troppo corti o la prenotazione stessa', () => {
    const s = segnata();
    expect(segnalazioneTelefono('333 999 0000', [s])).toBeUndefined();
    expect(segnalazioneTelefono('123', [segnata({ telefono: '123' })])).toBeUndefined();
    expect(segnalazioneTelefono('333 123 4567', [s], s.id)).toBeUndefined();
    expect(segnalazioneTelefono('333 123 4567', [pren({ telefono: '333 123 4567' })])).toBeUndefined();
  });
});
