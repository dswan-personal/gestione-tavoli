// Editor della piantina di una sala: sposta, ruota, aggiungi, togli, unisci, dividi.
// Lo stesso editor serve due casi: le modifiche "per sempre" (pagina Tavoli) e quelle solo per una serata
// (pagina Stasera, "Modifica sale"). Cambia solo dove si salvano, tramite `OperazioniPiantina`.

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { getDati, type Id, type Sala, type Tavolo, type TipoUnione, type Unione } from '../data';
import { FILE_NUMERATE, GUIDE_TAVOLI } from '../data/datiIniziali';
import { ErroreValidazione, nuovoId } from '../data/repository';
import type { Prenotazione } from '../data/tipi';
import { nomeCombinazione, occupaTavoli, postiCombinazione } from '../logic/assegnazioneTavoli';
import { copiaPerSerata } from '../logic/disposizione';
import { accostaGruppi, accostaTavoli, ingombro, ruotaBlocco, siSovrappongono, tavoliDaSpostareInsieme } from '../logic/piantina';
import { numeriDelleFile } from '../logic/numerazione';
import { erroriTavolo, erroriUnione } from '../logic/validazione';
import { ContenitorePiantina, Legenda, Piantina, type GruppoTavoli, type Spostamento, type StatoTavolo } from './Piantina';
import { PulsanteConferma } from './PulsanteConferma';

/** Dove finiscono le modifiche della piantina. */
export interface OperazioniPiantina {
  salvaTavoli(tavoli: Tavolo[]): Promise<void>;
  eliminaTavolo(id: Id): Promise<void>;
  salvaUnione(u: Unione): Promise<void>;
  eliminaUnione(id: Id): Promise<void>;
  /** Unione nuova: prima si accostano i tavoli (`spostati`), poi si salva l'unione. */
  unisci(u: Unione, spostati: Tavolo[]): Promise<void>;
}

/** Modifiche per sempre: vanno nei dati delle sale. */
export const operazioniPerSempre: OperazioniPiantina = {
  async salvaTavoli(tavoli) {
    const d = await getDati();
    for (const t of tavoli) await d.salvaTavolo(t);
  },
  async eliminaTavolo(id) {
    await (await getDati()).eliminaTavolo(id);
  },
  async salvaUnione(u) {
    await (await getDati()).salvaUnione(u);
  },
  async eliminaUnione(id) {
    await (await getDati()).eliminaUnione(id);
  },
  async unisci(u, spostati) {
    const d = await getDati();
    for (const t of spostati) await d.salvaTavolo(t);
    await d.salvaUnione(u);
  },
};

/**
 * Modifiche solo per una serata: si parte dalla disposizione della sala di quella sera (o da quella di sempre)
 * e si salva la disposizione intera. `tavoli` e `unioni` sono quelli della serata.
 */
export function operazioniSerata(
  data: string,
  salaId: Id,
  tavoli: Tavolo[],
  unioni: Unione[],
  prenotazioni: Prenotazione[],
): OperazioniPiantina {
  const salva = async (d: ReturnType<typeof copiaPerSerata>) => {
    await (await getDati()).salvaDisposizioneSerata(data, salaId, d);
  };
  return {
    async salvaTavoli(nuovi) {
      for (const t of nuovi) {
        const e = erroriTavolo({ ...t, nome: t.nome.trim() });
        if (e.length > 0) throw new ErroreValidazione(e);
      }
      const d = copiaPerSerata(salaId, tavoli, unioni);
      for (const t of nuovi) {
        const i = d.tavoli.findIndex((x) => x.id === t.id);
        const pulito = { ...t, nome: t.nome.trim() };
        if (i >= 0) d.tavoli[i] = pulito;
        else d.tavoli.push(pulito);
      }
      await salva(d);
    },
    async eliminaTavolo(id) {
      const chi = prenotazioni.filter((p) => occupaTavoli(p) && p.tavoliIds.includes(id));
      if (chi.length > 0) {
        throw new ErroreValidazione([
          `Stasera il tavolo è di ${chi.map((p) => p.nome).join(', ')}: prima spostala su un altro tavolo.`,
        ]);
      }
      const d = copiaPerSerata(salaId, tavoli, unioni);
      d.tavoli = d.tavoli.filter((t) => t.id !== id);
      d.unioni = d.unioni.filter((u) => !u.tavoliIds.includes(id));
      await salva(d);
    },
    async salvaUnione(u) {
      const unione = { ...u, nome: u.nome.trim() };
      const e = erroriUnione(unione);
      if (e.length > 0) throw new ErroreValidazione(e);
      const d = copiaPerSerata(salaId, tavoli, unioni);
      if (
        unione.tipo === 'standard' &&
        d.unioni.some((x) => x.id !== unione.id && x.tipo === 'standard' && x.tavoliIds.some((id) => unione.tavoliIds.includes(id)))
      ) {
        throw new ErroreValidazione(['Un tavolo può far parte di un solo tavolo doppio.']);
      }
      const i = d.unioni.findIndex((x) => x.id === unione.id);
      if (i >= 0) d.unioni[i] = unione;
      else d.unioni.push(unione);
      await salva(d);
    },
    async eliminaUnione(id) {
      const d = copiaPerSerata(salaId, tavoli, unioni);
      d.unioni = d.unioni.filter((u) => u.id !== id);
      await salva(d);
    },
    async unisci(u, spostati) {
      const unione = { ...u, nome: u.nome.trim() };
      const e = erroriUnione(unione);
      if (e.length > 0) throw new ErroreValidazione(e);
      // Una copia sola: posizioni e unione si salvano insieme.
      const d = copiaPerSerata(salaId, tavoli, unioni);
      for (const t of spostati) {
        const i = d.tavoli.findIndex((x) => x.id === t.id);
        if (i >= 0) d.tavoli[i] = t;
      }
      d.unioni.push(unione);
      await salva(d);
    },
  };
}

