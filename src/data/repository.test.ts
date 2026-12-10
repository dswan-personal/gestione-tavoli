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
    expect((await d.getSale()).map((s) => s.nome)).toEqual(['Sala principale', 'Saletta', 'Sala tavoloni']);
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
  it('crea più prenotazioni insieme, o nessuna se una non è valida', async () => {
    const d = await dbNuovo();
    const create = await d.creaPrenotazioni([nuova({ nome: 'A', tavoliIds: [] }), nuova({ nome: ' B ', tavoliIds: [], seggioloni: 0 })]);
    expect(create.map((p) => p.nome)).toEqual(['A', 'B']);
    expect(new Set(create.map((p) => p.id)).size).toBe(2);
    expect(create[1]).not.toHaveProperty('seggioloni');
    await expect(d.creaPrenotazioni([nuova({ nome: 'C', tavoliIds: [] }), nuova({ nome: '', tavoliIds: [] })])).rejects.toBeInstanceOf(
      ErroreValidazione,
    );
    expect((await d.getPrenotazioni('2026-12-05')).map((p) => p.nome).sort()).toEqual(['A', 'B']);
  });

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

  it('le sedie scelte a mano si tolgono quando cambiano tavoli o persone', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova());
    const sedie = { tavoliIds: p.tavoliIds, persone: p.persone, seggioloni: 0, lati: { nord: Array(p.persone).fill('nera') } };
    const conSedie = await d.salvaPrenotazione({ ...p, sedie });
    expect(conSedie.sedie).toEqual(sedie);
    const piu = await d.salvaPrenotazione({ ...conSedie, persone: p.persone + 1 });
    expect(piu.sedie).toBeUndefined();
  });

  it('rifiuta dati non validi senza salvarli', async () => {
    const d = await dbNuovo();
    await expect(d.creaPrenotazione(nuova({ persone: 0 }))).rejects.toBeInstanceOf(ErroreValidazione);
    expect(await d.getPrenotazioni('2026-12-05')).toHaveLength(0);
  });

  it('"andati via": tiene l\'orario di arrivo, segna l\'uscita e libera il tavolo', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova());
    const arrivato = await d.salvaPrenotazione({ ...p, stato: 'arrivato' });
    const via = await d.salvaPrenotazione({ ...arrivato, stato: 'andato_via' });
    expect(via.arrivatoAlle).toBe(arrivato.arrivatoAlle);
    expect(via.andatoViaAlle).toBeTruthy();
    const ritorno = await d.salvaPrenotazione({ ...via, stato: 'arrivato' });
    expect(ritorno.andatoViaAlle).toBeUndefined();
    expect(ritorno.arrivatoAlle).toBe(arrivato.arrivatoAlle);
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

