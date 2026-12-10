// Lista delle prenotazioni del turno in "Disponi i tavoli" (richiesta del titolare, 2026-12-10): mentre si
// uniscono i tavoli si vede per chi servono, soprattutto nella sala tavoloni. Si tocca una prenotazione, si
// selezionano i tavoli nella piantina e "Assegna" le dà quei tavoli, senza uscire dalla vista.

import { useState } from 'preact/hooks';
import { getDati, type Id, type Prenotazione, type Sala } from '../data';
import { conflitti, daAssegnare, nelTurno, occupaTavoli, postiCombinazione, postiRichiesti, turniDi } from '../logic/assegnazioneTavoli';
import { nomeTavoli, testoPersone, type DatiGiorno } from './giorno';
import { PulsanteConferma } from './PulsanteConferma';

interface Props {
  dati: DatiGiorno;
  sala: Sala;
  turno: 1 | 2;
  /** Tavoli selezionati nella piantina dell'editor (solo quelli di questa sala). */
  selezionati: Id[];
  /** Salva le prenotazioni e ricarica, come le altre modifiche della vista (`false` se non è riuscito). */
  esegui: (azione: () => Promise<void>) => Promise<boolean>;
  /** Dopo un'assegnazione: toglie la selezione dalla piantina. */
  onAssegnato: () => void;
  /** La prenotazione scelta (la tiene "Disponi i tavoli", che ne evidenzia i tavoli sulla piantina). */
  sceltaId: Id | null;
  onScegli: (id: Id | null) => void;
}

function testoPosti(ideali: number, max: number): string {
  return ideali === max ? `${max} posti` : `${ideali} posti (fino a ${max})`;
}

