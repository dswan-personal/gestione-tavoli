import { describe, expect, it } from 'vitest';
import type { Prenotazione } from '../data/tipi';
import { TAVOLI_INIZIALI } from '../data/datiIniziali';
import { erroriPrenotazione, erroriTavolo, erroriTurni, erroriUnione } from './validazione';

const base: Prenotazione = {
  id: 'p1',
  data: '2026-12-05',
  ora: '20:30',
  nome: 'Rossi',
  persone: 4,
  tavoliIds: ['t-6', 't-6b'],
  turno: 1,
  stato: 'in_attesa',
  creataIl: '2026-12-01T10:00:00.000Z',
  modificataIl: '2026-12-01T10:00:00.000Z',
};

describe('erroriPrenotazione', () => {
  it('accetta una prenotazione valida', () => {
    expect(erroriPrenotazione(base)).toEqual([]);
    expect(erroriPrenotazione({ ...base, telefono: '+39 333 123 4567', note: 'seggiolone' })).toEqual([]);
  });
  it('sedie scelte a mano: lati e posti conosciuti', () => {
    const sedie = { tavoliIds: ['t-6', 't-6b'], persone: 4, seggioloni: 0, lati: { nord: ['nera' as const], est: ['verde' as const, 'seggiolone' as const] } };
    expect(erroriPrenotazione({ ...base, sedie })).toEqual([]);
    expect(erroriPrenotazione({ ...base, sedie: { ...sedie, lati: { nord: ['nera-libera', 'verde-senza-libera'] } } })).toEqual([]);
    expect(erroriPrenotazione({ ...base, sedie: { ...sedie, lati: { nord: ['seggiolone-libera'] } as never } })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, sedie: { ...sedie, lati: { sopra: ['nera'] } as never } })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, sedie: { ...sedie, lati: { nord: ['sgabello'] } as never } })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, sedie: { ...sedie, persone: 0 } })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, sedie: 'tante' as never })).toHaveLength(1);
  });
  it('richiede nome, persone, data e ora validi', () => {
    expect(erroriPrenotazione({ ...base, nome: '   ' })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, persone: 0 })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, persone: 2.5 })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, data: '2026-13-01' })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, ora: '25:00' })).toHaveLength(1);
  });
  it('rifiuta telefono non valido, testi troppo lunghi e stati sconosciuti', () => {
    expect(erroriPrenotazione({ ...base, telefono: '<script>' })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, note: 'x'.repeat(501) })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, stato: 'boh' as Prenotazione['stato'] })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, turno: 3 as 1 })).toHaveLength(1);
  });
  it('rifiuta tavoli duplicati', () => {
    expect(erroriPrenotazione({ ...base, tavoliIds: ['t-1', 't-1'] })).toHaveLength(1);
  });
});

describe('erroriUnione', () => {
  const u = { id: 'u', nome: '6', tipo: 'standard' as const, tavoliIds: ['a', 'b'], postiMax: 6, postiIdeali: 6, divisibile: true };
  it('richiede almeno due tavoli e posti ideali ≤ massimi', () => {
    expect(erroriUnione(u)).toEqual([]);
    expect(erroriUnione({ ...u, tavoliIds: ['a'] })).toHaveLength(1);
    expect(erroriUnione({ ...u, postiIdeali: 7 })).toHaveLength(1);
  });
});

describe('erroriTurni', () => {
  it('il 2° turno deve iniziare dopo il 1°', () => {
    expect(erroriTurni({ doppioTurno: true, inizioTurno1: '20:00', inizioTurno2: '21:30' })).toEqual([]);
    expect(erroriTurni({ doppioTurno: true, inizioTurno1: '21:30', inizioTurno2: '20:00' })).toHaveLength(1);
  });
});

describe('seggioloni e sedie', () => {
  it('accetta da 0 a 20 seggioloni interi', () => {
    expect(erroriPrenotazione({ ...base, seggioloni: 1 })).toEqual([]);
    expect(erroriPrenotazione({ ...base, seggioloni: 0 })).toEqual([]);
    expect(erroriPrenotazione({ ...base, seggioloni: -1 })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, seggioloni: 1.5 })).toHaveLength(1);
    expect(erroriPrenotazione({ ...base, seggioloni: 21 })).toHaveLength(1);
  });
  it('accetta solo sedie nere o verdi, e il colore solo sulle sedie', () => {
    const t = TAVOLI_INIZIALI[0]!;
    expect(erroriTavolo(t)).toEqual([]);
    expect(erroriTavolo({ ...t, sedute: [{ tipo: 'sedia', lato: 'nord', quantita: 1, colore: 'rossa' as never }] })).toHaveLength(1);
    expect(erroriTavolo({ ...t, sedute: [{ tipo: 'divanetto', lato: 'nord', quantita: 1, colore: 'nera' }] })).toHaveLength(1);
    expect(erroriTavolo({ ...t, sedute: [{ tipo: 'sedia', lato: 'nord', quantita: 1, aggiuntiva: 'si' as never }] })).toHaveLength(1);
  });
});