export type Esegui = (azione: () => Promise<void>) => Promise<boolean>;

interface Props {
  sala: Sala;
  sale: Sala[];
  /** Tavoli e unioni di tutte le sale (servono per numerare i tavoli nuovi). */
  tavoli: Tavolo[];
  unioni: Unione[];
  operazioni: OperazioniPiantina;
  /** Esegue un salvataggio, mostra l'eventuale errore e ricarica i dati. */
  esegui: Esegui;
  errore: string | null;
  /** Le modifiche valgono per sempre (pagina Tavoli) o solo per la serata. */
  perSempre: boolean;
  /** Contenuto in più nel pannello quando nessun tavolo è selezionato (es. ripristino). */
  extra?: ComponentChildren;
  /**
   * Solo per la serata: tavoli uniti per le prenotazioni del turno. Si vedono attaccati come nella piantina della
   * serata e si spostano insieme; spostandoli, la nuova posizione vale per la serata.
   */
  gruppi?: ReadonlyArray<GruppoTavoli>;
  /** Sopra la piantina, es. la scelta del turno. */
  sopra?: ComponentChildren;
  /** Tavoli selezionati, se li tiene chi usa l'editor (es. "Fine" di Modifica sale chiude prima la selezione). */
  selezionati?: Id[];
  onSelezionati?: (ids: Id[]) => void;
}

function numero(v: string): number {
  return v.trim() === '' ? Number.NaN : Number(v);
}

