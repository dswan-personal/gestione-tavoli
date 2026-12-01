import { describe, expect, it } from 'vitest';
import { dataLocale, isData, isOra, minutiSerata, turnoPerOra } from './date';

describe('isData', () => {
  it('accetta date valide', () => {
    expect(isData('2026-12-01')).toBe(true);
    expect(isData('2028-02-29')).toBe(true);
  });
  it('rifiuta date inesistenti o mal formattate', () => {
    expect(isData('2026-02-30')).toBe(false);
    expect(isData('2027-02-29')).toBe(false);
    expect(isData('1/12/2026')).toBe(false);
    expect(isData(20261201)).toBe(false);
  });
});

describe('isOra', () => {
  it('accetta HH:MM', () => {
    expect(isOra('20:00')).toBe(true);
    expect(isOra('00:30')).toBe(true);
  });
  it('rifiuta orari non validi', () => {
    expect(isOra('24:00')).toBe(false);
    expect(isOra('9:30')).toBe(false);
    expect(isOra('20:60')).toBe(false);
  });
});

describe('dataLocale', () => {
  it('usa la data locale, non UTC', () => {
    expect(dataLocale(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('minutiSerata', () => {
  it('mette gli orari dopo mezzanotte in fondo alla serata', () => {
    expect(minutiSerata('00:15')).toBeGreaterThan(minutiSerata('23:30'));
    expect(minutiSerata('20:00')).toBe(1200);
  });
});

describe('turnoPerOra', () => {
  const doppio = { doppioTurno: true, inizioTurno1: '20:00', inizioTurno2: '21:30' };
  it('con turno unico è sempre 1', () => {
    expect(turnoPerOra('22:00', { ...doppio, doppioTurno: false })).toBe(1);
  });
  it('con doppio turno divide sull\'inizio del 2° turno', () => {
    expect(turnoPerOra('20:00', doppio)).toBe(1);
    expect(turnoPerOra('21:29', doppio)).toBe(1);
    expect(turnoPerOra('21:30', doppio)).toBe(2);
    expect(turnoPerOra('22:15', doppio)).toBe(2);
  });
});