export function PrenotazioniDaDisporre({ dati, sala, turno, selezionati, esegui, onAssegnato, sceltaId, onScegli: setSceltaId }: Props) {
  const [esito, setEsito] = useState<string | null>(null);

  const idsSala = new Set(dati.tavoli.filter((t) => t.salaId === sala.id).map((t) => t.id));
  const delTurno = dati.prenotazioni
    .filter((p) => occupaTavoli(p) && nelTurno(p, turno))
    .sort((a, b) => a.ora.localeCompare(b.ora) || b.persone - a.persone);
  // Senza tavolo: tutte quelle del turno, i gruppi grandi prima (sono quelli per cui si uniscono i tavoli).
  const senza = delTurno.filter((p) => daAssegnare(p) || (p.salaId === sala.id && p.tavoliIds.length === 0)).sort((a, b) => b.persone - a.persone);
  const inSala = delTurno.filter((p) => p.tavoliIds.some((id) => idsSala.has(id)));
  const scelta = [...senza, ...inSala].find((p) => p.id === sceltaId);

  // I doppi (es. 6 + 6b) si assegnano interi, come sulla piantina della Serata.
  const tavoliScelti = [...new Set(selezionati.flatMap((id) => dati.unioni.find((u) => u.tipo === 'standard' && u.tavoliIds.includes(id))?.tavoliIds ?? [id]))];

  // Chi resta tutta la sera si sistema dal 1° turno.
  const bloccata = (p: Prenotazione) => turno === 2 && p.turno === 1;
  const occupanti = scelta ? conflitti(tavoliScelti, dati.prenotazioni, turniDi(scelta), scelta.id) : [];
  const posti = tavoliScelti.length > 0 ? postiCombinazione(tavoliScelti, dati.tavoli, dati.unioni, dati.sale) : undefined;
  const servono = scelta ? postiRichiesti(scelta) : 0;

  async function salva(p: Prenotazione, tavoliIds: Id[], testo: string) {
    const ok = await esegui(async () => {
      await (await getDati()).salvaPrenotazione({ ...p, tavoliIds, salaId: undefined });
    });
    if (!ok) return;
    setEsito(testo);
    setSceltaId(null);
    onAssegnato();
  }

  const riga = (p: Prenotazione) => {
    const posto = p.tavoliIds.length > 0 ? nomeTavoli(p.tavoliIds, dati, turno) : null;
    // Come nella Piantina della Serata: l'avviso sulla riga se i tavoli non bastano.
    const pochi = p.tavoliIds.length > 0 && postiCombinazione(p.tavoliIds, dati.tavoli, dati.unioni, dati.sale).max < postiRichiesti(p);
    return (
      <li key={p.id}>
        <button
          type="button"
          class="riga-da-disporre"
          aria-pressed={p.id === sceltaId}
          disabled={bloccata(p)}
          onClick={() => {
            setEsito(null);
            setSceltaId(p.id === sceltaId ? null : p.id);
          }}
        >
          <span class="riga-da-disporre__ora">{p.ora}</span>
          <span class="riga-da-disporre__nome">
            {p.nome}
            <span class="sottotitolo">
              {testoPersone(p)}
              {bloccata(p) && ' · dal 1° turno'}
            </span>
          </span>
          <span class={`riga-da-disporre__tavolo${posto ? '' : ' riga-da-disporre__tavolo--manca'}`}>
            {posto ?? 'Senza tavolo'}
            {pochi && <span class="avviso-errore"> · posti insufficienti</span>}
          </span>
        </button>
      </li>
    );
  };

  return (
    <section class="scheda da-disporre" aria-labelledby="titolo-da-disporre">
      <h2 id="titolo-da-disporre">
        Prenotazioni{dati.serata.doppioTurno ? ` · ${turno}° turno` : ''}
      </h2>

      {scelta ? (
        <div class="da-disporre__scelta" role="status">
          <p>
            <strong>{scelta.nome}</strong> · {testoPersone(scelta)}
          </p>
          {tavoliScelti.length === 0 ? (
            <p class="sottotitolo">Seleziona nella piantina il tavolo, o i tavoli da unire, poi tocca «Assegna».</p>
          ) : (
            <p>
              Tavolo <strong>{nomeTavoli(tavoliScelti, dati, turno)}</strong>
              {posti && ` · ${testoPosti(posti.ideali, posti.max)}`}
              {posti && posti.max < servono && <span class="avviso-errore"> · posti insufficienti</span>}
              {posti && posti.max >= servono && posti.ideali < servono && <span class="testo-attenzione"> · stretti</span>}
            </p>
          )}
          {occupanti.length > 0 && (
            <p class="avviso-errore">
              Già {occupanti.length === 1 ? 'occupato' : 'occupati'} da {occupanti.map((o) => o.nome).join(', ')}: libera prima quei tavoli.
            </p>
          )}
          <div class="azioni">
            {posti && posti.max < servono && occupanti.length === 0 ? (
              // Posti che non bastano: si può fare lo stesso (sedie in più), ma lo si conferma.
              <PulsanteConferma
                classe=""
                etichetta="Assegna lo stesso"
                domanda={`Al tavolo ${nomeTavoli(tavoliScelti, dati, turno)} ci stanno ${posti.max} persone, ${scelta.nome} sono ${servono}. Assegnarlo lo stesso?`}
                conferma="Sì, assegna"
                onConferma={() => void salva(scelta, tavoliScelti, `${scelta.nome}: tavolo ${nomeTavoli(tavoliScelti, dati, turno)}.`)}
              />
            ) : (
              <button
                type="button"
                class="primario"
                disabled={tavoliScelti.length === 0 || occupanti.length > 0}
                onClick={() => void salva(scelta, tavoliScelti, `${scelta.nome}: tavolo ${nomeTavoli(tavoliScelti, dati, turno)}.`)}
              >
                Assegna
              </button>
            )}
            {scelta.tavoliIds.length > 0 && (
              <button type="button" onClick={() => void salva(scelta, [], `${scelta.nome} è di nuovo senza tavolo.`)}>
                Togli il tavolo
              </button>
            )}
            <button type="button" onClick={() => setSceltaId(null)}>
              Chiudi
            </button>
          </div>
        </div>
      ) : (
        <p class="sottotitolo">Tocca una prenotazione per darle i tavoli che selezioni nella piantina.</p>
      )}
      {esito && !scelta && (
        <p class="avviso-ok" role="status">
          {esito}
        </p>
      )}

      {/* Stessi titoli e testi delle liste della Piantina della Serata. */}
      <h3 class="titolo-sezione">Senza tavolo · {senza.length}</h3>
      {senza.length === 0 ? (
        <p class="sottotitolo">Tutte le prenotazioni di questo turno hanno un tavolo.</p>
      ) : (
        <ul class="da-disporre__lista">{senza.map(riga)}</ul>
      )}

      <h3 class="titolo-sezione">
        Con il tavolo · {sala.nome} · {inSala.length}
      </h3>
      {inSala.length === 0 ? (
        <p class="sottotitolo">Nessuna prenotazione di questo turno in questa sala.</p>
      ) : (
        <ul class="da-disporre__lista">{inSala.map(riga)}</ul>
      )}
    </section>
  );
}
