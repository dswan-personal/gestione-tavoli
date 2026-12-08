import { describe, expect, it } from 'vitest';
import {
  SALA_TAVOLONI,
  TAVOLI_TAVOLONI,
  ID_SALA_PRINCIPALE,
  ID_SALA_SOTTERRANEA,
  SALA_PRINCIPALE,
  SALA_SOTTERRANEA,
  TAVOLI_INIZIALI,
  UNIONI_INIZIALI,
} from '../data/datiIniziali';
import type { Prenotazione, Tavolo } from '../data/tipi';
import {
  conflitti,
  nelTurno,
  turniDi,
  nomeCombinazione,
  postiCombinazione,
  postiRichiesti,
  postiUnioneLibera,
  postiUnioneTavoloni,
  saleDaConsiderare,
  seggioloniUsati,
  suggerisciTavoli,
  tavoliOccupati,
  type RichiestaAssegnazione,
} from './assegnazioneTavoli';
import { inFila, vicini } from './piantina';

const T = (nome: string) => `t-${nome}`;

let n = 0;
function pren(nomi: string[], over: Partial<Prenotazione> = {}): Prenotazione {
  return {
    id: `p${n++}`,
    data: '2026-12-05',
    ora: '20:00',
    nome: 'X',
    persone: 2,
    tavoliIds: nomi.map(T),
    turno: 1,
    stato: 'in_attesa',
    creataIl: '2026-12-01T10:00:00Z',
    modificataIl: '2026-12-01T10:00:00Z',
    ...over,
  };
}

function richiesta(persone: number, over: Partial<RichiestaAssegnazione> = {}): RichiestaAssegnazione {
  return {
    persone,
    turno: 1,
    sale: [SALA_PRINCIPALE],
    tavoli: TAVOLI_INIZIALI,
    unioni: UNIONI_INIZIALI,
    prenotazioni: [],
    ...over,
  };
}

const nomi = (r: RichiestaAssegnazione) => suggerisciTavoli(r).map((p) => p.nome);
const primo = (r: RichiestaAssegnazione) => suggerisciTavoli(r)[0];

/** Occupa tutti i tavoli tranne quelli indicati. */
function tuttiOccupatiTranne(...liberi: string[]): Prenotazione[] {
  const occ = TAVOLI_INIZIALI.filter((t) => !liberi.includes(t.nome)).map((t) => t.nome);
  return [pren(occ)];
}

