import { describe, expect, it } from 'vitest';
import { VERSIONE_SCHEMA } from '../data/schema';
import type { Prenotazione } from '../data/tipi';
import { base45, codifica, comprimi, daBase45, decodifica, fotogrammi, nuovoIdInvio, Raccoglitore, CARATTERI_PER_FOTOGRAMMA } from './qrAnimato';

const pren = (i: number): Prenotazione => ({
  id: `p-${i}`,
  data: '2026-12-05',
  ora: '20:00',
  nome: `Cliente ${i}`,
  persone: 2 + (i % 5),
  telefono: `333 12345${String(i).padStart(2, '0')}`,
  tavoliIds: [`t-${(i % 16) + 1}`],
  turno: 1,
  stato: 'in_attesa',
  creataIl: '2026-12-01T10:00:00.000Z',
  modificataIl: '2026-12-01T10:00:00.000Z',
});

describe('Base45', () => {
  it('esempi della RFC 9285', () => {
    expect(base45(new TextEncoder().encode('AB'))).toBe('BB8');
    expect(base45(new TextEncoder().encode('Hello!!'))).toBe('%69 VD92EX0');
    expect(new TextDecoder().decode(daBase45('QED8WEX0'))).toBe('ietf!');
  });

  it('andata e ritorno di byte qualsiasi; rifiuta testi non validi', () => {
    const b = crypto.getRandomValues(new Uint8Array(1001));
    expect(daBase45(base45(b))).toEqual(b);
    expect(() => daBase45('ab')).toThrow();
    expect(() => daBase45('GGW')).toThrow();
  });
});

describe('fotogrammi', () => {
  it('si raccolgono in qualsiasi ordine, anche ripetuti, e tornano il testo di partenza', () => {
    const testo = base45(crypto.getRandomValues(new Uint8Array(2000)));
    const id = nuovoIdInvio();
    const f = fotogrammi(testo, id);
    expect(f.length).toBe(Math.ceil(testo.length / CARATTERI_PER_FOTOGRAMMA));
    expect(f.every((x) => /^[0-9A-Z $%*+\-./:]+$/.test(x))).toBe(true);
    const r = new Raccoglitore();
    for (const x of [...f].reverse()) r.aggiungi(x);
    r.aggiungi(f[0]!);
    expect(r.completo).toBe(true);
    expect(r.testo()).toBe(testo);
  });

  it('ignora i QR di altro, e un invio nuovo ricomincia da capo', () => {
    const r = new Raccoglitore();
    expect(r.aggiungi('https://esempio.it')).toBe(false);
    const vecchio = fotogrammi('A'.repeat(1200), 'AAAA');
    r.aggiungi(vecchio[0]!);
    const nuovo = fotogrammi('B'.repeat(1200), 'BBBB');
    r.aggiungi(nuovo[1]!);
    expect(r.avanzamento).toEqual({ ricevuti: 1, totale: 3 });
  });
});

describe('messaggi', () => {
  it('dati di una serata piena: pochi fotogrammi, e tornano uguali', async () => {
    const prenotazioni = Array.from({ length: 40 }, (_, i) => pren(i));
    const testo = await codifica({ tipo: 'dati', riassunto: { '2026-12': 'abc.def' }, dati: { prenotazioni, serate: [], eliminazioni: [] }, fine: false });
    expect(fotogrammi(testo, 'AAAA').length).toBeLessThanOrEqual(10);
    const esito = await decodifica(testo);
    expect(esito.ok).toBe(true);
    if (esito.ok && esito.messaggio.tipo === 'dati') expect(esito.messaggio.dati.prenotazioni).toEqual(prenotazioni);
  });

  it('rifiuta versioni diverse dell’app e dati non validi', async () => {
    const altraVersione = base45(await comprimi(JSON.stringify({ app: 'gestionale-tavoli', versioneSchema: VERSIONE_SCHEMA - 1, tipo: 'riassunto', riassunto: {} })));
    expect(await decodifica(altraVersione)).toMatchObject({ ok: false, errore: expect.stringMatching(/versioni diverse/) });
    const sbagliati = await codifica({
      tipo: 'dati',
      riassunto: {},
      dati: { prenotazioni: [{ ...pren(1), persone: -3 }], serate: [], eliminazioni: [] },
      fine: true,
    });
    expect(await decodifica(sbagliati)).toMatchObject({ ok: false });
    expect(await decodifica('NON VALIDO')).toMatchObject({ ok: false });
  });

  it('scarta i campi sconosciuti', async () => {
    const testo = base45(
      await comprimi(
        JSON.stringify({
          app: 'gestionale-tavoli',
          versioneSchema: VERSIONE_SCHEMA,
          tipo: 'dati',
          riassunto: {},
          fine: false,
          dati: { prenotazioni: [{ ...pren(1), extra: '<script>' }], serate: [], eliminazioni: [] },
        }),
      ),
    );
    const esito = await decodifica(testo);
    expect(esito.ok && esito.messaggio.tipo === 'dati' && 'extra' in esito.messaggio.dati.prenotazioni[0]!).toBe(false);
  });
});
