import { afterEach, describe, expect, it } from 'vitest';
import {
  IMPOSTAZIONI_INIZIALI,
  SALA_PRINCIPALE,
  SALA_SOTTERRANEA,
  TAVOLI_INIZIALI,
  UNIONI_INIZIALI,
} from '../data/datiIniziali';
import { creaDati, ErroreValidazione, type Dati } from '../data/repository';
import { VERSIONE_SCHEMA } from '../data/schema';
import type { Prenotazione } from '../data/tipi';
import {
  contenutoBackup,
  controllaBackup,
  creaFileBackup,
  giorniDa,
  leggiBackup,
  nomeFileBackup,
  serveBackup,
  type DatiBackup,
} from './backup';

const prenotazione: Prenotazione = {
  id: 'p1',
  data: '2026-12-05',
  ora: '20:30',
  nome: 'Rossi',
  persone: 4,
  tavoliIds: ['t-4', 't-4b'],
  turno: 1,
  stato: 'in_attesa',
  creataIl: '2026-12-01T10:00:00.000Z',
  modificataIl: '2026-12-01T10:00:00.000Z',
};

function datiProva(): DatiBackup {
  return {
    sale: [SALA_PRINCIPALE, SALA_SOTTERRANEA],
    tavoli: TAVOLI_INIZIALI,
    unioni: UNIONI_INIZIALI,
    prenotazioni: [prenotazione],
    serate: [{ data: '2026-12-05', doppioTurno: true, inizioTurno1: '19:30', inizioTurno2: '21:15', salaSottoAperta: true }],
    impostazioni: IMPOSTAZIONI_INIZIALI,
    eliminazioni: [
      { chiave: 'prenotazione:p-vecchia', tipo: 'prenotazione', id: 'p-vecchia', data: '2026-12-04', eliminataIl: '2026-12-04T22:00:00.000Z' },
    ],
  };
}

/** Copia profonda modificabile, come se arrivasse da un file. */
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function errori(grezzo: unknown): string[] {
  const e = controllaBackup(grezzo);
  return e.ok ? [] : e.errori;
}

describe('controllo dei backup', () => {
  it('accetta un backup valido', () => {
    const esito = controllaBackup(copia(creaFileBackup(datiProva())));
    expect(esito.ok).toBe(true);
    if (esito.ok) expect(esito.dati.prenotazioni[0]).toEqual(prenotazione);
  });

  it('rifiuta file che non sono backup di questa app', () => {
    expect(errori(null)).toHaveLength(1);
    expect(errori([])).toHaveLength(1);
    expect(errori({ app: 'altro', dati: {} })).toHaveLength(1);
    expect(leggiBackup('non è json')).toMatchObject({ ok: false });
  });

  it('rifiuta versioni più nuove o troppo vecchie', () => {
    const f = copia(creaFileBackup(datiProva()));
    expect(errori({ ...f, versioneSchema: VERSIONE_SCHEMA + 1 })[0]).toMatch(/più recente/);
    expect(errori({ ...f, versioneSchema: 26 })[0]).toMatch(/precedente/);
    expect(errori({ ...f, versioneSchema: 'tre' })).toHaveLength(1);
  });

  it('accetta i backup della versione 27 (prima del passaggio dei dati): nessuna eliminazione', () => {
    const f = copia(creaFileBackup(datiProva())) as unknown as { versioneSchema: number; dati: Record<string, unknown> };
    f.versioneSchema = 27;
    delete f.dati.eliminazioni;
    const esito = controllaBackup(f);
    expect(esito.ok).toBe(true);
    if (esito.ok) expect(esito.dati.eliminazioni).toEqual([]);
  });

  it('controlla le eliminazioni', () => {
    const f = copia(creaFileBackup(datiProva())) as unknown as { dati: { eliminazioni: Record<string, unknown>[] } };
    f.dati.eliminazioni[0]!.chiave = 'serata:2026-12-04';
    expect(errori(f)[0]).toMatch(/Eliminazione/);
  });

  it('scarta i campi sconosciuti', () => {
    const f = copia(creaFileBackup(datiProva())) as unknown as { dati: { prenotazioni: Record<string, unknown>[] } };
    f.dati.prenotazioni[0]!.__proto__malevolo = '<script>';
    f.dati.prenotazioni[0]!.extra = 123;
    const esito = controllaBackup(f);
    expect(esito.ok).toBe(true);
    if (esito.ok) {
      expect('extra' in esito.dati.prenotazioni[0]!).toBe(false);
      expect('__proto__malevolo' in esito.dati.prenotazioni[0]!).toBe(false);
    }
  });

  it('segnala record non validi con un riferimento leggibile', () => {
    const f = copia(creaFileBackup(datiProva()));
    f.dati.prenotazioni[0]!.persone = -3;
    f.dati.tavoli[0]!.sedute = [{ tipo: 'trono', lato: 'nord', quantita: 1 } as never];
    const e = errori(f);
    expect(e.some((x) => x.startsWith('Prenotazione Rossi del 2026-12-05'))).toBe(true);
    expect(e.some((x) => x.startsWith('Tavolo 1'))).toBe(true);
  });

  it('controlla i riferimenti tra tavoli, sale, unioni e prenotazioni', () => {
    const f = copia(creaFileBackup(datiProva()));
    f.dati.prenotazioni[0]!.tavoliIds = ['t-inesistente'];
    expect(errori(f)).toEqual(['Una prenotazione usa un tavolo che non esiste.']);
    const g = copia(creaFileBackup(datiProva()));
    g.dati.tavoli[0]!.salaId = 'nessuna';
    expect(errori(g)).toEqual(['Un tavolo appartiene a una sala che non esiste.']);
    const h = copia(creaFileBackup(datiProva()));
    h.dati.prenotazioni.push({ ...h.dati.prenotazioni[0]! });
    expect(errori(h)).toEqual(['Ci sono prenotazioni ripetute.']);
  });

  it('limita il numero di errori mostrati', () => {
    const f = copia(creaFileBackup(datiProva()));
    f.dati.prenotazioni = Array.from({ length: 30 }, (_, i) => ({ ...prenotazione, id: `p${i}`, persone: 0 }));
    const e = errori(f);
    expect(e).toHaveLength(11);
    expect(e[10]).toMatch(/altri 20/);
  });

  it('promemoria dopo 7 giorni o se non è mai stato fatto', () => {
    const adesso = new Date('2026-12-10T12:00:00Z');
    expect(serveBackup(undefined, adesso)).toBe(true);
    expect(serveBackup('2026-12-04T12:00:00Z', adesso)).toBe(false);
    expect(serveBackup('2026-12-03T12:00:00Z', adesso)).toBe(true);
    expect(giorniDa('non è una data', adesso)).toBeNull();
  });

  it('nome del file e riepilogo', () => {
    expect(nomeFileBackup(new Date(2026, 11, 1))).toBe('tavoli-backup-2026-12-01.json');
    expect(contenutoBackup(datiProva())).toBe('1 prenotazione, dal 2026-12-05 al 2026-12-05; 20 tavoli in 2 sale; 5 unioni.');
  });
});