export function EditorPiantina(props: Props) {
  const { sala, sale, tavoli, unioni, operazioni, esegui, errore, perSempre, extra, gruppi, sopra } = props;
  const [selezionatiInterni, setSelezionatiInterni] = useState<Id[]>([]);
  const selezionati = props.selezionati ?? selezionatiInterni;
  const setSelezionati = (agg: Id[] | ((s: Id[]) => Id[])) => {
    const nuovi = typeof agg === 'function' ? agg(selezionati) : agg;
    if (props.onSelezionati) props.onSelezionati(nuovi);
    else setSelezionatiInterni(nuovi);
  };
  const [avviso, setAvviso] = useState<string | null>(null);
  const tavoliSala = tavoli.filter((t) => t.salaId === sala.id);
  const idsSala = new Set(tavoliSala.map((t) => t.id));
  const unioniSala = unioni.filter((u) => u.tavoliIds.every((id) => idsSala.has(id)));
  const sel = selezionati.filter((id) => idsSala.has(id));
  // Tavoli uniti per una prenotazione: attaccati come li vede la serata. Si salvano dove si vedono appena si
  // sposta il gruppo, così le due piantine restano uguali.
  const gruppiSala = (gruppi ?? []).filter((g) => g.ids.every((id) => idsSala.has(id)));
  const { posizioni: attaccate, attaccati } = accostaGruppi(tavoliSala, gruppiSala);
  const tavoliVisti = tavoliSala.map((t) => {
    const a = attaccate.get(t.id);
    return a ? { ...t, ...a } : t;
  });

  /** Tavoli che si muovono (e girano) insieme a `id`: doppi, unioni attaccate e tavoli uniti per una prenotazione. */
  function bloccoDi(id: Id): Id[] {
    const ids = tavoliDaSpostareInsieme(id, tavoliVisti, unioniSala);
    gruppiSala.forEach((g, i) => {
      if (attaccati.has(i) && g.ids.some((x) => ids.includes(x))) for (const x of g.ids) if (!ids.includes(x)) ids.push(x);
    });
    return ids;
  }

  /** Gira di 90° il tavolo e, se è unito ad altri, tutto il blocco: restano attaccati. */
  async function ruota(id: Id) {
    setAvviso(null);
    const ids = bloccoDi(id);
    const blocco = tavoliVisti.filter((t) => ids.includes(t.id));
    const nuovi = ruotaBlocco(blocco, sala);
    const girati = blocco.map((t) => ({ ...t, ...nuovi.find((n) => n.id === t.id)! }));
    const sotto = tavoliVisti.find((t) => !ids.includes(t.id) && girati.some((g) => siSovrappongono(ingombro(g), ingombro(t))));
    if (sotto) {
      setAvviso(`Girati, i tavoli finirebbero sopra il ${sotto.nome}: prima spostali in uno spazio più largo.`);
      return;
    }
    const daSalvare = nuovi.map((n) => ({ ...tavoliSala.find((t) => t.id === n.id)!, x: n.x, y: n.y, rotazione: n.rotazione }));
    await esegui(() => operazioni.salvaTavoli(daSalvare));
  }

  const stati = new Map<Id, StatoTavolo>();
  for (const t of tavoliSala) stati.set(t.id, !t.attivo ? 'inattivo' : sel.includes(t.id) ? 'selezionato' : 'libero');

  function tocca(id: Id) {
    setSelezionati((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  async function sposta(sp: Spostamento[]) {
    const mossi = sp
      .map(({ id, x, y }) => {
        const t = tavoliSala.find((v) => v.id === id);
        return t ? { ...t, x, y } : undefined;
      })
      .filter((t): t is Tavolo => t !== undefined);
    await esegui(() => operazioni.salvaTavoli(mossi));
  }

  async function aggiungiTavolo() {
    const numeri = tavoli.map((t) => Number.parseInt(t.nome, 10)).filter(Number.isFinite);
    const nuovo: Tavolo = {
      id: nuovoId(),
      salaId: sala.id,
      nome: String((numeri.length ? Math.max(...numeri) : 0) + 1),
      ordine: Math.max(0, ...tavoli.map((t) => t.ordine)) + 1,
      x: Math.round(sala.larghezza / 2 - 35),
      y: Math.round(sala.altezza / 2 - 35),
      larghezza: 70,
      altezza: 70,
      rotazione: 0,
      postiMax: 3,
      postiIdeali: 2,
      sedute: [],
      attivo: true,
      unibile: true,
    };
    if (await esegui(() => operazioni.salvaTavoli([nuovo]))) setSelezionati([nuovo.id]);
  }

  const unoSolo = sel.length === 1 ? tavoliSala.find((t) => t.id === sel[0]) : undefined;
  const unioniDelTavolo = unoSolo ? unioniSala.filter((u) => u.tavoliIds.includes(unoSolo.id)) : [];
  const nonAttivi = tavoliSala.some((t) => !t.attivo);

  return (
    <div class="layout-piantina editor-piantina">
      <div class="editor-piantina__piantina">
        {sopra}
        <p class="suggerimento">
          Trascina i tavoli per spostarli (i tavoli uniti e attaccati si spostano insieme
          {gruppiSala.length > 0 ? ', anche quelli uniti per una prenotazione' : ''}). Tocca per selezionare; con due o più
          tavoli selezionati puoi unirli.
        </p>
        <ContenitorePiantina>
          <Piantina
            sala={sala}
            tavoli={tavoliVisti}
            unioni={unioniSala}
            gruppi={gruppiSala}
            stati={stati}
            nomiFisici
            numeri={numeriDelleFile(tavoli, [], FILE_NUMERATE)}
            modifica
            guide={GUIDE_TAVOLI[sala.id]}
            onTocca={tocca}
            onSposta={(sp) => {
              setAvviso(null);
              void sposta(sp);
            }}
            onSovrapposto={(altro) => setAvviso(`Il tavolo finirebbe sopra il ${altro}: lo puoi attaccare, ma non sovrapporre.`)}
            etichetta={`Modifica la piantina: ${sala.nome}`}
          />
        </ContenitorePiantina>
        <Legenda stati={['libero', 'selezionato', ...(nonAttivi ? (['inattivo'] as const) : [])]} />
      </div>

      <aside class="pannello" aria-live="polite">
        {avviso && (
          <p class="avviso-errore" role="alert">
            {avviso}
          </p>
        )}
        {errore && (
          <p class="avviso-errore" role="alert">
            {errore}
          </p>
        )}
        {sel.length === 0 && (
          <>
            <p class="sottotitolo">Seleziona un tavolo per modificarlo.</p>
            <div class="azioni">
              <button type="button" onClick={() => void aggiungiTavolo()}>
                Aggiungi tavolo
              </button>
            </div>
            {extra}
          </>
        )}
        {unoSolo && (
          <>
            <ModificaTavolo
              key={unoSolo.id}
              tavolo={unoSolo}
              unioni={unioniDelTavolo}
              operazioni={operazioni}
              esegui={esegui}
              perSempre={perSempre}
              insieme={bloccoDi(unoSolo.id).length}
              onRuota={() => void ruota(unoSolo.id)}
              onEliminato={() => setSelezionati([])}
            />
            {unioniDelTavolo.map((u) => (
              <ModificaUnione key={u.id} unione={u} tavoli={tavoliSala} operazioni={operazioni} esegui={esegui} perSempre={perSempre} />
            ))}
          </>
        )}
        {sel.length >= 2 && (
          <NuovaUnione
            key={sel.join('|')}
            ids={sel}
            tavoli={tavoliSala}
            unioni={unioniSala}
            sale={sale}
            operazioni={operazioni}
            esegui={esegui}
            onCreata={() => setSelezionati([])}
          />
        )}
      </aside>
    </div>
  );
}

function ModificaTavolo({
  tavolo,
  unioni,
  operazioni,
  esegui,
  perSempre,
  insieme,
  onRuota,
  onEliminato,
}: {
  tavolo: Tavolo;
  unioni: Unione[];
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  perSempre: boolean;
  /** Quanti tavoli girano insieme a questo (lui compreso). */
  insieme: number;
  onRuota: () => void;
  onEliminato: () => void;
}) {
  const frequenti = unioni.filter((u) => u.tipo === 'frequente').map((u) => u.nome);
  const [nome, setNome] = useState(tavolo.nome);
  const [ideali, setIdeali] = useState(String(tavolo.postiIdeali));
  const [max, setMax] = useState(String(tavolo.postiMax));
  const [unibile, setUnibile] = useState(tavolo.unibile);

  const salva = (agg: Partial<Tavolo>) => esegui(() => operazioni.salvaTavoli([{ ...tavolo, ...agg }]));

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        void salva({ nome, postiIdeali: numero(ideali), postiMax: numero(max), unibile });
      }}
    >
      <h2>Tavolo {tavolo.nome}</h2>
      <label class="campo">
        <span>Nome</span>
        <input value={nome} maxLength={20} required onInput={(e) => setNome(e.currentTarget.value)} />
      </label>
      <div class="riga-campi">
        <label class="campo">
          <span>Posti ideali</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
        </label>
        <label class="campo">
          <span>Posti massimi</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
        </label>
      </div>
      <label class="campo-spunta">
        <input type="checkbox" checked={unibile} onChange={(e) => setUnibile(e.currentTarget.checked)} />
        <span>Unibile in automatico ai tavoli vicini (tavoli centrali)</span>
      </label>
      <div class="azioni">
        <button type="submit" class="primario">
          Salva
        </button>
        <button type="button" onClick={onRuota}>
          {insieme > 1 ? `Ruota i ${insieme} tavoli uniti` : 'Ruota'}
        </button>
        <button type="button" onClick={() => void salva({ attivo: !tavolo.attivo })}>
          {tavolo.attivo ? 'Disattiva' : 'Riattiva'}
        </button>
        <PulsanteConferma
          etichetta={perSempre ? 'Elimina' : 'Togli per stasera'}
          domanda={`${perSempre ? 'Eliminare' : 'Togliere per questa serata'} il tavolo ${tavolo.nome}?${
            frequenti.length ? ` ${perSempre ? 'Verrà eliminata' : 'Si toglie'} anche l'unione ${frequenti.join(', ')}.` : ''
          }`}
          conferma={perSempre ? 'Sì, elimina' : 'Sì, togli'}
          onConferma={() => void esegui(() => operazioni.eliminaTavolo(tavolo.id)).then((ok) => ok && onEliminato())}
        />
      </div>
    </form>
  );
}

function ModificaUnione({
  unione,
  tavoli,
  operazioni,
  esegui,
  perSempre,
}: {
  unione: Unione;
  tavoli: Tavolo[];
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  perSempre: boolean;
}) {
  const [nome, setNome] = useState(unione.nome);
  const [ideali, setIdeali] = useState(String(unione.postiIdeali));
  const [max, setMax] = useState(String(unione.postiMax));
  const [divisibile, setDivisibile] = useState(unione.divisibile);
  const nomiTavoli = tavoli.filter((t) => unione.tavoliIds.includes(t.id)).map((t) => t.nome).join(', ');
  const quando = perSempre ? 'per sempre' : 'per questa serata';

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        void esegui(() => operazioni.salvaUnione({ ...unione, nome, postiIdeali: numero(ideali), postiMax: numero(max), divisibile }));
      }}
    >
      <h2>
        {unione.tipo === 'standard' ? 'Tavolo doppio' : 'Unione'} {unione.nome}
      </h2>
      <p class="sottotitolo">Tavoli fisici: {nomiTavoli}</p>
      <label class="campo">
        <span>Nome</span>
        <input value={nome} maxLength={20} required onInput={(e) => setNome(e.currentTarget.value)} />
      </label>
      <div class="riga-campi">
        <label class="campo">
          <span>Posti ideali</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
        </label>
        <label class="campo">
          <span>Posti massimi</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
        </label>
      </div>
      <label class="campo-spunta">
        <input type="checkbox" checked={divisibile} onChange={(e) => setDivisibile(e.currentTarget.checked)} />
        <span>Il suggerimento può usarne una parte sola (come ripiego)</span>
      </label>
      <div class="azioni">
        <button type="submit" class="primario">
          Salva
        </button>
        <PulsanteConferma
          etichetta={unione.tipo === 'standard' ? 'Dividi' : 'Elimina unione'}
          domanda={
            unione.tipo === 'standard'
              ? `Dividere ${quando} il tavolo ${unione.nome}? I due tavoli diventeranno indipendenti.`
              : `Eliminare ${quando} l'unione ${unione.nome}?`
          }
          conferma={unione.tipo === 'standard' ? 'Sì, dividi' : 'Sì, elimina'}
          onConferma={() => void esegui(() => operazioni.eliminaUnione(unione.id))}
        />
      </div>
    </form>
  );
}

