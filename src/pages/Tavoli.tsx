import { Fragment } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { getDati, type Id, type Sala, type Tavolo, type Unione } from '../data';
import { FILE_NUMERATE, ID_SALA_PRINCIPALE, PIANTINE_STANDARD } from '../data/datiIniziali';
import { numeriDelleFile } from '../logic/numerazione';
import { dimenticaModifiche, EditorPiantina, operazioniPerSempre } from '../ui/EditorPiantina';
import { messaggioErrore } from '../ui/errori';
import { ContenitorePiantina, Legenda, Piantina, type StatoTavolo } from '../ui/Piantina';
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

/** Piantina delle sale: consultazione e modifica per sempre (sposta, ruota, aggiungi, unisci, dividi). */
export function Tavoli() {
  const [stato, setStato] = useState<Stato | null>(null);
  const [salaId, setSalaId] = useState<Id>(ID_SALA_PRINCIPALE);
  const [modifica, setModifica] = useState(false);
  const [scelto, setScelto] = useState<Id | null>(null);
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
  const tavoloScelto = scelto ? tavoliSala.find((t) => t.id === scelto) : undefined;

  const stati = new Map<Id, StatoTavolo>();
  for (const t of tavoliSala) stati.set(t.id, !t.attivo ? 'inattivo' : t.id === scelto ? 'selezionato' : 'libero');

  function cambiaSala(id: Id) {
    setAvviso(null);
    setErrore(null);
    setSalaId(id);
    setScelto(null);
  }

  const ripristino = PIANTINE_STANDARD[sala.id] && (
    <div class="scheda scheda-ripristino">
      <h2>Piantina standard</h2>
      <p class="sottotitolo">
        Rimette tavoli, posti, sedie e unioni di questa sala come all'inizio. I tavoli aggiunti a mano vengono tolti.
      </p>
      {avviso && (
        <p class="avviso-ok" role="status">
          {avviso}
        </p>
      )}
      <div class="azioni">
        <PulsanteConferma
          etichetta="Ripristina la piantina standard"
          domanda={`Rimettere la piantina standard in ${sala.nome}? Spostamenti, rotazioni, unioni e tavoli aggiunti di questa sala andranno persi (i tavoli già usati in una prenotazione vengono solo disattivati).`}
          conferma="Sì, ripristina"
          onConferma={() => {
            setAvviso(null);
            void esegui(async () => {
              const { disattivati } = await (await getDati()).ripristinaPiantina(sala.id);
              dimenticaModifiche(`sempre:${sala.id}`);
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
  );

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
          <button
            type="button"
            class={modifica ? 'primario' : ''}
            aria-pressed={modifica}
            onClick={() => {
              setModifica(!modifica);
              setScelto(null);
              setErrore(null);
            }}
          >
            {modifica ? 'Fine modifica' : 'Modifica piantina'}
          </button>
        </div>
      </header>

      <SchedeSale sale={stato.sale} attiva={sala.id} onCambia={cambiaSala} />

      {modifica ? (
        <EditorPiantina
          key={sala.id}
          sala={sala}
          sale={stato.sale}
          tavoli={stato.tavoli}
          unioni={stato.unioni}
          operazioni={operazioniPerSempre}
          storia={`sempre:${sala.id}`}
          esegui={esegui}
          errore={errore}
          perSempre
          extra={ripristino}
        />
      ) : (
        <div class="layout-piantina">
          <div>
            {tavoliSala.length === 0 && (
              <p class="segnaposto">La piantina di questa sala non è ancora disegnata. Tocca "Modifica piantina" per aggiungere i tavoli.</p>
            )}
            <ContenitorePiantina>
              <Piantina
                sala={sala}
                tavoli={tavoliSala}
                unioni={unioniSala}
                stati={stati}
                numeri={numeriDelleFile(stato.tavoli, [], FILE_NUMERATE)}
                onTocca={(id) => setScelto(scelto === id ? null : id)}
                etichetta={`Piantina: ${sala.nome}`}
              />
            </ContenitorePiantina>
            <Legenda stati={['libero', 'selezionato', ...(tavoliSala.some((t) => !t.attivo) ? (['inattivo'] as const) : [])]} />
          </div>
          <aside class="pannello" aria-live="polite">
            {errore && (
              <p class="avviso-errore" role="alert">
                {errore}
              </p>
            )}
            {tavoloScelto ? (
              <DettaglioTavolo tavolo={tavoloScelto} unioni={unioniSala.filter((u) => u.tavoliIds.includes(tavoloScelto.id))} />
            ) : (
              <p class="sottotitolo">Tocca un tavolo per vederne i dettagli.</p>
            )}
          </aside>
        </div>
      )}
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
