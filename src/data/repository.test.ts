import { afterEach, describe, expect, it } from 'vitest';
import { VERSIONE_SCHEMA } from './schema';
import { creaDati, ErroreValidazione, type Dati, type NuovaPrenotazione } from './repository';

let n = 0;
let aperti: Dati[] = [];

async function dbNuovo(): Promise<Dati> {
  const d = await creaDati(`test-${Date.now()}-${n++}`);
  aperti.push(d);
  return d;
}

afterEach(() => {
  aperti.forEach((d) => d.chiudi());
  aperti = [];
});

const nuova = (over: Partial<NuovaPrenotazione> = {}): NuovaPrenotazione => ({
  data: '2026-12-05',
  ora: '20:30',
  nome: 'Rossi',
  persone: 4,
  tavoliIds: ['t-6', 't-6b'],
  turno: 1,
  ...over,
});

describe('database nuovo', () => {
  it('salva la versione dello schema e i dati della sala principale', async () => {
    const d = await dbNuovo();
    expect(await d.getVersioneSchema()).toBe(VERSIONE_SCHEMA);
    expect((await d.getSale()).map((s) => s.nome)).toEqual(['Sala principale', 'Sala sotterranea']);
    const tavoli = await d.getTavoli('sala-principale');
    expect(tavoli).toHaveLength(20);
    expect(tavoli[0]?.nome).toBe('1');
    expect(await d.getUnioni()).toHaveLength(5);
  });

  it('non riscrive i dati iniziali quando il database viene riaperto', async () => {
    const nome = `test-riapri-${Date.now()}`;
    const d1 = await creaDati(nome);
    await d1.impostaTavoloAttivo('t-1', false);
    d1.chiudi();
    const d2 = await creaDati(nome);
    aperti.push(d2);
    const t1 = (await d2.getTavoli()).find((t) => t.id === 't-1');
    expect(t1?.attivo).toBe(false);
  });
});

describe('prenotazioni', () => {
  it('crea con id, stato e date, e pulisce i campi vuoti', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova({ nome: '  Bianchi ', telefono: '  ', note: '' }));
    expect(p.id).toBeTruthy();
    expect(p.stato).toBe('in_attesa');
    expect(p.nome).toBe('Bianchi');
    expect('telefono' in p).toBe(false);
    expect('note' in p).toBe(false);
  });

  it('restituisce le prenotazioni del giorno ordinate per orario (dopo mezzanotte in fondo)', async () => {
    const d = await dbNuovo();
    await d.creaPrenotazione(nuova({ ora: '21:30', nome: 'B' }));
    await d.creaPrenotazione(nuova({ ora: '00:15', nome: 'C' }));
    await d.creaPrenotazione(nuova({ ora: '20:00', nome: 'A' }));
    await d.creaPrenotazione(nuova({ data: '2026-12-06', nome: 'Altro giorno' }));
    expect((await d.getPrenotazioni('2026-12-05')).map((p) => p.nome)).toEqual(['A', 'B', 'C']);
  });

  it('filtra per intervallo di date', async () => {
    const d = await dbNuovo();
    for (const data of ['2026-11-30', '2026-12-01', '2026-12-07', '2026-12-08']) {
      await d.creaPrenotazione(nuova({ data }));
    }
    expect(await d.getPrenotazioniTra('2026-12-01', '2026-12-07')).toHaveLength(2);
  });

  it('rifiuta dati non validi senza salvarli', async () => {
    const d = await dbNuovo();
    await expect(d.creaPrenotazione(nuova({ persone: 0 }))).rejects.toBeInstanceOf(ErroreValidazione);
    expect(await d.getPrenotazioni('2026-12-05')).toHaveLength(0);
  });

  it('aggiorna stato e orario di arrivo, e toglie l\'arrivo se si annulla', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova());
    const arrivato = await d.salvaPrenotazione({ ...p, stato: 'arrivato', arrivatoAlle: new Date().toISOString() });
    expect(arrivato.arrivatoAlle).toBeTruthy();
    const annullato = await d.salvaPrenotazione({ ...arrivato, stato: 'in_attesa' });
    expect(annullato.arrivatoAlle).toBeUndefined();
    expect((await d.getPrenotazioni(p.data))[0]?.stato).toBe('in_attesa');
  });
});

describe('serate e turni', () => {
  it('usa i turni predefiniti finché la serata non viene personalizzata', async () => {
    const d = await dbNuovo();
    expect(await d.getSerata('2026-12-05')).toEqual({
      data: '2026-12-05',
      doppioTurno: false,
      inizioTurno1: '20:00',
      inizioTurno2: '21:30',
      salaSottoAperta: false,
    });
    await d.salvaSerata({ data: '2026-12-05', doppioTurno: true, inizioTurno1: '19:30', inizioTurno2: '21:15', salaSottoAperta: true });
    expect((await d.getSerata('2026-12-05')).doppioTurno).toBe(true);
    expect((await d.getSerata('2026-12-06')).doppioTurno).toBe(false);
    await d.ripristinaSerata('2026-12-05');
    expect((await d.getSerata('2026-12-05')).inizioTurno1).toBe('20:00');
  });

  it('i turni predefiniti si cambiano dalle impostazioni', async () => {
    const d = await dbNuovo();
    const imp = await d.getImpostazioni();
    await d.salvaImpostazioni({ ...imp, turniPredefiniti: { doppioTurno: true, inizioTurno1: '19:45', inizioTurno2: '21:45' } });
    expect((await d.getSerata('2026-12-10')).inizioTurno2).toBe('21:45');
  });
});

describe('tavoli e unioni', () => {
  it('rifiuta un\'unione con un tavolo inesistente', async () => {
    const d = await dbNuovo();
    await expect(
      d.salvaUnione({ id: 'u-x', nome: 'X', tipo: 'frequente', tavoliIds: ['t-1', 't-999'], postiMax: 5, postiIdeali: 4, divisibile: false }),
    ).rejects.toBeInstanceOf(ErroreValidazione);
  });

  it('salva le modifiche di un tavolo', async () => {
    const d = await dbNuovo();
    const [t] = await d.getTavoli();
    await d.salvaTavolo({ ...t!, x: 100, postiIdeali: 3 });
    const agg = (await d.getTavoli()).find((x) => x.id === t!.id);
    expect(agg).toMatchObject({ x: 100, postiIdeali: 3 });
  });
});
