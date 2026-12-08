import { describe, expect, it } from 'vitest';
import { SALA_PRINCIPALE, SALA_TAVOLONI, SALETTA, SOGLIA_GRUPPO_GRANDE, TAVOLI_INIZIALI, TAVOLI_SALETTA, TAVOLI_TAVOLONI, UNIONI_INIZIALI } from '../data/datiIniziali';
import type { Prenotazione } from '../data/tipi';
import { assegnaTutte, daAssegnare, nomeCombinazione, type RichiestaAssegnaTutte } from './assegnazioneTavoli';

const T = (nome: string) => `t-${nome}`;

let n = 0;
function pren(over: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: `p${n++}`,
    data: '2026-12-05',
    ora: '20:00',
    nome: 'X',
    persone: 2,
    tavoliIds: [],
    turno: 1,
    stato: 'in_attesa',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

function richiesta(prenotazioni: Prenotazione[], over: Partial<RichiestaAssegnaTutte> = {}): RichiestaAssegnaTutte {
  return {
    prenotazioni,
    sale: [SALA_PRINCIPALE],
    tavoli: TAVOLI_INIZIALI,
    unioni: UNIONI_INIZIALI,
    salaSottoAperta: false,
    sogliaGruppoGrande: 10,
    ...over,
  };
}

const nome = (ids: string[]) => nomeCombinazione(ids, TAVOLI_INIZIALI, UNIONI_INIZIALI);

describe('assegnaTutte', () => {
  it('assegna solo le prenotazioni attive senza tavolo, lasciando le altre dove sono', () => {
    const giaAssegnata = pren({ tavoliIds: [T('2')] });
    const cancellata = pren({ stato: 'cancellata' });
    const nuova = pren();
    const esito = assegnaTutte(richiesta([giaAssegnata, cancellata, nuova]));
    expect(esito.assegnate.map((a) => a.id)).toEqual([nuova.id]);
    expect(esito.assegnate[0]!.tavoliIds).not.toContain(T('2'));
    expect(daAssegnare(giaAssegnata)).toBe(false);
    expect(daAssegnare(cancellata)).toBe(false);
  });

  it('non dà lo stesso tavolo a due prenotazioni dello stesso turno', () => {
    const lista = Array.from({ length: 6 }, () => pren());
    const esito = assegnaTutte(richiesta(lista));
    const usati = esito.assegnate.flatMap((a) => a.tavoliIds);
    expect(new Set(usati).size).toBe(usati.length);
    expect(esito.senzaTavolo).toEqual([]);
  });

  it('nel secondo turno si riusano i tavoli del primo', () => {
    const a = pren({ persone: 6 });
    const b = pren({ persone: 6, turno: 2, ora: '21:30' });
    const esito = assegnaTutte(richiesta([a, b]));
    const [ea, eb] = [a, b].map((p) => esito.assegnate.find((x) => x.id === p.id)!.tavoliIds);
    expect(nome(ea!)).toBe(nome(eb!));
  });

  it('prima i gruppi più grandi, anche se prenotati più tardi', () => {
    // Quattro coppie e un gruppo da 6: il gruppo deve avere il suo tavolo da 6 anche se arriva dopo.
    const coppie = Array.from({ length: 4 }, (_, i) => pren({ ora: `20:0${i}` }));
    const gruppo = pren({ persone: 6, ora: '21:00' });
    const esito = assegnaTutte(richiesta([...coppie, gruppo]));
    expect(esito.assegnate[0]!.id).toBe(gruppo.id);
    expect(esito.senzaTavolo).toEqual([]);
  });

  it('a parità di posti chi ha il seggiolone prende il tavolo centrale', () => {
    // Liberi solo l'8 (centrale, 3 posti) e il 13 (a muro): il 2 + 1 va all'8 anche se prenotato dopo.
    const occupati = pren({ tavoliIds: TAVOLI_INIZIALI.filter((t) => !['8', '13'].includes(t.nome)).map((t) => t.id) });
    const tre = pren({ persone: 3, ora: '19:30' });
    const famiglia = pren({ persone: 2, seggioloni: 1, ora: '20:30' });
    const esito = assegnaTutte(richiesta([occupati, tre, famiglia]));
    expect(esito.assegnate.find((a) => a.id === famiglia.id)?.tavoliIds).toEqual([T('8')]);
  });

  it("il cliente abituale riprende il tavolo dell'ultima volta se è libero e adatto", () => {
    const marco = pren({ nome: 'Marco' });
    const esito = assegnaTutte(richiesta([marco], { ultimaVolta: new Map([[marco.id, [T('12')]]]) }));
    expect(esito.assegnate[0]).toMatchObject({ tavoliIds: [T('12')], comeUltimaVolta: true });
  });

  it("non usa il tavolo dell'ultima volta se è occupato, troppo piccolo o troppo grande", () => {
    const occupante = pren({ tavoliIds: [T('12')] });
    const marco = pren({ nome: 'Marco' });
    const occupato = assegnaTutte(richiesta([occupante, marco], { ultimaVolta: new Map([[marco.id, [T('12')]]]) }));
    expect(occupato.assegnate[0]).toMatchObject({ comeUltimaVolta: false });
    expect(occupato.assegnate[0]!.tavoliIds).not.toContain(T('12'));

    const gruppo = pren({ persone: 6 });
    const piccolo = assegnaTutte(richiesta([gruppo], { ultimaVolta: new Map([[gruppo.id, [T('12')]]]) }));
    expect(piccolo.assegnate[0]!.comeUltimaVolta).toBe(false);

    const coppia = pren();
    const grande = assegnaTutte(richiesta([coppia], { ultimaVolta: new Map([[coppia.id, [T('7'), T('7b')]]]) }));
    expect(grande.assegnate[0]!.comeUltimaVolta).toBe(false);
  });

  describe('sala tavoloni aperta', () => {
    const tutteLeSale = (prenotazioni: Prenotazione[]) =>
      richiesta(prenotazioni, {
        sale: [SALA_PRINCIPALE, SALETTA, SALA_TAVOLONI],
        tavoli: [...TAVOLI_INIZIALI, ...TAVOLI_SALETTA, ...TAVOLI_TAVOLONI],
        salaSottoAperta: true,
        sogliaGruppoGrande: SOGLIA_GRUPPO_GRANDE,
      });
    const giu = new Set(TAVOLI_TAVOLONI.map((t) => t.id));

    it('i gruppi grandi restano da sistemare giù a mano; sopra nessuno stretto e il 10 resta libero', () => {
      // Dal 2026-12-08 la sala tavoloni si assegna a mano: in automatico solo sala principale e saletta.
      const gruppi = [10, 8, 7, 6, 6, 5, 5, 4, 4, 4].map((persone) => pren({ persone }));
      const coppie = Array.from({ length: 6 }, () => pren({ persone: 2 }));
      const tutte = [...gruppi, ...coppie];
      const esito = assegnaTutte(tutteLeSale(tutte));
      const grandi = gruppi.filter((p) => p.persone >= SOGLIA_GRUPPO_GRANDE);
      expect(new Set(esito.perGiu)).toEqual(new Set(grandi.map((p) => p.id)));
      expect(esito.senzaTavolo).toEqual([]);
      expect(esito.assegnate.flatMap((a) => a.tavoliIds).some((id) => giu.has(id))).toBe(false);
      expect(esito.assegnate).toHaveLength(tutte.length - grandi.length);
      // Nessuno sopra usa il 10, 9 e 8 uniti.
      expect(esito.assegnate.some((a) => [T('10'), T('9'), T('8')].every((id) => a.tavoliIds.includes(id)))).toBe(false);
    });

    it('un gruppo piccolo che sopra non ci sta resta senza tavolo, non scende da solo', () => {
      const tanti = Array.from({ length: 30 }, () => pren({ persone: 4 }));
      const esito = assegnaTutte(tutteLeSale(tanti));
      expect(esito.senzaTavolo.length).toBeGreaterThan(0);
      expect(esito.perGiu).toEqual([]);
      expect(esito.assegnate.flatMap((a) => a.tavoliIds).some((id) => giu.has(id))).toBe(false);
    });

    it('con la sala giù chiusa i gruppi grandi si cercano sopra', () => {
      const sei = pren({ persone: 6 });
      const esito = assegnaTutte({ ...tutteLeSale([sei]), salaSottoAperta: false });
      expect(esito.perGiu).toEqual([]);
      expect(esito.assegnate).toHaveLength(1);
    });

    it('un gruppo da 4 resta sopra', () => {
      const quattro = pren({ persone: 4 });
      const esito = assegnaTutte(tutteLeSale([quattro]));
      expect(esito.assegnate[0]!.tavoliIds.some((id) => giu.has(id))).toBe(false);
    });

    it('prima si riempie la sala principale, poi la saletta', () => {
      const coppie = Array.from({ length: 4 }, () => pren({ persone: 2 }));
      const esito = assegnaTutte(tutteLeSale(coppie));
      const saletta = new Set(TAVOLI_SALETTA.map((t) => t.id));
      expect(esito.assegnate.flatMap((a) => a.tavoliIds).some((id) => saletta.has(id))).toBe(false);
    });

    it('meno di 4 persone non scendono mai', () => {
      const esito = assegnaTutte(tutteLeSale([pren({ persone: 3 })]));
      expect(esito.assegnate[0]!.tavoliIds.some((id) => giu.has(id))).toBe(false);
    });
  });

  it('segnala chi resta senza tavolo', () => {
    const tanti = pren({ persone: 40 });
    const esito = assegnaTutte(richiesta([tanti]));
    expect(esito.senzaTavolo).toEqual([tanti.id]);
    expect(esito.assegnate).toEqual([]);
  });

  it('con soloIds assegna solo quelle indicate', () => {
    const a = pren();
    const b = pren();
    const esito = assegnaTutte(richiesta([a, b], { soloIds: [b.id] }));
    expect(esito.assegnate.map((x) => x.id)).toEqual([b.id]);
  });
});