function NuovaUnione(p: {
  ids: Id[];
  tavoli: Tavolo[];
  unioni: Unione[];
  sale: Sala[];
  operazioni: OperazioniPiantina;
  esegui: Esegui;
  onCreata: () => void;
}) {
  // Unione nuova: nessuna unione salvata con questi tavoli, quindi si usano le regole della sala.
  const posti = postiCombinazione(p.ids, p.tavoli, [], p.sale);
  const [nome, setNome] = useState(nomeCombinazione(p.ids, p.tavoli, p.unioni).slice(0, 20));
  const [tipo, setTipo] = useState<TipoUnione>('frequente');
  const [ideali, setIdeali] = useState(String(posti.ideali));
  const [max, setMax] = useState(String(posti.max));

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        const u: Unione = {
          id: nuovoId(),
          nome,
          tipo,
          tavoliIds: p.ids,
          postiIdeali: numero(ideali),
          postiMax: numero(max),
          divisibile: true,
        };
        // I tavoli si accostano da soli, come in sala.
        const scelti = p.tavoli.filter((t) => p.ids.includes(t.id));
        const spostati = accostaTavoli(scelti).map(({ id, x, y }) => ({ ...scelti.find((t) => t.id === id)!, x, y }));
        void p.esegui(() => p.operazioni.unisci(u, spostati)).then((ok) => ok && p.onCreata());
      }}
    >
      <h2>Unisci {p.ids.length} tavoli</h2>
      <fieldset class="scelta">
        <legend>Tipo</legend>
        <label class="campo-spunta">
          <input type="radio" name="tipo" checked={tipo === 'frequente'} onChange={() => setTipo('frequente')} />
          <span>Unione frequente: proposta per prima nei suggerimenti</span>
        </label>
        <label class="campo-spunta">
          <input type="radio" name="tipo" checked={tipo === 'standard'} onChange={() => setTipo('standard')} />
          <span>Tavolo doppio: per i camerieri è un tavolo solo</span>
        </label>
      </fieldset>
      <label class="campo">
        <span>Nome</span>
        <input value={nome} maxLength={20} required onInput={(e) => setNome(e.currentTarget.value)} />
      </label>
      <div class="riga-campi">
        <label class="campo">
          <span>Posti ideali</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={ideali} onInput={(e) => setIdeali(e.currentTarget.value)} />
        </label>
        <label class="campo">
          <span>Posti massimi</span>
          <input type="number" inputMode="numeric" min={1} max={100} required value={max} onInput={(e) => setMax(e.currentTarget.value)} />
        </label>
      </div>
      <div class="azioni">
        <button type="submit" class="primario">
          Unisci
        </button>
      </div>
    </form>
  );
}
