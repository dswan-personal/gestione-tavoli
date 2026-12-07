import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { copiaDaRipristinare, elencoCopie, ErroreDatiPiuNuovi, MASSIMO_COPIE, ripristinaCopia, salvaCopia, versioneSalvata } from './copieSicurezza';
import { applicaMigrazioni } from './migrazioni';
import { creaDati } from './repository';
import { VERSIONE_SCHEMA, type SchemaDb } from './schema';

let n = 0;
const nomeNuovo = () => `copie-${Date.now()}-${n++}`;

/** Crea un database com'era a una versione precedente dello schema. */
async function databaseVecchio(nome: string, versione: number): Promise<void> {
  const db = await openDB<SchemaDb>(nome, versione, {
    upgrade(d, vecchia, _nuova, tx) {
      applicaMigrazioni(d, tx, vecchia, versione);
    },
  });
  db.close();
}

/** Simula l'apertura da parte di una versione più nuova dell'app. */
async function portaAVersione(nome: string, versione: number): Promise<void> {
  const db = await openDB(nome, versione);
  db.close();
}

const prenotazione = (nome: string) => ({ data: '2026-12-05', ora: '20:30', nome, persone: 2, tavoliIds: [], turno: 1 as const });

describe('versione salvata', () => {
  it('è 0 per un database che non esiste, e non lo crea', async () => {
    const nome = nomeNuovo();
    expect(await versioneSalvata(nome)).toBe(0);
    expect(await versioneSalvata(nome)).toBe(0);
  });

  it('è quella del database esistente', async () => {
    const nome = nomeNuovo();
    (await creaDati(nome)).chiudi();
    expect(await versioneSalvata(nome)).toBe(VERSIONE_SCHEMA);
  });
});

describe('copia prima del cambio di schema', () => {
  it('un database nuovo non fa copie', async () => {
    const nome = nomeNuovo();
    (await creaDati(nome)).chiudi();
    expect(await elencoCopie(nome)).toEqual([]);
  });

  it('salva i dati com’erano prima della conversione', async () => {
    const nome = nomeNuovo();
    await databaseVecchio(nome, VERSIONE_SCHEMA - 1);
    (await creaDati(nome)).chiudi();
    const copie = await elencoCopie(nome);
    expect(copie.map((c) => c.versioneSchema)).toEqual([VERSIONE_SCHEMA - 1]);
    const schema = copie[0]?.archivi.meta?.find((r) => (r as { chiave: string }).chiave === 'schema') as { versione: number };
    expect(schema.versione).toBe(VERSIONE_SCHEMA - 1);
    expect(copie[0]?.archivi.tavoli?.length).toBeGreaterThan(0);
  });

  it(`tiene solo le ${MASSIMO_COPIE} copie più recenti`, async () => {
    const nome = nomeNuovo();
    await databaseVecchio(nome, 10);
    for (const v of [10, 11, 12, 13]) {
      await portaAVersione(nome, v);
      await salvaCopia(nome, v);
    }
    expect((await elencoCopie(nome)).map((c) => c.versioneSchema)).toEqual([13, 12, 11]);
  });
});

describe('dati di una versione più nuova', () => {
  it('non si aprono: errore riconoscibile', async () => {
    const nome = nomeNuovo();
    (await creaDati(nome)).chiudi();
    await portaAVersione(nome, VERSIONE_SCHEMA + 1);
    await expect(creaDati(nome)).rejects.toBeInstanceOf(ErroreDatiPiuNuovi);
    await expect(creaDati(nome)).rejects.toMatchObject({ versioneDati: VERSIONE_SCHEMA + 1 });
  });

  it('si torna indietro ripristinando la copia fatta prima dell’aggiornamento', async () => {
    const nome = nomeNuovo();
    // Dati alla versione di adesso, con una prenotazione.
    const prima = await creaDati(nome);
    await prima.creaPrenotazione(prenotazione('Prima'));
    prima.chiudi();
    // Arriva una versione nuova: copia dei dati, conversione, nuova prenotazione.
    await salvaCopia(nome, VERSIONE_SCHEMA);
    await portaAVersione(nome, VERSIONE_SCHEMA + 1);
    await expect(creaDati(nome)).rejects.toBeInstanceOf(ErroreDatiPiuNuovi);

    // Si torna alla versione di adesso: la copia utilizzabile è quella giusta.
    const copia = await copiaDaRipristinare(nome);
    expect(copia?.versioneSchema).toBe(VERSIONE_SCHEMA);
    await ripristinaCopia(copia!, nome);

    const dopo = await creaDati(nome);
    expect(await dopo.getVersioneSchema()).toBe(VERSIONE_SCHEMA);
    expect((await dopo.getPrenotazioni('2026-12-05')).map((p) => p.nome)).toEqual(['Prima']);
    dopo.chiudi();
  });

  it('una copia più vecchia viene ripristinata e poi convertita allo schema attuale', async () => {
    const nome = nomeNuovo();
    await databaseVecchio(nome, VERSIONE_SCHEMA - 1);
    (await creaDati(nome)).chiudi(); // copia della versione precedente
    await portaAVersione(nome, VERSIONE_SCHEMA + 1);

    const copia = await copiaDaRipristinare(nome);
    expect(copia?.versioneSchema).toBe(VERSIONE_SCHEMA - 1);
    await ripristinaCopia(copia!, nome);
    const d = await creaDati(nome);
    expect(await d.getVersioneSchema()).toBe(VERSIONE_SCHEMA);
    expect(await d.getSale()).toHaveLength(3);
    d.chiudi();
  });

  it('una copia più nuova di questa versione non viene proposta', async () => {
    const nome = nomeNuovo();
    (await creaDati(nome)).chiudi();
    await portaAVersione(nome, VERSIONE_SCHEMA + 1);
    await salvaCopia(nome, VERSIONE_SCHEMA + 1);
    expect(await copiaDaRipristinare(nome)).toBeUndefined();
  });
});
