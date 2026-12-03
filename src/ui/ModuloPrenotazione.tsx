// Modulo per creare o modificare una prenotazione, con il suggerimento dei tavoli
// e la scelta manuale sulla piantina.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getDati, STATI_PRENOTAZIONE, type Id, type Prenotazione, type StatoPrenotazione } from '../data';
import type { NuovaPrenotazione } from '../data/repository';
import {
  conflitti,
  nomeCombinazione,
  postiCombinazione,
  postiRichiesti,
  saleDaConsiderare,
  seggioloniUsati,
  suggerisciTavoli,
  tavoliOccupati,
  type Proposta,
} from '../logic/assegnazioneTavoli';
import { isOra, turnoPerOra } from '../logic/date';
import { LIMITI } from '../logic/validazione';
import { messaggioErrore } from './errori';
import { NOMI_STATO, type DatiGiorno } from './giorno';
import { ContenitorePiantina, Legenda, Piantina, type StatoTavolo } from './Piantina';
import { SchedeSale } from './SchedeSale';

interface Props {
  dati: DatiGiorno;
  iniziale?: Prenotazione;
  /** Valori di partenza per una nuova prenotazione (es. cliente senza prenotazione, tavolo già scelto). */
  predefiniti?: { ora?: string; stato?: StatoPrenotazione; tavoliIds?: Id[] };
  onChiudi: () => void;
  onSalvato: () => void;
}

/** Tavoli scelti: in automatico (la prima proposta, che segue persone e orario) o fissati dall'utente. */
type Scelta = { modo: 'auto' } | { modo: 'fissa'; tavoliIds: Id[]; salaId?: Id };