describe('tag delle prenotazioni', () => {
  it('salva i tag e il motivo, che resta solo con "da non riprendere"', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova({ tag: ['senza-glutine', 'da-non-riprendere'], motivoBlocco: '  Scortesi  ' }));
    expect(p.tag).toEqual(['senza-glutine', 'da-non-riprendere']);
    expect(p.motivoBlocco).toBe('Scortesi');
    const senza = await d.salvaPrenotazione({ ...p, tag: ['senza-glutine'] });
    expect(senza.motivoBlocco).toBeUndefined();
    const nessuno = await d.salvaPrenotazione({ ...senza, tag: [] });
    expect('tag' in nessuno).toBe(false);
  });

  it('rifiuta tag sconosciuti o ripetuti', async () => {
    const d = await dbNuovo();
    await expect(d.creaPrenotazione(nuova({ tag: ['vip' as never] }))).rejects.toBeInstanceOf(ErroreValidazione);
    await expect(d.creaPrenotazione(nuova({ tag: ['compleanno', 'compleanno'] }))).rejects.toBeInstanceOf(ErroreValidazione);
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

  it('disposizione solo per una serata: si salva, si annulla, e chi era su un tavolo tolto torna senza tavolo', async () => {
    const d = await dbNuovo();
    const saletta = await d.getTavoli('saletta');
    const extra = { ...saletta[0]!, id: 'sera-22', nome: '22' };
    const disposizione = { tavoli: [...saletta, extra], unioni: [] };
    expect(await d.salvaDisposizioneSerata('2026-12-05', 'saletta', disposizione)).toEqual([]);
    expect((await d.getSerata('2026-12-05')).disposizioni?.saletta?.tavoli).toHaveLength(5);
    // Le altre serate e la piantina di sempre non cambiano.
    expect((await d.getSerata('2026-12-06')).disposizioni).toBeUndefined();
    expect(await d.getTavoli('saletta')).toHaveLength(4);

    await d.creaPrenotazione(nuova({ nome: 'Sul 22', tavoliIds: ['sera-22'] }));
    await d.creaPrenotazione(nuova({ nome: 'Sul 18', tavoliIds: ['t-saletta-18'] }));
    expect(await d.salvaDisposizioneSerata('2026-12-05', 'saletta', null)).toEqual(['Sul 22']);
    const prenotazioni = await d.getPrenotazioni('2026-12-05');
    expect(prenotazioni.find((p) => p.nome === 'Sul 22')?.tavoliIds).toEqual([]);
    expect(prenotazioni.find((p) => p.nome === 'Sul 18')?.tavoliIds).toEqual(['t-saletta-18']);
    expect((await d.getSerata('2026-12-05')).disposizioni).toBeUndefined();
  });

  it("rifiuta una disposizione della serata con un tavolo di un'altra sala", async () => {
    const d = await dbNuovo();
    const [principale] = await d.getTavoli('sala-principale');
    await expect(d.salvaDisposizioneSerata('2026-12-05', 'saletta', { tavoli: [principale!], unioni: [] })).rejects.toBeInstanceOf(ErroreValidazione);
  });

  it('salva le modifiche di un tavolo', async () => {
    const d = await dbNuovo();
    const [t] = await d.getTavoli();
    await d.salvaTavolo({ ...t!, x: 100, postiIdeali: 3 });
    const agg = (await d.getTavoli()).find((x) => x.id === t!.id);
    expect(agg).toMatchObject({ x: 100, postiIdeali: 3 });
  });

  it('ripristina la piantina standard di una sala, senza perdere i tavoli già usati', async () => {
    const d = await dbNuovo();
    const [t1] = await d.getTavoli('sala-principale');
    // Modifiche a mano: un tavolo spostato, un'unione divisa, due tavoli aggiunti (uno usato in una prenotazione).
    await d.salvaTavolo({ ...t1!, x: 500, y: 500, rotazione: 90 });
    await d.eliminaUnione('u-6');
    for (const id of ['t-nuovo-1', 't-nuovo-2']) await d.salvaTavolo({ ...t1!, id, nome: id });
    await d.creaPrenotazione(nuova({ tavoliIds: ['t-nuovo-2'] }));
    await d.salvaUnione({ id: 'u-mia', nome: 'mia', tipo: 'frequente', tavoliIds: ['t-1', 't-2'], postiMax: 5, postiIdeali: 4, divisibile: true });

    expect(await d.ripristinaPiantina('sala-principale')).toEqual({ disattivati: 1 });
    const tavoli = await d.getTavoli('sala-principale');
    expect(tavoli.find((t) => t.id === t1!.id)).toEqual(t1);
    expect(tavoli.some((t) => t.id === 't-nuovo-1')).toBe(false);
    expect(tavoli.find((t) => t.id === 't-nuovo-2')?.attivo).toBe(false);
    const unioni = await d.getUnioni();
    expect(unioni.some((u) => u.id === 'u-6')).toBe(true);
    expect(unioni.some((u) => u.id === 'u-mia')).toBe(false);
    // Le altre sale non cambiano.
    expect(await d.getTavoli('saletta')).toHaveLength(4);
  });

  it('elimina un tavolo nuovo insieme alle sue unioni frequenti', async () => {
    const d = await dbNuovo();
    const [t] = await d.getTavoli();
    for (const id of ['t-x1', 't-x2']) await d.salvaTavolo({ ...t!, id, nome: id, salaId: 'sala-sotterranea' });
    await d.salvaUnione({ id: 'u-x', nome: 'X', tipo: 'frequente', tavoliIds: ['t-x1', 't-x2'], postiMax: 6, postiIdeali: 4, divisibile: true });
    await d.eliminaTavolo('t-x1');
    expect((await d.getTavoli()).some((x) => x.id === 't-x1')).toBe(false);
    expect((await d.getUnioni()).some((u) => u.id === 'u-x')).toBe(false);
    expect((await d.getTavoli()).some((x) => x.id === 't-x2')).toBe(true);
  });

  it('non elimina un tavolo di un tavolo doppio o già usato in una prenotazione', async () => {
    const d = await dbNuovo();
    await expect(d.eliminaTavolo('t-6')).rejects.toThrow(/tavolo doppio 6/);
    await d.creaPrenotazione(nuova({ tavoliIds: ['t-2'] }));
    await expect(d.eliminaTavolo('t-2')).rejects.toBeInstanceOf(ErroreValidazione);
    expect((await d.getTavoli()).some((x) => x.id === 't-6')).toBe(true);
    expect((await d.getTavoli()).some((x) => x.id === 't-2')).toBe(true);
  });
});

