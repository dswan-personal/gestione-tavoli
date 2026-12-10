import { describe, expect, it } from 'vitest';
import { dataRicordata, ricordaData } from './dataVista';

describe('data guardata tra Serata e Prenotazioni', () => {
  it('ricorda il giorno per qualche ora, poi torna a niente', () => {
    const t = 1_000_000;
    ricordaData('2026-12-17', t);
    expect(dataRicordata(t + 60_000)).toBe('2026-12-17');
    expect(dataRicordata(t + 4 * 60 * 60 * 1000)).toBeNull();
  });
});