function stessiTavoli(a: Id[], b: Id[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function testoPosti(ideali: number, max: number): string {
  return ideali === max ? `${max} posti` : `${ideali} posti (fino a ${max})`;
}

export function ModuloPrenotazione({ dati, iniziale, predefiniti, onChiudi, onSalvato }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [nome, setNome] = useState(iniziale?.nome ?? '');
  const [persone, setPersone] = useState(iniziale?.persone ?? 2);
  const [seggioloni, setSeggioloni] = useState(iniziale?.seggioloni ?? 0);
  const [ora, setOra] = useState(iniziale?.ora ?? predefiniti?.ora ?? dati.serata.inizioTurno1);
  const [telefono, setTelefono] = useState(iniziale?.telefono ?? '');
  const [note, setNote] = useState(iniziale?.note ?? '');
  const [stato, setStato] = useState<StatoPrenotazione>(iniziale?.stato ?? predefiniti?.stato ?? 'in_attesa');
  const [scelta, setScelta] = useState<Scelta>(
    iniziale
      ? { modo: 'fissa', tavoliIds: iniziale.tavoliIds, salaId: iniziale.salaId }
      : predefiniti?.tavoliIds
        ? { modo: 'fissa', tavoliIds: predefiniti.tavoliIds }
        : { modo: 'auto' },
  );
  const [piantinaAperta, setPiantinaAperta] = useState(false);
  const [salaPiantina, setSalaPiantina] = useState<Id>(
    dati.tavoli.find((t) => (iniziale?.tavoliIds ?? predefiniti?.tavoliIds ?? []).includes(t.id))?.salaId ?? dati.sale[0]?.id ?? '',
  );
  const [errore, setErrore] = useState<string | null>(null);
  const [salvataggio, setSalvataggio] = useState(false);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  const personeValide = Number.isInteger(persone) && persone >= 1 && persone <= LIMITI.persone;
  const turno = isOra(ora) ? turnoPerOra(ora, dati.serata) : 1;
  // Ogni seggiolone occupa un posto al tavolo.
  const postiNecessari = postiRichiesti({ persone, seggioloni });
  const seggioloniLiberi = dati.impostazioni.seggioloni - seggioloniUsati(dati.prenotazioni, turno, iniziale?.id);

  const proposte = useMemo<Proposta[]>(() => {
    if (!personeValide) return [];
    const sale = saleDaConsiderare(dati.sale, {
      persone,
      sogliaGruppoGrande: dati.impostazioni.sogliaGruppoGrande,
      salaSottoAperta: dati.serata.salaSottoAperta,
    });
    return suggerisciTavoli({
      persone: postiNecessari,
      turno,
      sale,
      tavoli: dati.tavoli,
      unioni: dati.unioni,
      prenotazioni: dati.prenotazioni,
      escludiPrenotazioneId: iniziale?.id,
    });
  }, [persone, postiNecessari, turno, personeValide, dati, iniziale?.id]);

  const migliore = proposte[0];
  const tavoliIds = scelta.modo === 'auto' ? (migliore?.tavoliIds ?? []) : scelta.tavoliIds;
  const salaId = scelta.modo === 'auto' ? (migliore && migliore.tavoliIds.length === 0 ? migliore.salaId : undefined) : scelta.salaId;
  const posti = postiCombinazione(tavoliIds, dati.tavoli, dati.unioni);
  const occupati = tavoliOccupati(dati.prenotazioni, turno, iniziale?.id);

  function scegliProposta(p: Proposta) {
    setScelta({ modo: 'fissa', tavoliIds: p.tavoliIds, salaId: p.tavoliIds.length === 0 ? p.salaId : undefined });
  }

  function toccaTavolo(id: Id) {
    const t = dati.tavoli.find((x) => x.id === id);
    if (!t || occupati.has(id) || !t.attivo) return;
    // Tavoli di un'altra sala: si ricomincia la scelta.
    const attuali = tavoliIds.filter((x) => dati.tavoli.find((v) => v.id === x)?.salaId === t.salaId);
    if (attuali.includes(id)) {
      setScelta({ modo: 'fissa', tavoliIds: attuali.filter((x) => x !== id) });
      return;
    }
    // Toccando un doppio libero si prende intero; ritoccando una metà la si toglie.
    const doppio = dati.unioni.find((u) => u.tipo === 'standard' && u.tavoliIds.includes(id));
    const aggiunta =
      doppio && doppio.tavoliIds.every((x) => !occupati.has(x) && !attuali.includes(x)) ? doppio.tavoliIds : [id];
    setScelta({ modo: 'fissa', tavoliIds: [...attuali, ...aggiunta] });
  }

  async function salva(e: Event) {
    e.preventDefault();
    setErrore(null);
    if (!isOra(ora)) return setErrore('Orario non valido.');
    if (!personeValide) return setErrore('Il numero di persone deve essere almeno 1.');
    if (seggioloni > Math.max(seggioloniLiberi, 0) && seggioloni > (iniziale?.seggioloni ?? 0)) {
      return setErrore(
        seggioloniLiberi <= 0
          ? 'In questo turno i seggioloni sono già tutti impegnati.'
          : `In questo turno resta ${seggioloniLiberi === 1 ? '1 seggiolone libero' : `${seggioloniLiberi} seggioloni liberi`}.`,
      );
    }
    const occupanti = conflitti(tavoliIds, dati.prenotazioni, turno, iniziale?.id);
    if (occupanti.length > 0) {
      return setErrore(`Tavolo già occupato in questo turno da: ${occupanti.map((p) => `${p.nome} (${p.ora})`).join(', ')}.`);
    }
    const campi: NuovaPrenotazione = {
      data: dati.data,
      ora,
      nome,
      persone,
      seggioloni,
      telefono,
      note,
      tavoliIds,
      salaId,
      turno,
      stato,
    };
    setSalvataggio(true);
    try {
      const d = await getDati();
      if (iniziale) {
        await d.salvaPrenotazione({
          ...iniziale,
          ...campi,
          stato,
          arrivatoAlle: stato === 'arrivato' ? (iniziale.arrivatoAlle ?? new Date().toISOString()) : undefined,
        });
      } else {
        await d.creaPrenotazione(campi);
      }
      onSalvato();
    } catch (err) {
      setErrore(messaggioErrore(err));
      setSalvataggio(false);
    }
  }

  async function elimina() {
    if (!iniziale || !confirm(`Eliminare la prenotazione di ${iniziale.nome}? L'operazione non si può annullare.`)) return;
    try {
      await (await getDati()).eliminaPrenotazione(iniziale.id);
      onSalvato();
    } catch (err) {
      setErrore(messaggioErrore(err));
    }
  }

  // Piantina per la scelta manuale.
  const sala = dati.sale.find((s) => s.id === salaPiantina) ?? dati.sale[0];
  const tavoliSala = sala ? dati.tavoli.filter((t) => t.salaId === sala.id) : [];
  const statiTavoli = new Map<Id, StatoTavolo>();
  const noteTavoli = new Map<Id, string>();
  const disabilitati = new Set<Id>();
  for (const t of tavoliSala) {
    const occ = occupati.get(t.id);
    if (!t.attivo) {
      statiTavoli.set(t.id, 'inattivo');
      disabilitati.add(t.id);
    } else if (occ) {
      statiTavoli.set(t.id, 'occupato');
      noteTavoli.set(t.id, occ.nome.slice(0, 10));
      disabilitati.add(t.id);
    } else if (tavoliIds.includes(t.id)) {
      statiTavoli.set(t.id, 'selezionato');
    } else if (migliore?.tavoliIds.includes(t.id)) {
      statiTavoli.set(t.id, 'proposto');
    }
  }

  const nomeScelta =
    tavoliIds.length > 0
      ? nomeCombinazione(tavoliIds, dati.tavoli, dati.unioni)
      : salaId
        ? `${dati.sale.find((s) => s.id === salaId)?.nome ?? 'Sala'} (tavolo da decidere)`
        : null;

  return (
    <dialog ref={dialogo} class="dialogo" aria-labelledby="titolo-prenotazione" onClose={onChiudi}>
      <form class="modulo modulo-prenotazione" onSubmit={(e) => void salva(e)}>
        <header class="dialogo__testa">
          <h2 id="titolo-prenotazione">{iniziale ? 'Modifica prenotazione' : 'Nuova prenotazione'}</h2>
          <button type="button" class="dialogo__chiudi" aria-label="Chiudi" onClick={() => dialogo.current?.close()}>
            ×
          </button>
        </header>

        <div class="dialogo__corpo">
          <label class="campo">
            <span>Nome</span>
            <input
              value={nome}
              required
              maxLength={LIMITI.nome}
              autoComplete="off"
              autoFocus={!iniziale}
              onInput={(e) => setNome(e.currentTarget.value)}
            />
          </label>

          <div class="riga-campi">
            <div class="campo">
              <span id="etichetta-persone">Persone</span>
              <div class="contatore" role="group" aria-labelledby="etichetta-persone">
                <button type="button" aria-label="Una persona in meno" disabled={persone <= 1} onClick={() => setPersone((n) => Math.max(1, n - 1))}>
                  −
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={LIMITI.persone}
                  required
                  aria-labelledby="etichetta-persone"
                  value={Number.isNaN(persone) ? '' : persone}
                  onInput={(e) => setPersone(e.currentTarget.valueAsNumber)}
                />
                <button type="button" aria-label="Una persona in più" disabled={persone >= LIMITI.persone} onClick={() => setPersone((n) => Math.min(LIMITI.persone, (n || 0) + 1))}>
                  +
                </button>
              </div>
            </div>
            <div class="campo campo--stretto">
              <span id="etichetta-seggioloni">Seggioloni</span>
              <div class="contatore" role="group" aria-labelledby="etichetta-seggioloni">
                <button type="button" aria-label="Un seggiolone in meno" disabled={seggioloni <= 0} onClick={() => setSeggioloni((n) => Math.max(0, n - 1))}>
                  −
                </button>
                <output class="contatore__valore" aria-live="polite" aria-labelledby="etichetta-seggioloni">
                  {seggioloni}
                </output>
                <button
                  type="button"
                  aria-label="Un seggiolone in più"
                  disabled={seggioloni >= dati.impostazioni.seggioloni}
                  onClick={() => setSeggioloni((n) => Math.min(dati.impostazioni.seggioloni, n + 1))}
                >
                  +
                </button>
              </div>
              {seggioloni > 0 && (
                <span class={seggioloni > Math.max(seggioloniLiberi, 0) ? 'avviso-errore' : 'suggerimento'}>
                  {personeValide ? `${persone}+${seggioloni} · ` : ''}
                  {seggioloniLiberi <= 0 ? 'nessuno libero' : `liberi ${seggioloniLiberi} su ${dati.impostazioni.seggioloni}`}
                </span>
              )}
            </div>
            <label class="campo">
              <span>Orario{dati.serata.doppioTurno ? ` · ${turno}° turno` : ''}</span>
              <input type="time" required value={ora} onInput={(e) => setOra(e.currentTarget.value)} />
            </label>
          </div>
          {dati.serata.doppioTurno && (
            <div class="azioni azioni--piccole">
              <button type="button" onClick={() => setOra(dati.serata.inizioTurno1)}>
                1° turno {dati.serata.inizioTurno1}
              </button>
              <button type="button" onClick={() => setOra(dati.serata.inizioTurno2)}>
                2° turno {dati.serata.inizioTurno2}
              </button>
            </div>
          )}

          <fieldset class="scelta-tavolo">
            <legend>Tavolo</legend>
            {proposte.length === 0 && personeValide && (
              <p class="sottotitolo">Nessuna combinazione automatica: scegli i tavoli sulla piantina.</p>
            )}
            <div class="proposte">
              {proposte.map((p, i) => {
                const attiva =
                  p.tavoliIds.length > 0 ? stessiTavoli(p.tavoliIds, tavoliIds) : tavoliIds.length === 0 && salaId === p.salaId;
                return (
                  <button
                    key={`${p.salaId}:${p.tavoliIds.join('|')}`}
                    type="button"
                    class="proposta"
                    aria-pressed={attiva}
                    onClick={() => scegliProposta(p)}
                  >
                    <span class="proposta__nome">{p.nome}</span>
                    <span class="sottotitolo">
                      {p.tipo === 'sala' ? 'tavolo da decidere' : testoPosti(p.posti.ideali, p.posti.max)}
                    </span>
                    <span class="proposta__note">
                      {i === 0 && <span class="distintivo distintivo--consigliato">Consigliato</span>}
                      {p.usaPostiMassimi && <span class="distintivo distintivo--attenzione">Stretti</span>}
                      {p.divideDoppio && <span class="distintivo">Divide un doppio</span>}
                      {p.salaId !== dati.sale[0]?.id && p.tipo !== 'sala' && (
                        <span class="distintivo">{dati.sale.find((s) => s.id === p.salaId)?.nome}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div class="azioni azioni--piccole">
              <button type="button" aria-expanded={piantinaAperta} onClick={() => setPiantinaAperta(!piantinaAperta)}>
                {piantinaAperta ? 'Nascondi piantina' : 'Scegli sulla piantina'}
              </button>
              <button
                type="button"
                aria-pressed={scelta.modo === 'fissa' && tavoliIds.length === 0 && !salaId}
                onClick={() => setScelta({ modo: 'fissa', tavoliIds: [] })}
              >
                Assegna più tardi
              </button>
            </div>

            {piantinaAperta && sala && (
              <div class="piantina-modulo">
                <SchedeSale sale={dati.sale} attiva={sala.id} onCambia={setSalaPiantina} />
                {tavoliSala.length === 0 ? (
                  <p class="segnaposto">La piantina di questa sala non è ancora disegnata.</p>
                ) : (
                  <ContenitorePiantina>
                    <Piantina
                      sala={sala}
                      tavoli={tavoliSala}
                      unioni={dati.unioni}
                      stati={statiTavoli}
                      note={noteTavoli}
                      disabilitati={disabilitati}
                      onTocca={toccaTavolo}
                      etichetta={`Scegli i tavoli: ${sala.nome}`}
                    />
                  </ContenitorePiantina>
                )}
                <Legenda stati={['libero', 'occupato', 'proposto', 'selezionato']} />
              </div>
            )}

            <p class="riepilogo-tavolo" aria-live="polite">
              {nomeScelta ? (
                <>
                  <strong>{nomeScelta}</strong>
                  {tavoliIds.length > 0 && ` · ${testoPosti(posti.ideali, posti.max)}`}
                </>
              ) : (
                'Nessun tavolo assegnato'
              )}
              {tavoliIds.length > 0 && personeValide && posti.max < postiNecessari && (
                <span class="avviso-errore"> · posti insufficienti</span>
              )}
              {tavoliIds.length > 0 && personeValide && posti.max >= postiNecessari && posti.ideali < postiNecessari && (
                <span class="testo-attenzione"> · stretti</span>
              )}
            </p>
          </fieldset>

          <div class="riga-campi">
            <label class="campo">
              <span>Telefono (facoltativo)</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="off"
                maxLength={LIMITI.telefono}
                value={telefono}
                onInput={(e) => setTelefono(e.currentTarget.value)}
              />
            </label>
            {(iniziale || predefiniti?.stato) && (
              <label class="campo">
                <span>Stato</span>
                <select value={stato} onChange={(e) => setStato(e.currentTarget.value as StatoPrenotazione)}>
                  {STATI_PRENOTAZIONE.map((s) => (
                    <option key={s} value={s}>
                      {NOMI_STATO[s]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label class="campo">
            <span>Note (facoltative)</span>
            <textarea rows={2} maxLength={LIMITI.note} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
          </label>

          {errore && (
            <p class="avviso-errore" role="alert">
              {errore}
            </p>
          )}
        </div>

        <footer class="dialogo__piede azioni">
          {iniziale && (
            <button type="button" class="pericolo" onClick={() => void elimina()}>
              Elimina
            </button>
          )}
          <span class="spazio" />
          <button type="button" onClick={() => dialogo.current?.close()}>
            Annulla
          </button>
          <button type="submit" class="primario" disabled={salvataggio}>
            {iniziale ? 'Salva' : 'Aggiungi'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