describe('tutta la sera', () => {
  it('salvando una prenotazione del 2° turno con tuttaSera il campo sparisce; al 1° resta', async () => {
    const d = await dbNuovo();
    const p1 = await d.creaPrenotazione(nuova({ turno: 1, tuttaSera: true }));
    expect(p1.tuttaSera).toBe(true);
    const p2 = await d.creaPrenotazione(nuova({ turno: 2, ora: '21:30' }));
    const salvata = await d.salvaPrenotazione({ ...p2, tuttaSera: true });
    expect('tuttaSera' in salvata).toBe(false);
    const riletta = (await d.getPrenotazioni('2026-12-05')).find((p) => p.id === p2.id)!;
    expect('tuttaSera' in riletta).toBe(false);
    const salvata1 = await d.salvaPrenotazione({ ...p1, nome: 'Altro' });
    expect(salvata1.tuttaSera).toBe(true);
  });
});

describe('passaggio dei dati tra due dispositivi', () => {
  it('eliminando una prenotazione la si ricorda, e il backup se la porta dietro', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova());
    await d.eliminaPrenotazione(p.id);
    const dati = await d.datiDaPassare();
    expect(dati.prenotazioni).toHaveLength(0);
    expect(dati.eliminazioni).toMatchObject([{ chiave: `prenotazione:${p.id}`, tipo: 'prenotazione', data: '2026-12-05' }]);
    expect((await d.esporta()).eliminazioni).toHaveLength(1);
  });

  it('le serate salvate hanno l’ora di modifica; rimesse come prima, si ricorda anche quello', async () => {
    const d = await dbNuovo();
    const s = await d.getSerata('2026-12-05');
    await d.salvaSerata({ ...s, doppioTurno: true });
    expect((await d.getSerata('2026-12-05')).modificataIl).toBeTruthy();
    await d.ripristinaSerata('2026-12-05');
    expect((await d.datiDaPassare()).eliminazioni.map((e) => e.chiave)).toEqual(['serata:2026-12-05']);
  });

  it('due dispositivi si scambiano i dati e finiscono uguali', async () => {
    const tablet = await dbNuovo();
    const telefono = await dbNuovo();
    const { riassunto, mesiDaMandare, datiDeiMesi } = await import('../logic/sincronia');

    const soloTablet = await tablet.creaPrenotazione(nuova({ nome: 'Tablet' }));
    const daEliminare = await tablet.creaPrenotazione(nuova({ nome: 'Da eliminare' }));
    // Il telefono ha avuto la prenotazione da eliminare con un passaggio precedente.
    await telefono.unisciDati({ prenotazioni: [daEliminare], serate: [], eliminazioni: [] });
    await tablet.eliminaPrenotazione(daEliminare.id);
    await telefono.creaPrenotazione(nuova({ nome: 'Telefono', data: '2027-01-08' }));

    // 1. Il telefono mostra il riassunto; 2. il tablet manda i mesi diversi; 3. il telefono risponde.
    const rTel = riassunto(await telefono.datiDaPassare());
    const daTablet = await tablet.datiDaPassare();
    const rTab = riassunto(daTablet);
    const esito1 = await telefono.unisciDati(datiDeiMesi(daTablet, mesiDaMandare(rTab, rTel)));
    expect(esito1.conteggi).toMatchObject({ nuove: 1, eliminate: 1 });
    const daTelefono = await telefono.datiDaPassare();
    await tablet.unisciDati(datiDeiMesi(daTelefono, mesiDaMandare(riassunto(daTelefono), rTab)));

    const nomi = async (d: Dati) => (await d.datiDaPassare()).prenotazioni.map((p) => p.nome).sort();
    expect(await nomi(tablet)).toEqual(['Tablet', 'Telefono']);
    expect(await nomi(telefono)).toEqual(['Tablet', 'Telefono']);
    expect(riassunto(await tablet.datiDaPassare())).toEqual(riassunto(await telefono.datiDaPassare()));
    expect(soloTablet.id).toBeTruthy();
  });

  it('rifiuta dati ricevuti non validi senza scrivere niente', async () => {
    const d = await dbNuovo();
    const p = await d.creaPrenotazione(nuova());
    await expect(d.unisciDati({ prenotazioni: [{ ...p, id: 'x', persone: -1 }], serate: [], eliminazioni: [] })).rejects.toBeInstanceOf(
      ErroreValidazione,
    );
    expect((await d.datiDaPassare()).prenotazioni).toHaveLength(1);
  });
});
