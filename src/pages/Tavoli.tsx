import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getDati, type Id, type Sala, type Tavolo, type TipoUnione, type Unione } from '../data';
import { ID_SALA_PRINCIPALE, PIANTINE_STANDARD } from '../data/datiIniziali';
import { nuovoId } from '../data/repository';
import { nomeCombinazione, postiCombinazione } from '../logic/assegnazioneTavoli';
import { messaggioErrore } from '../ui/errori';
import { ContenitorePiantina, Legenda, Piantina, type Spostamento, type StatoTavolo } from '../ui/Piantina';
import { PulsanteConferma } from '../ui/PulsanteConferma';
import { SchedeSale } from '../ui/SchedeSale';

interface Stato {
  sale: Sala[];
  tavoli: Tavolo[];
  unioni: Unione[];
}

function testoPosti(ideali: number, max: number): string {
  return ideali === max ? `${max} posti` : `${ideali} posti (fino a ${max})`;
}

/** Piantina delle sale: consultazione e modifica (sposta, ruota, aggiungi, unisci, dividi). */
export function Tavoli() {
  const [stato, setStato] = useState<Stato | null>(null);
  const [salaId, setSalaId] = useState<Id>(ID_SALA_PRINCIPALE);
  const [modifica, setModifica] = useState(false);
  const [selezionati, setSelezionati] = useState<Id[]>([]);
  const [errore, setErrore] = useState<string | null>(null);
  const [avviso, setAvviso] = useState<string | null>(null);

  async function carica() {
    try {
      const d = await getDati();
      const [sale, tavoli, unioni] = await Promise.all([d.getSale(), d.getTavoli(), d.getUnioni()]);
      setStato({ sale, tavoli, unioni });
    } catch {
      setErrore('Impossibile leggere i dati dal dispositivo.');
    }
  }

  useEffect(() => {
    void carica();
  }, []);

  /** Esegue un salvataggio, mostra l'eventuale errore e ricarica i dati. */
  async function esegui(azione: () => Promise<void>): Promise<boolean> {
    setErrore(null);
    try {
      await azione();
      await carica();
      return true;
    } catch (e) {
      setErrore(messaggioErrore(e));
      await carica();
      return false;
    }
  }

  if (!stato) return errore ? <p class="avviso-errore">{errore}</p> : null;

  const sala = stato.sale.find((s) => s.id === salaId) ?? stato.sale[0];
  if (!sala) return <p class="avviso-errore">Nessuna sala configurata.</p>;
  const tavoliSala = stato.tavoli.filter((t) => t.salaId === sala.id);
  const idsSala = new Set(tavoliSala.map((t) => t.id));
  const unioniSala = stato.unioni.filter((u) => u.tavoliIds.every((id) => idsSala.has(id)));
  const sel = selezionati.filter((id) => idsSala.has(id));

  const stati = new Map<Id, StatoTavolo>();
  for (const t of tavoliSala) stati.set(t.id, !t.attivo ? 'inattivo' : sel.includes(t.id) ? 'selezionato' : 'libero');

  function tocca(id: Id) {
    setErrore(null);
    if (modifica) {
      setSelezionati((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    } else {
      setSelezionati((s) => (s.length === 1 && s[0] === id ? [] : [id]));
    }
  }

  function cambiaSala(id: Id) {
    setAvviso(null);
    setSalaId(id);
    setSelezionati([]);
  }

  async function sposta(sp: Spostamento[]) {
    await esegui(async () => {
      const d = await getDati();
      for (const { id, x, y } of sp) {
        const t = stato!.tavoli.find((v) => v.id === id);
        if (t) await d.salvaTavolo({ ...t, x, y });
      }
    });
  }

  async function aggiungiTavolo() {
    const numeri = stato!.tavoli.map((t) => Number.parseInt(t.nome, 10)).filter(Number.isFinite);
    const nome = String((numeri.length ? Math.max(...numeri) : 0) + 1);
    const nuovo: Tavolo = {
      id: nuovoId(),
      salaId: sala!.id,
      nome,
      ordine: Math.max(0, ...stato!.tavoli.map((t) => t.ordine)) + 1,
      x: Math.round(sala!.larghezza / 2 - 35),
      y: Math.round(sala!.altezza / 2 - 35),
      larghezza: 70,
      altezza: 70,
      rotazione: 0,
      postiMax: 3,
      postiIdeali: 2,
      sedute: [],
      attivo: true,
      unibile: true,
    };
    if (await esegui(async () => (await getDati()).salvaTavolo(nuovo))) setSelezionati([nuovo.id]);
  }

  const unoSolo = sel.length === 1 ? tavoliSala.find((t) => t.id === sel[0]) : undefined;
  const unioniDelTavolo = unoSolo ? unioniSala.filter((u) => u.tavoliIds.includes(unoSolo.id)) : [];
  const nonAttivi = tavoliSala.some((t) => !t.attivo);

  return (
    <section class="pagina-tavoli">
      <header class="intestazione">
        <div>
          <h1>Tavoli</h1>
          <span class="sottotitolo">
            {sala.nome} · {tavoliSala.filter((t) => t.attivo).length} tavoli fisici
          </span>
        </div>
        <div class="azioni">
          {modifica && (
            <button type="button" onClick={() => void aggiungiTavolo()}>
              Aggiungi tavolo
            </button>
          )}
          <button
            type="button"
            class={modifica ? 'primario' : ''}
            aria-pressed={modifica}
            onClick={() => {
              setModifica(!modifica);
              setSelezionati([]);
            }}
          >
            {modifica ? 'Fine modifica' : 'Modifica piantina'}
          </button>
        </div>
      </header>

      <SchedeSale sale={stato.sale} attiva={sala.id} onCambia={cambiaSala} />

      {errore && sel.length === 0 && (
        <p class="avviso-errore" role="alert">
          {errore}
        </p>
      )}

      <div class="layout-piantina">
        <div>
          {modifica && (
            <p class="suggerimento">
              Trascina i tavoli per spostarli (un doppio si sposta intero). Tocca per selezionare; con due o più
              tavoli selezionati puoi unirli.
            </p>
          )}
          {tavoliSala.length === 0 && (
            <p class="segnaposto">
              La piantina di questa sala non è ancora disegnata.
              {!modifica && ' Tocca "Modifica piantina" per aggiungere i tavoli.'}
            </p>
          )}
          <ContenitorePiantina>
            <Piantina
              sala={sala}
              tavoli={tavoliSala}
              unioni={unioniSala}
              stati={stati}
              nomiFisici={modifica}
              modifica={modifica}
              onTocca={tocca}
              onSposta={(sp) => void sposta(sp)}
              etichetta={`Piantina: ${sala.nome}`}
            />
          </ContenitorePiantina>
          <Legenda stati={['libero', 'selezionato', ...(nonAttivi ? (['inattivo'] as const) : [])]} />
        </div>

        <aside class="pannello" aria-live="polite">
          {errore && sel.length > 0 && (
            <p class="avviso-errore" role="alert">
              {errore}
            </p>
          )}
          {sel.length === 0 && (
            <p class="sottotitolo">
              {modifica ? 'Seleziona un tavolo per modificarlo.' : 'Tocca un tavolo per vederne i dettagli.'}
            </p>
          )}
          {avviso && sel.length === 0 && (
            <p class="avviso-ok" role="status">
              {avviso}
            </p>
          )}
          {modifica && sel.length === 0 && PIANTINE_STANDARD[sala.id] && (
            <div class="scheda scheda-ripristino">
              <h2>Piantina standard</h2>
              <p class="sottotitolo">
                Rimette tavoli, posti, sedie e unioni di questa sala come all'inizio. I tavoli aggiunti a mano
                vengono tolti.
              </p>
              <div class="azioni">
                <PulsanteConferma
                  etichetta="Ripristina la piantina standard"
                  domanda={`Rimettere la piantina standard in ${sala.nome}? Spostamenti, rotazioni, unioni e tavoli aggiunti di questa sala andranno persi (i tavoli già usati in una prenotazione vengono solo disattivati).`}
                  conferma="Sì, ripristina"
                  onConferma={() => {
                    setAvviso(null);
                    void esegui(async () => {
                      const { disattivati } = await (await getDati()).ripristinaPiantina(sala.id);
                      setAvviso(
                        disattivati > 0
                          ? `Piantina standard ripristinata. ${disattivati === 1 ? '1 tavolo aggiunto era già usato in una prenotazione: è stato disattivato.' : `${disattivati} tavoli aggiunti erano già usati in una prenotazione: sono stati disattivati.`}`
                          : 'Piantina standard ripristinata.',
                      );
                    });
                  }}
                />
              </div>
            </div>
          )}
          {unoSolo && !modifica && <DettaglioTavolo tavolo={unoSolo} unioni={unioniDelTavolo} />}
          {unoSolo && modifica && (
            <>
              <ModificaTavolo
                key={unoSolo.id}
                tavolo={unoSolo}
                unioni={unioniDelTavolo}
                esegui={esegui}
                onEliminato={() => setSelezionati([])}
              />
              {unioniDelTavolo.map((u) => (
                <ModificaUnione key={u.id} unione={u} tavoli={tavoliSala} esegui={esegui} />
              ))}
            </>
          )}
          {sel.length >= 2 && modifica && (
            <NuovaUnione
              key={sel.join('|')}
              ids={sel}
              tavoli={tavoliSala}
              unioni={unioniSala}
              sale={stato.sale}
              esegui={esegui}
              onCreata={() => setSelezionati([])}
            />
          )}
        </aside>
      </div>
    </section>
  );
}

function DettaglioTavolo({ tavolo, unioni }: { tavolo: Tavolo; unioni: Unione[] }) {
  return (
    <div class="scheda">
      <h2>Tavolo {tavolo.nome}</h2>
      <dl class="dettagli">
        <dt>Posti</dt>
        <dd>{testoPosti(tavolo.postiIdeali, tavolo.postiMax)}</dd>
        <dt>Unione automatica</dt>
        <dd>{tavolo.unibile ? 'Sì, con i tavoli vicini' : 'No, solo a mano'}</dd>
        {!tavolo.attivo && (
          <>
            <dt>Stato</dt>
            <dd>Disattivato</dd>
          </>
        )}
        {unioni.map((u) => (
          <Fragment key={u.id}>
            <dt>{u.tipo === 'standard' ? 'Tavolo doppio' : 'Unione frequente'}</dt>
            <dd>
              {u.nome} · {testoPosti(u.postiIdeali, u.postiMax)}
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

type Esegui = (azione: () => Promise<void>) => Promise<boolean>;

function numero(v: string): number {
  return v.trim() === '' ? Number.NaN : Number(v);
}

function ModificaTavolo({
  tavolo,
  unioni,
  esegui,
  onEliminato,
}: {
  tavolo: Tavolo;
  unioni: Unione[];
  esegui: Esegui;
  onEliminato: () => void;
}) {
  const frequenti = unioni.filter((u) => u.tipo === 'frequente').map((u) => u.nome);
  const [nome, setNome] = useState(tavolo.nome);
  const [ideali, setIdeali] = useState(String(tavolo.postiIdeali));
  const [max, setMax] = useState(String(tavolo.postiMax));
  const [unibile, setUnibile] = useState(tavolo.unibile);

  const salva = (agg: Partial<Tavolo>) => esegui(async () => (await getDati()).salvaTavolo({ ...tavolo, ...agg }));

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
        <button type="button" onClick={() => void salva({ rotazione: ((tavolo.rotazione + 90) % 360) as Tavolo['rotazione'] })}>
          Ruota
        </button>
        <button type="button" onClick={() => void salva({ attivo: !tavolo.attivo })}>
          {tavolo.attivo ? 'Disattiva' : 'Riattiva'}
        </button>
        <PulsanteConferma
          etichetta="Elimina"
          domanda={`Eliminare il tavolo ${tavolo.nome}?${
            frequenti.length ? ` Verrà eliminata anche l'unione frequente ${frequenti.join(', ')}.` : ''
          }`}
          conferma="Sì, elimina"
          onConferma={() => void esegui(async () => (await getDati()).eliminaTavolo(tavolo.id)).then((ok) => ok && onEliminato())}
        />
      </div>
    </form>
  );
}

function ModificaUnione({ unione, tavoli, esegui }: { unione: Unione; tavoli: Tavolo[]; esegui: Esegui }) {
  const [nome, setNome] = useState(unione.nome);
  const [ideali, setIdeali] = useState(String(unione.postiIdeali));
  const [max, setMax] = useState(String(unione.postiMax));
  const [divisibile, setDivisibile] = useState(unione.divisibile);
  const nomiTavoli = tavoli.filter((t) => unione.tavoliIds.includes(t.id)).map((t) => t.nome).join(', ');

  return (
    <form
      class="scheda modulo"
      onSubmit={(e) => {
        e.preventDefault();
        void esegui(async () =>
          (await getDati()).salvaUnione({ ...unione, nome, postiIdeali: numero(ideali), postiMax: numero(max), divisibile }),
        );
      }}
    >
      <h2>
        {unione.tipo === 'standard' ? 'Tavolo doppio' : 'Unione frequente'} {unione.nome}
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
              ? `Dividere per sempre il tavolo ${unione.nome}? I due tavoli diventeranno indipendenti.`
              : `Eliminare l'unione frequente ${unione.nome}?`
          }
          conferma={unione.tipo === 'standard' ? 'Sì, dividi' : 'Sì, elimina'}
          onConferma={() => void esegui(async () => (await getDati()).eliminaUnione(unione.id))}
        />
      </div>
    </form>
  );
}

function NuovaUnione(p: { ids: Id[]; tavoli: Tavolo[]; unioni: Unione[]; sale: Sala[]; esegui: Esegui; onCreata: () => void }) {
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
        void p.esegui(async () => (await getDati()).salvaUnione(u)).then((ok) => ok && p.onCreata());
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