describe('posti delle unioni libere', () => {
  it('2 tavoli = 6, 3 tavoli = 8 (fino a 10), 4 tavoli = 10 (fino a 12)', () => {
    expect(postiUnioneLibera(2)).toEqual({ ideali: 6, max: 6 });
    expect(postiUnioneLibera(3)).toEqual({ ideali: 8, max: 10 });
    expect(postiUnioneLibera(4)).toEqual({ ideali: 10, max: 12 });
  });

  it('una combinazione uguale a un\'unione salvata usa i posti salvati', () => {
    expect(postiCombinazione([T('4'), T('4b')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toEqual({ ideali: 4, max: 5 });
    expect(postiCombinazione([T('9'), T('10')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toEqual({ ideali: 6, max: 6 });
    expect(postiCombinazione([T('8')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toEqual({ ideali: 3, max: 3 });
    expect(postiCombinazione([], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toEqual({ ideali: 0, max: 0 });
  });
});

describe('nomi delle combinazioni', () => {
  it('usa i nomi dei camerieri e i doppi interi', () => {
    expect(nomeCombinazione([T('6'), T('6b')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('6');
    expect(nomeCombinazione([T('8'), T('7'), T('7b')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('8 + 7');
    expect(nomeCombinazione([T('8'), T('9'), T('10')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('10 + 9 + 8');
    expect(nomeCombinazione([T('7b'), T('6')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('7b + 6 (metà)');
    expect(nomeCombinazione([T('7'), T('7b'), T('6')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('7 + 6 (metà)');
    expect(nomeCombinazione([T('6b')], TAVOLI_INIZIALI, UNIONI_INIZIALI)).toBe('6b');
  });
});

describe('vicinanza sulla piantina', () => {
  const t = (nome: string) => TAVOLI_INIZIALI.find((x) => x.nome === nome)!;
  it('i centrali in colonna sono vicini, muro e centro no', () => {
    expect(vicini(t('10'), t('9'))).toBe(true);
    expect(vicini(t('7b'), t('6'))).toBe(true);
    expect(vicini(t('8'), t('3'))).toBe(false);
    expect(vicini(t('10'), t('8'))).toBe(false);
    expect(inFila([t('10'), t('9'), t('8')])).toBe(true);
    expect(inFila([t('8'), t('1')])).toBe(false);
  });
});

describe('occupazione e conflitti', () => {
  it('conta solo le prenotazioni attive del turno, esclusa quella in modifica', () => {
    const a = pren(['1']);
    const b = pren(['2'], { stato: 'cancellata' });
    const c = pren(['3'], { stato: 'non_presentato' });
    const d = pren(['8'], { turno: 2 });
    const e = pren(['9'], { stato: 'arrivato' });
    const occ = tavoliOccupati([a, b, c, d, e], 1);
    expect([...occ.keys()].sort()).toEqual([T('1'), T('9')]);
    expect(tavoliOccupati([a], 1, a.id).size).toBe(0);
    expect(conflitti([T('1'), T('2')], [a, b], 1)).toEqual([a]);
    expect(conflitti([T('8')], [d], 1)).toEqual([]);
  });
});

describe('suggerimento', () => {
  it('coppia: prima i tavoli a muro da 2', () => {
    expect(nomi(richiesta(2)).slice(0, 3)).toEqual(['2', '12', '15']);
  });

  it('coppia con i piccoli occupati: poi gli angoli a muro (posti ideali 2)', () => {
    expect(primo(richiesta(2, { prenotazioni: [pren(['2', '12', '15'])] }))?.nome).toBe('1');
  });

  it('3 persone: prima un centrale da 3 che un angolo stretto', () => {
    const p = primo(richiesta(3));
    expect(p?.nome).toBe('10');
    expect(p?.usaPostiMassimi).toBe(false);
  });

  it('3 persone senza centrali liberi: prima un posto comodo (il 4), poi un angolo stretto', () => {
    const centrali = ['10', '9', '8', '7', '7b', '6', '6b'];
    expect(primo(richiesta(3, { prenotazioni: [pren(centrali)] }))?.nome).toBe('4');
    const p = primo(richiesta(3, { prenotazioni: [pren([...centrali, '4', '4b', '5', '5b'])] }));
    expect(p?.nome).toBe('1');
    expect(p?.usaPostiMassimi).toBe(true);
  });

  it('4 persone: il 4 (doppio a muro)', () => {
    expect(primo(richiesta(4))).toMatchObject({ nome: '4', tipo: 'standard', tavoliIds: [T('4'), T('4b')] });
  });

  it('5 persone: il 5', () => {
    expect(primo(richiesta(5))?.nome).toBe('5');
  });

  it('6 persone: prima i tavoli da 6 (7 e 6), poi 9 + 8; il 10 + 9 solo dopo', () => {
    const ns = nomi(richiesta(6));
    expect(ns.slice(0, 3)).toEqual(['7', '6', '9 + 8']);
    expect(ns).toContain('10 + 9');
  });

  it('4 persone con i doppi occupati: 9 + 8, il 10 resta libero', () => {
    expect(primo(richiesta(4, { prenotazioni: tuttiOccupatiTranne('10', '9', '8') }))?.nome).toBe('9 + 8');
    // Se il 9 + 8 non c'è, il 10 + 9 va bene.
    expect(primo(richiesta(4, { prenotazioni: tuttiOccupatiTranne('10', '9') }))?.nome).toBe('10 + 9');
  });

  it('i doppi a muro non si dividono mai', () => {
    const r = richiesta(2, { prenotazioni: tuttiOccupatiTranne('4', '4b', '5', '5b') });
    const ps = suggerisciTavoli(r);
    expect(ps.every((p) => p.tavoliIds.length === 2)).toBe(true);
    expect(ps.map((p) => p.nome).sort()).toEqual(['4', '5']);
  });

  it('i doppi centrali si dividono solo come ripiego', () => {
    const r = richiesta(2, { prenotazioni: tuttiOccupatiTranne('8', '6', '6b') });
    const ps = suggerisciTavoli(r);
    expect(ps[0]?.nome).toBe('8');
    const diviso = ps.find((p) => p.divideDoppio);
    expect(diviso?.tavoliIds).toHaveLength(1);
  });

  it('una metà già libera di un doppio diviso non conta come divisione', () => {
    const r = richiesta(3, { prenotazioni: [...tuttiOccupatiTranne('6b')] });
    expect(primo(r)).toMatchObject({ nome: '6b', divideDoppio: false });
  });

  it('i tavoli a muro non si uniscono in automatico', () => {
    const r = richiesta(4, { prenotazioni: tuttiOccupatiTranne('1', '2', '3') });
    expect(suggerisciTavoli(r)).toEqual([]);
  });

  it('gruppo da 8 con la sala sotto chiusa: unisce tre centrali in fila', () => {
    const p = primo(richiesta(8));
    expect(p?.tipo).toBe('libera');
    expect(p?.tavoliIds).toHaveLength(3);
    expect(p?.usaPostiMassimi).toBe(false);
    const centrali = TAVOLI_INIZIALI.filter((t) => t.unibile).map((t) => t.id);
    expect(p?.tavoliIds.every((id) => centrali.includes(id))).toBe(true);
  });

  it('gruppo da 7: tre centrali (6 non bastano)', () => {
    const p = primo(richiesta(7));
    expect(p?.tavoliIds).toHaveLength(3);
  });

  it('gruppo da 14: tutta la fila centrale disponibile', () => {
    const p = primo(richiesta(14));
    expect(p?.tavoliIds).toHaveLength(6);
    expect(p?.usaPostiMassimi).toBe(false);
  });

  it('non unisce tavoli centrali separati da un tavolo occupato', () => {
    const r = richiesta(8, { prenotazioni: [pren(['8'])] });
    for (const p of suggerisciTavoli(r)) expect(p.tavoliIds).not.toContain(T('8'));
    const p = primo(r);
    // 10 e 9 da soli non bastano: si usano 7, 7b, 6, 6b
    expect(p?.tavoliIds.every((id) => [T('7'), T('7b'), T('6'), T('6b')].includes(id))).toBe(true);
  });

  it('nessuna proposta se nulla basta', () => {
    expect(suggerisciTavoli(richiesta(40))).toEqual([]);
    expect(suggerisciTavoli(richiesta(0))).toEqual([]);
  });

  it('rispetta i turni: un tavolo del 1° turno è libero nel 2°', () => {
    const occ = [pren(['2', '12', '15'], { turno: 1 })];
    expect(primo(richiesta(2, { prenotazioni: occ, turno: 2 }))?.nome).toBe('2');
    expect(primo(richiesta(2, { prenotazioni: occ, turno: 1 }))?.nome).not.toBe('2');
  });

  it('ignora i tavoli disattivati', () => {
    const tavoli = TAVOLI_INIZIALI.map((t): Tavolo => (t.nome === '2' ? { ...t, attivo: false } : t));
    expect(primo(richiesta(2, { tavoli }))?.nome).toBe('12');
  });

  it('in modifica, i tavoli della prenotazione stessa contano come liberi', () => {
    const p = pren(['2']);
    expect(primo(richiesta(2, { prenotazioni: [p], escludiPrenotazioneId: p.id }))?.nome).toBe('2');
  });
});

describe('sala sotterranea', () => {
  const sale = [SALA_PRINCIPALE, SALA_SOTTERRANEA];

  it('chiusa: non viene considerata', () => {
    expect(saleDaConsiderare(sale, { persone: 12, sogliaGruppoGrande: 8, salaSottoAperta: false }).map((s) => s.id)).toEqual([
      ID_SALA_PRINCIPALE,
    ]);
  });

  it('aperta: prima per i gruppi grandi, dopo per gli altri', () => {
    expect(saleDaConsiderare(sale, { persone: 8, sogliaGruppoGrande: 8, salaSottoAperta: true })[0]?.id).toBe(ID_SALA_SOTTERRANEA);
    expect(saleDaConsiderare(sale, { persone: 7, sogliaGruppoGrande: 8, salaSottoAperta: true })[0]?.id).toBe(ID_SALA_PRINCIPALE);
  });

  it('aperta: meno di 4 persone non vanno mai nella sala tavoloni', () => {
    expect(saleDaConsiderare(sale, { persone: 3, sogliaGruppoGrande: 8, salaSottoAperta: true }).map((s) => s.id)).not.toContain(ID_SALA_SOTTERRANEA);
    expect(saleDaConsiderare(sale, { persone: 4, sogliaGruppoGrande: 8, salaSottoAperta: true }).map((s) => s.id)).toContain(ID_SALA_SOTTERRANEA);
  });

  it('senza piantina propone la sala con il tavolo da decidere', () => {
    const r = richiesta(12, { sale: [SALA_SOTTERRANEA, SALA_PRINCIPALE] });
    const ps = suggerisciTavoli(r);
    expect(ps[0]).toMatchObject({ tipo: 'sala', salaId: ID_SALA_SOTTERRANEA, tavoliIds: [] });
    expect(ps[1]?.salaId).toBe(ID_SALA_PRINCIPALE);
  });

  it('con i tavoli disegnati li usa come le altre sale', () => {
    const sotto: Tavolo[] = [0, 1, 2].map((i) => ({
      ...TAVOLI_INIZIALI[0]!,
      id: `s-${i}`,
      nome: `S${i}`,
      salaId: ID_SALA_SOTTERRANEA,
      x: 100,
      y: 100 + i * 80,
      unibile: true,
      ordine: 100 + i,
    }));
    const r = richiesta(8, { sale: [SALA_SOTTERRANEA, SALA_PRINCIPALE], tavoli: [...TAVOLI_INIZIALI, ...sotto] });
    expect(primo(r)).toMatchObject({ salaId: ID_SALA_SOTTERRANEA, nome: 'S0 + S1 + S2', tipo: 'libera' });
  });
});

describe('seggioloni e colore delle sedie', () => {
  it('un seggiolone occupa un posto: 3+1 vuole 4 posti', () => {
    expect(postiRichiesti({ persone: 3, seggioloni: 1 })).toBe(4);
    expect(postiRichiesti({ persone: 3 })).toBe(3);
    // 3 persone stanno al 10 (3 posti), un 3+1 no.
    expect(primo(richiesta(postiRichiesti({ persone: 3, seggioloni: 1 })))?.posti.ideali).toBeGreaterThanOrEqual(4);
  });

  it('con il seggiolone sopra prima i tavoli centrali', () => {
    const centrali = new Set(TAVOLI_INIZIALI.filter((t) => t.unibile).map((t) => t.id));
    for (const persone of [2, 3]) {
      const p = primo(richiesta(persone + 1, { seggioloni: 1 }));
      expect(p?.tavoliIds.every((id) => centrali.has(id))).toBe(true);
    }
    // Se i centrali sono occupati si va a muro.
    const occupati = [pren(TAVOLI_INIZIALI.filter((t) => t.unibile).map((t) => t.nome))];
    const ripiego = primo(richiesta(4, { seggioloni: 1, prenotazioni: occupati }));
    expect(ripiego?.tavoliIds.some((id) => centrali.has(id))).toBe(false);
  });

  it('conta i seggioloni impegnati nel turno dalle prenotazioni attive', () => {
    const lista = [
      pren(['1'], { seggioloni: 1 }),
      pren(['2'], { seggioloni: 2, stato: 'arrivato' }),
      pren(['3'], { seggioloni: 1, stato: 'cancellata' }),
      pren(['11'], { seggioloni: 1, turno: 2 }),
    ];
    expect(seggioloniUsati(lista, 1)).toBe(3);
    expect(seggioloniUsati(lista, 2)).toBe(1);
    expect(seggioloniUsati(lista, 1, lista[0]!.id)).toBe(2);
  });

  it('unendo tavoli preferisce sedie dello stesso colore', () => {
    const copia = (nome: string, colore: 'nera' | 'verde'): Tavolo => {
      const t = TAVOLI_INIZIALI.find((x) => x.nome === nome)!;
      return { ...t, sedute: t.sedute.map((x) => ({ ...x, colore })) };
    };
    // 9 verde, 8 e 7 neri: senza la regola vincerebbe 9 + 8 (viene prima nell'ordine dei camerieri).
    const tavoli = [copia('9', 'verde'), copia('8', 'nera'), copia('7', 'nera')];
    expect(nomi(richiesta(5, { tavoli, unioni: [] }))[0]).toBe('8 + 7');
    const tuttiNeri = [copia('9', 'nera'), copia('8', 'nera'), copia('7', 'nera')];
    expect(nomi(richiesta(5, { tavoli: tuttiNeri, unioni: [] }))[0]).toBe('9 + 8');
  });
});

describe('sala tavoloni (unioni libere)', () => {
  const tav = (n: string) => TAVOLI_TAVOLONI.find((t) => t.nome === n)!;
  const nella = (persone: number, over: Partial<RichiestaAssegnazione> = {}) =>
    richiesta(persone, { sale: [SALA_TAVOLONI], tavoli: TAVOLI_TAVOLONI, unioni: [], ...over });

  it('posti: per lungo si perdono i capotavola, a quadrato le sedie dei lati che si toccano', () => {
    // Per lungo (uno sotto l'altro): 41 + 46 = 8 + 8 − 2; 42 + 46 e 43 + 45 = 6 + 8 − 2.
    expect(postiUnioneTavoloni([tav('41'), tav('46')])).toEqual({ ideali: 14, max: 14 });
    expect(postiUnioneTavoloni([tav('43'), tav('45')])).toEqual({ ideali: 12, max: 12 });
    expect(postiUnioneTavoloni([tav('42'), tav('46')])).toEqual({ ideali: 12, max: 12 });
    // A quadrato (affiancati sul lato lungo): due grandi = 3 + 3 + 2 + 2.
    expect(postiUnioneTavoloni([tav('45'), tav('46')])).toEqual({ ideali: 10, max: 10 });
    // Un grande e un piccolo a quadrato: 3 + 2 e i quattro capotavola.
    expect(postiCombinazione([tav('41').id, tav('43').id], TAVOLI_TAVOLONI, [], [SALA_TAVOLONI])).toEqual({ ideali: 9, max: 9 });
    // Tre affiancati: restano i due lati esterni (3 del 41, 2 del 43 piccolo) e i sei capotavola.
    expect(postiUnioneTavoloni([tav('41'), tav('42'), tav('43')])).toEqual({ ideali: 11, max: 11 });
    // Senza le sale si usa la regola della sala principale.
    expect(postiCombinazione([tav('41').id, tav('42').id], TAVOLI_TAVOLONI, [])).toEqual(postiUnioneLibera(2));
  });

  it('si uniscono solo tavoli nello stesso verso: il 44 (di traverso) non si unisce in automatico', () => {
    for (const persone of [10, 12, 14, 16]) {
      for (const p of suggerisciTavoli(nella(persone))) {
        if (p.tavoliIds.length > 1) expect(p.tavoliIds).not.toContain(tav('44').id);
      }
    }
  });

  it('8 persone: un tavolo grande da solo', () => {
    const p = primo(nella(8));
    expect(p?.tavoliIds).toHaveLength(1);
    expect(p?.posti.max).toBe(8);
  });

  it('10 persone: due grandi affiancati a quadrato, i più vicini (45 + 46)', () => {
    const p = primo(nella(10));
    expect(p).toMatchObject({ nome: '45 + 46', posti: { ideali: 10, max: 10 } });
  });

  it('12 persone: un grande e un piccolo per lungo (8 + 6 − 2)', () => {
    const p = primo(nella(12));
    expect(p?.posti.max).toBe(12);
    expect(p?.tavoliIds.map((id) => TAVOLI_TAVOLONI.find((t) => t.id === id)!.postiMax).sort()).toEqual([6, 8]);
  });

  it('14 persone: due grandi per lungo, i più vicini tra loro', () => {
    const p = primo(nella(14));
    expect(p).toMatchObject({ tipo: 'libera', posti: { ideali: 14, max: 14 } });
    // Dalla versione 26 in fondo a destra c'è il piccolo: i due grandi nello stesso verso sono il 41 e il 46.
    expect(p?.nome).toBe('41 + 46');
  });

  it('usa i tavoli rimasti liberi in quel turno', () => {
    const occupati = [pren([], { tavoliIds: [tav('43').id, tav('45').id] })];
    const p = primo(nella(14, { prenotazioni: occupati }));
    expect(p?.tavoliIds).not.toContain(tav('43').id);
    expect(p?.posti.max).toBeGreaterThanOrEqual(14);
  });
});

describe('clienti andati via', () => {
  it("liberano il tavolo: si può dare a un'altra prenotazione nello stesso turno", () => {
    const via = pren(['12'], { stato: 'andato_via' });
    expect(tavoliOccupati([via], 1).has(T('12'))).toBe(false);
    expect(conflitti([T('12')], [via], 1)).toEqual([]);
    const occupato = pren(['12'], { stato: 'arrivato' });
    expect(conflitti([T('12')], [occupato], 1)).toHaveLength(1);
  });
});

describe('tutta la sera', () => {
  it('turniDi e nelTurno: il 1° turno con tuttaSera sta in tutti e due, gli altri solo nel proprio', () => {
    expect(turniDi({ turno: 1 })).toEqual([1]);
    expect(turniDi({ turno: 1, tuttaSera: true })).toEqual([1, 2]);
    expect(turniDi({ turno: 2 })).toEqual([2]);
    expect(nelTurno({ turno: 1, tuttaSera: true }, 2)).toBe(true);
    expect(nelTurno({ turno: 1 }, 2)).toBe(false);
    expect(nelTurno({ turno: 2 }, 1)).toBe(false);
    expect(nelTurno({ turno: 2 }, 2)).toBe(true);
  });

  it('tavoliOccupati al 2° turno include i tavoli di una tuttaSera del 1°, non quelli di una senza; la cancellata non occupa', () => {
    const sera = pren(['1'], { tuttaSera: true });
    const normale = pren(['2']);
    const cancellata = pren(['3'], { tuttaSera: true, stato: 'cancellata' });
    const occ = tavoliOccupati([sera, normale, cancellata], 2);
    expect([...occ.keys()]).toEqual([T('1')]);
    expect(tavoliOccupati([sera, normale, cancellata], [1, 2]).size).toBe(2);
  });

  it('conflitti: il 2° turno sui tavoli di una tuttaSera è in conflitto, e viceversa', () => {
    const sera = pren(['1'], { tuttaSera: true });
    expect(conflitti([T('1')], [sera], 2)).toEqual([sera]);
    expect(conflitti([T('1')], [pren(['1'])], 2)).toEqual([]);
    const secondo = pren(['5'], { turno: 2 });
    expect(conflitti([T('5')], [secondo], [1, 2])).toEqual([secondo]);
    expect(conflitti([T('5')], [secondo], 1)).toEqual([]);
  });

  it('suggerisciTavoli con turni [1,2] non propone i tavoli occupati al 2° turno', () => {
    expect(primo(richiesta(2))?.nome).toBe('2');
    const secondo = pren(['2'], { turno: 2 });
    const r = richiesta(2, { turno: [1, 2], prenotazioni: [secondo] });
    expect(nomi(r)).not.toContain('2');
    expect(nomi(r).length).toBeGreaterThan(0);
    expect(nomi(richiesta(2, { turno: 1, prenotazioni: [secondo] }))).toContain('2');
  });

  it('suggerisciTavoli al 2° turno non propone i tavoli di una tuttaSera del 1°', () => {
    const sera = pren(['2'], { tuttaSera: true });
    expect(nomi(richiesta(2, { turno: 2, prenotazioni: [sera] }))).not.toContain('2');
    expect(nomi(richiesta(2, { turno: 2, prenotazioni: [pren(['2'])] }))).toContain('2');
  });

  it('seggioloniUsati al 2° turno conta quelli di una tuttaSera del 1°', () => {
    const sera = pren(['1'], { tuttaSera: true, seggioloni: 2 });
    const normale = pren(['2'], { seggioloni: 3 });
    const secondo = pren(['5'], { turno: 2, seggioloni: 1 });
    const tutte = [sera, normale, secondo];
    expect(seggioloniUsati(tutte, 1)).toBe(5);
    expect(seggioloniUsati(tutte, 2)).toBe(3);
    expect(seggioloniUsati(tutte, [1, 2])).toBe(5);
    expect(seggioloniUsati(tutte, 2, sera.id)).toBe(1);
  });
});
