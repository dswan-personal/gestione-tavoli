import { describe, expect, it } from 'vitest';
import type { Prenotazione } from '../data/tipi';
import { confrontaAgenda, correggiRiga, leggiAgenda, normalizzaOra, prenotazioniDaAgenda, type RigaAgenda } from './importaAgenda';

const turni = { doppioTurno: true, inizioTurno1: '20:00', inizioTurno2: '21:30' };

function righe(testo: string): RigaAgenda[] {
  const e = leggiAgenda(testo);
  if (!e.ok) throw new Error(e.errori.join(' '));
  return e.righe;
}

const esempio = `Ecco il file:
\`\`\`json
{
  "formato": "agenda-prenotazioni",
  "versione": 1,
  "data": "2026-12-12",
  "prenotazioni": [
    { "ora": "20:00", "nome": "Rossi", "persone": 4, "telefono": "333 1234567" },
    { "ora": "20.30", "nome": "Bianchi", "persone": "3+1", "note": "compleanno bimbo", "tag": ["Compleanno"] },
    { "ora": "21:30", "nome": "Verdi", "persone": 12, "seggioloni": 2, "tag": ["giro pizza", "senza_glutine"] }
  ]
}
\`\`\`
Fammi sapere se va bene.`;

describe('leggiAgenda', () => {
  it('legge il blocco generato dall\'AI anche con testo attorno', () => {
    const e = leggiAgenda(esempio);
    expect(e.ok).toBe(true);
    if (!e.ok) return;
    expect(e.data).toBe('2026-12-12');
    expect(e.righe).toHaveLength(3);
    expect(e.righe.every((r) => r.errori.length === 0)).toBe(true);
    expect(e.righe[0]!.campi).toEqual({ ora: '20:00', nome: 'Rossi', persone: 4, seggioloni: 0, telefono: '333 1234567', tag: [] });
    expect(e.righe[1]!.campi).toMatchObject({ ora: '20:30', persone: 3, seggioloni: 1, tag: ['compleanno'] });
    expect(e.righe[2]!.campi).toMatchObject({ persone: 12, seggioloni: 2, tag: ['giro-pizza', 'senza-glutine'] });
  });

  it('accetta anche un elenco semplice, senza data', () => {
    const e = leggiAgenda('[{"ora":"21","nome":"Neri","persone":2}]');
    expect(e.ok && e.data).toBe(undefined);
    expect(e.ok && e.righe[0]!.campi?.ora).toBe('21:00');
  });

  it('rifiuta testi vuoti, non JSON, troncati o di un altro formato', () => {
    expect(leggiAgenda('   ').ok).toBe(false);
    expect(leggiAgenda('ciao, non ho capito la foto').ok).toBe(false);
    expect(leggiAgenda('{"prenotazioni": [{"nome": "Rossi"').ok).toBe(false);
    expect(leggiAgenda('{"formato":"altro","prenotazioni":[{"nome":"A","ora":"20:00","persone":2}]}').ok).toBe(false);
    expect(leggiAgenda('{"versione":2,"prenotazioni":[{"nome":"A","ora":"20:00","persone":2}]}').ok).toBe(false);
    expect(leggiAgenda('{"prenotazioni":[]}').ok).toBe(false);
    expect(leggiAgenda('{"data":"2026-12-12"}').ok).toBe(false);
    expect(leggiAgenda('x'.repeat(300_000)).ok).toBe(false);
  });

  it('segna gli errori riga per riga senza bloccare le altre', () => {
    const r = righe(
      JSON.stringify({
        prenotazioni: [
          { ora: '20:00', persone: 2 },
          { nome: 'Senza ora', persone: 2 },
          { nome: 'Ora strana', ora: '25:99', persone: 2 },
          { nome: 'Zero', ora: '20:00', persone: 0 },
          { nome: 'Testo', ora: '20:00', persone: 'quattro' },
          'non è un oggetto',
          { nome: 'Buona', ora: '20:00', persone: 2 },
        ],
      }),
    );
    expect(r.map((x) => x.errori.length > 0)).toEqual([true, true, true, true, true, true, false]);
    expect(r.filter((x) => x.campi)).toHaveLength(1);
    expect(r[1]!.errori[0]).toMatch(/orario/);
  });

  it('sistema i valori recuperabili con un avviso', () => {
    const [r] = righe(
      JSON.stringify([
        {
          nome: '  Mario   Rossi ',
          ora: '8:30',
          persone: 4,
          seggioloni: 99,
          telefono: 'chiamare dopo',
          note: 'x'.repeat(600),
          tag: ['da non riprendere', 'aperitivo', 'menu fisso'],
          dubbio: 'potrebbe essere 9 persone',
          campoSconosciuto: '<script>',
        },
      ]),
    );
    expect(r!.campi).toMatchObject({ nome: 'Mario Rossi', ora: '20:30', seggioloni: 0, tag: ['menu-fisso'] });
    expect(r!.campi!.telefono).toBeUndefined();
    expect(r!.campi!.note).toHaveLength(500);
    expect(r!.campi).not.toHaveProperty('campoSconosciuto');
    const avvisi = r!.avvisi.join(' | ');
    expect(avvisi).toMatch(/20:30/);
    expect(avvisi).toMatch(/Seggioloni/);
    expect(avvisi).toMatch(/Telefono/);
    expect(avvisi).toMatch(/accorciate/);
    expect(avvisi).toMatch(/solo dall'app/);
    expect(avvisi).toMatch(/aperitivo/);
    expect(avvisi).toMatch(/Dubbio: potrebbe essere 9 persone/);
  });

  it('ignora una data non valida con un avviso', () => {
    const e = leggiAgenda('{"data":"2026-02-30","prenotazioni":[{"nome":"A","ora":"20:00","persone":2}]}');
    expect(e.ok && e.data).toBe(undefined);
    expect(e.ok && e.avvisi).toHaveLength(1);
  });
});

describe('normalizzaOra', () => {
  it('capisce i modi di scrivere l\'ora', () => {
    expect(normalizzaOra('20:30').ora).toBe('20:30');
    expect(normalizzaOra('20,30').ora).toBe('20:30');
    expect(normalizzaOra('20h30').ora).toBe('20:30');
    expect(normalizzaOra('2030').ora).toBe('20:30');
    expect(normalizzaOra(21).ora).toBe('21:00');
    expect(normalizzaOra('00:15')).toEqual({ ora: '00:15' });
    expect(normalizzaOra('9.15')).toMatchObject({ ora: '21:15' });
    expect(normalizzaOra('13:00').avviso).toMatch(/insolito/);
    expect(normalizzaOra('24:00').ora).toBeUndefined();
    expect(normalizzaOra('tardi').ora).toBeUndefined();
    expect(normalizzaOra(null).ora).toBeUndefined();
  });
});

function prenotazione(over: Partial<Prenotazione>): Prenotazione {
  return {
    id: 'p1',
    data: '2026-12-12',
    ora: '20:00',
    nome: 'Rossi',
    persone: 4,
    tavoliIds: [],
    turno: 1,
    stato: 'in_attesa',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

describe('confrontaAgenda', () => {
  it('segnala le prenotazioni già inserite, le righe ripetute e i numeri bloccati', () => {
    const r = righe(
      JSON.stringify([
        { nome: 'rossi', ora: '20:00', persone: 4 },
        { nome: 'Gialli', ora: '21:00', persone: 2, telefono: '+39 333 9999999' },
        { nome: 'Gialli', ora: '21:00', persone: 2 },
        { nome: 'Annullato', ora: '20:00', persone: 2 },
      ]),
    );
    const delGiorno = [prenotazione({}), prenotazione({ id: 'p2', nome: 'Annullato', stato: 'cancellata' })];
    const storico = [
      ...delGiorno,
      prenotazione({ id: 'p3', data: '2026-11-01', nome: 'G.', telefono: '3339999999', tag: ['da-non-riprendere'], motivoBlocco: 'non venuti' }),
    ];
    const c = confrontaAgenda(r, delGiorno, storico);
    expect(c[0]!.giaPresente).toBe(true);
    expect(c[0]!.avvisi[0]).toMatch(/già inserita/);
    expect(c[1]!.avvisi.join()).toMatch(/da non riprendere.*non venuti/);
    expect(c[2]!.avvisi.join()).toMatch(/riga 2/);
    expect(c[3]!.giaPresente).toBe(false);
  });
});

describe('prenotazioniDaAgenda', () => {
  it('crea le prenotazioni nel giorno scelto, con il turno dall\'orario e senza tavolo', () => {
    const nuove = prenotazioniDaAgenda(righe(esempio), '2026-12-13', turni);
    expect(nuove).toHaveLength(3);
    expect(nuove.map((p) => p.turno)).toEqual([1, 1, 2]);
    expect(nuove.every((p) => p.data === '2026-12-13' && p.tavoliIds.length === 0 && p.stato === 'in_attesa')).toBe(true);
    expect(nuove[1]).toMatchObject({ seggioloni: 1, tag: ['compleanno'], note: 'compleanno bimbo' });
    expect(nuove[0]).not.toHaveProperty('tag');
  });

  it('salta le righe con errori', () => {
    const r = righe('[{"nome":"A","ora":"20:00","persone":2},{"nome":"B"}]');
    expect(prenotazioniDaAgenda(r, '2026-12-13', { ...turni, doppioTurno: false })).toHaveLength(1);
  });
});

describe('prenotazioniDaAgenda: tutta la sera', () => {
  const r = righe('[{"nome":"Grandi","ora":"20:00","persone":12},{"nome":"Piccoli","ora":"20:00","persone":4},{"nome":"Tardi","ora":"21:30","persone":12}]');

  it('il gruppo grande del 1° turno resta tutta la sera; piccolo o del 2° turno no', () => {
    const nuove = prenotazioniDaAgenda(r, '2026-12-13', turni, 10);
    expect(nuove[0]).toMatchObject({ turno: 1, tuttaSera: true });
    expect(nuove[1]).not.toHaveProperty('tuttaSera');
    expect(nuove[2]).toMatchObject({ turno: 2 });
    expect(nuove[2]).not.toHaveProperty('tuttaSera');
  });

  it('senza soglia nessuno resta tutta la sera', () => {
    expect(prenotazioniDaAgenda(r, '2026-12-13', turni).some((p) => 'tuttaSera' in p)).toBe(false);
  });
});

describe('PROMPT_AGENDA.md', () => {
  it("l'esempio del prompt è accettato dall'app", async () => {
    const { default: prompt } = await import('../../PROMPT_AGENDA.md?raw');
    const e = leggiAgenda(prompt.slice(prompt.indexOf('```json')));
    expect(e.ok).toBe(true);
    expect(e.ok && e.righe.every((r) => r.errori.length === 0 && r.avvisi.length === 0)).toBe(true);
  });
});

describe('correggiRiga', () => {
  it('parte dai valori letti e ricontrolla la riga corretta a mano', () => {
    const [r] = righe('[{"nome":"Terisa","ora":"8.30","persone":"3+1","telefono":"333 1234567","tag":["compleanno"],"dubbio":"forse Teresa"}]');
    expect(r!.valori).toEqual({ ora: '20:30', nome: 'Terisa', persone: '3', seggioloni: '1', telefono: '333 1234567', note: '', tag: ['compleanno'] });
    const c = correggiRiga(r!.numero, { ...r!.valori, nome: 'Teresa', persone: '5' });
    expect(c.corretta).toBe(true);
    expect(c.campi).toMatchObject({ nome: 'Teresa', persone: 5, seggioloni: 1, ora: '20:30', tag: ['compleanno'] });
    expect(c.avvisi).toEqual([]); // il dubbio è risolto
  });

  it('una riga sbagliata diventa importabile dopo la correzione, e viceversa', () => {
    const [r] = righe('[{"nome":"Senza ora","persone":2}]');
    expect(r!.campi).toBeUndefined();
    expect(r!.valori.persone).toBe('2');
    expect(correggiRiga(1, { ...r!.valori, ora: '21:00' }).campi?.ora).toBe('21:00');
    expect(correggiRiga(1, { ...r!.valori, ora: '21:00', nome: ' ' }).errori).toContain('Manca il nome.');
  });
});