describe('esportazione e importazione', () => {
  let aperti: Dati[] = [];
  afterEach(() => {
    aperti.forEach((d) => d.chiudi());
    aperti = [];
  });
  const nuovo = async () => {
    const d = await creaDati(`test-backup-${Date.now()}-${Math.random()}`);
    aperti.push(d);
    return d;
  };

  it('un backup esportato si reimporta identico in un altro database', async () => {
    const a = await nuovo();
    await a.creaPrenotazione({ ...prenotazione, telefono: '333 1234567' });
    await a.salvaSerata({ data: '2026-12-05', doppioTurno: true, inizioTurno1: '19:30', inizioTurno2: '21:15', salaSottoAperta: true });
    const esportati = await a.esporta();
    const letto = leggiBackup(JSON.stringify(creaFileBackup(esportati)));
    expect(letto.ok).toBe(true);
    if (!letto.ok) return;

    const b = await nuovo();
    await b.creaPrenotazione({ ...prenotazione, nome: 'Da sostituire' });
    await b.importa(letto.dati);
    const dopo = await b.esporta();
    const ordina = <T extends { id: string }>(l: T[]) => [...l].sort((x, y) => x.id.localeCompare(y.id));
    expect(ordina(dopo.prenotazioni)).toEqual(ordina(esportati.prenotazioni));
    expect(ordina(dopo.tavoli)).toEqual(ordina(esportati.tavoli));
    expect(dopo.serate).toEqual(esportati.serate);
    expect((await b.getPrenotazioni('2026-12-05')).map((p) => p.nome)).toEqual(['Rossi']);
  });

  it("un'importazione non valida non tocca i dati esistenti", async () => {
    const d = await nuovo();
    await d.creaPrenotazione(prenotazione);
    const rotti = { ...(await d.esporta()), tavoli: [] };
    await expect(d.importa(rotti)).rejects.toBeInstanceOf(ErroreValidazione);
    expect(await d.getPrenotazioni('2026-12-05')).toHaveLength(1);
    expect(await d.getTavoli()).toHaveLength(30);
  });
});

describe('dimensione del backup', () => {
  it('accetta file oltre i vecchi 20 MB e rifiuta solo oltre i 100 MB', () => {
    const grande = leggiBackup(' '.repeat(30 * 1024 * 1024) + 'x');
    expect(grande.ok).toBe(false);
    expect(!grande.ok && grande.errori.join()).not.toMatch(/troppo grande/);
    const troppo = leggiBackup(' '.repeat(100 * 1024 * 1024 + 1));
    expect(!troppo.ok && troppo.errori.join()).toMatch(/troppo grande/);
  });
});

describe('promemoria del backup durante il servizio', () => {
  const alle = (h: number, m = 0) => new Date(2026, 11, 17, h, m);
  it("non disturba da un'ora prima del 1° turno fino alle 6", async () => {
    const { inServizio } = await import('./backup');
    expect(inServizio(alle(15), '20:00')).toBe(false);
    expect(inServizio(alle(18, 59), '20:00')).toBe(false);
    expect(inServizio(alle(19), '20:00')).toBe(true);
    expect(inServizio(alle(23, 30), '20:00')).toBe(true);
    expect(inServizio(alle(2), '20:00')).toBe(true);
    expect(inServizio(alle(6), '20:00')).toBe(false);
  });
});
