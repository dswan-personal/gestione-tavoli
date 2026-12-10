// Modulo per creare o modificare una prenotazione. Il tavolo è facoltativo: si può scegliere qui tra i tavoli
// liberi adatti, oppure lasciare la prenotazione senza tavolo e assegnarlo dopo dalla piantina (a mano o con
// "Assegna tavoli"). Scrivendo il nome compaiono i clienti già noti.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getDati, STATI_PRENOTAZIONE, type Id, type Prenotazione, type StatoPrenotazione } from '../data';
import type { NuovaPrenotazione } from '../data/repository';
import {
  assegnaTutte,
  conflitti,
  postiCombinazione,
  postiRichiesti,
  seggioloniUsati,
  tavoliOccupati,
  turniDi,
} from '../logic/assegnazioneTavoli';
import { cercaClienti, clientiNoti, nomeOSenzaNome, segnalazioneTelefono, type ClienteNoto } from '../logic/clienti';
import { TAG_PRENOTAZIONE, type TagPrenotazione } from '../data/tipi';
import { Icona } from './Icone';
import { ICONA_TAG, NOMI_TAG } from './giorno';
import { isData, isOra, turnoPerOra } from '../logic/date';
import { LIMITI } from '../logic/validazione';
import { messaggioErrore } from './errori';
import { NOMI_STATO, nomeTavoli, testoPersone, titoloData, type DatiGiorno } from './giorno';
import { PulsanteConferma } from './PulsanteConferma';
import { tavoliAdatti } from './assegnaAutomatica';
import { TavoliAdatti } from './TavoliAdatti';
import {
  nomeTavoliCambiati as nomeCambiati,
  proponiIngrandimento,
  proponiRimpicciolimento,
  type Ridimensionamento,
} from '../logic/ridimensiona';

const stessiTavoli = (a: Id[], b: Id[]) => a.length === b.length && a.every((id) => b.includes(id));

interface Props {
  dati: DatiGiorno;
  iniziale?: Prenotazione;
  /** Valori di partenza per una nuova prenotazione (es. cliente senza prenotazione, tavolo già scelto). */
  predefiniti?: { ora?: string; stato?: StatoPrenotazione; tavoliIds?: Id[] };
  onChiudi: () => void;
  /** Con `apriPiantina` la prenotazione va sistemata sulla piantina (es. il tavolo da ingrandire a mano). */
  onSalvato: (apriPiantina?: Id) => void;
}

/** Domanda prima di salvare: il tavolo già assegnato va rimpicciolito o ingrandito (2026-12-10). */
type Domanda =
  | { tipo: 'stacca' | 'aggiungi'; r: Ridimensionamento }
  | { tipo: 'piantina' };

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
  const [tavoliIds, setTavoliIds] = useState<Id[]>(iniziale?.tavoliIds ?? predefiniti?.tavoliIds ?? []);
  const [salaId, setSalaId] = useState<Id | undefined>(iniziale?.salaId);
  const [tag, setTag] = useState<TagPrenotazione[]>(iniziale?.tag ?? []);
  const [motivoBlocco, setMotivoBlocco] = useState(iniziale?.motivoBlocco ?? '');
  const [domanda, setDomanda] = useState<Domanda | null>(null);
  /** "Sposta a un altro giorno" (revisione 2026-12-10): la data nuova, o quella della pagina. */
  const [nuovaData, setNuovaData] = useState(dati.data);
  const spostando = !!iniziale && isData(nuovaData) && nuovaData !== dati.data;
  // Cambiando di nuovo le persone (o i tavoli) la domanda non vale più.
  useEffect(() => setDomanda(null), [persone, seggioloni, tavoliIds]);
  /** "Tutta la sera" scelto a mano; `null` = automatico (acceso per i gruppi grandi). */
  const [tuttaSeraScelta, setTuttaSeraScelta] = useState<boolean | null>(iniziale ? iniziale.tuttaSera === true : null);
  /** Tutte le prenotazioni salvate: clienti già noti e numeri segnati "da non riprendere". */
  const [storico, setStorico] = useState<Prenotazione[]>([]);
  const [clienti, setClienti] = useState<ClienteNoto[]>([]);
  /** I suggerimenti si nascondono dopo aver scelto un cliente, finché non si cambia il nome. */
  const [suggerimentiChiusi, setSuggerimentiChiusi] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [salvataggio, setSalvataggio] = useState(false);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const tutte = await (await getDati()).getTuttePrenotazioni();
        setStorico(tutte);
        if (!iniziale) setClienti(clientiNoti(tutte));
      } catch {
        // Senza storico il modulo funziona lo stesso, solo senza suggerimenti e senza avvisi.
      }
    })();
  }, [iniziale]);

  // Il numero è stato segnato "da non riprendere" in un'altra prenotazione?
  const segnalazione = segnalazioneTelefono(telefono, storico, iniziale?.id);
  const cambiaTag = (t: TagPrenotazione) => setTag((attuali) => (attuali.includes(t) ? attuali.filter((x) => x !== t) : [...attuali, t]));

  const personeValide = Number.isInteger(persone) && persone >= 1 && persone <= LIMITI.persone;
  const turno = isOra(ora) ? turnoPerOra(ora, dati.serata) : 1;
  // Solo al 1° turno: i tavoli restano anche al 2°. Di solito per i gruppi grandi, che il 2° turno non lo fanno.
  const tuttaSera = turno === 1 && (tuttaSeraScelta ?? persone >= dati.impostazioni.sogliaGruppoGrande);
  const turni = turniDi({ turno, ...(tuttaSera ? { tuttaSera: true as const } : {}) });
  // Ogni seggiolone occupa un posto al tavolo.
  const postiNecessari = postiRichiesti({ persone, seggioloni });
  const seggioloniLiberi = dati.impostazioni.seggioloni - seggioloniUsati(dati.prenotazioni, turni, iniziale?.id);
  const posti = postiCombinazione(tavoliIds, dati.tavoli, dati.unioni, dati.sale);

  const suggeriti = iniziale || suggerimentiChiusi ? [] : cercaClienti(clienti, nome);

  function scegliCliente(c: ClienteNoto) {
    setNome(c.nome);
    setPersone(c.persone);
    setSeggioloni(Math.min(c.seggioloni, dati.impostazioni.seggioloni));
    if (!predefiniti?.ora) setOra(c.ora);
    setTelefono(c.telefono ?? '');
    setNote(c.note ?? '');
    setSuggerimentiChiusi(true);
  }

  // Senza tavolo: si controlla se, con le prenotazioni del turno, "Assegna tavoli" troverebbe un posto.
  const postoProbabile = useMemo(() => {
    if (tavoliIds.length > 0 || salaId || !personeValide || !isOra(ora)) return true;
    const finta: Prenotazione = {
      id: '__nuova__',
      data: dati.data,
      ora,
      nome: '',
      persone,
      seggioloni,
      tavoliIds: [],
      turno,
      ...(tuttaSera ? { tuttaSera: true as const } : {}),
      stato: 'in_attesa',
      creataIl: '9999',
      modificataIl: '9999',
    };
    const esito = assegnaTutte({
      prenotazioni: [...dati.prenotazioni.filter((p) => p.id !== iniziale?.id), finta],
      sale: dati.sale,
      tavoli: dati.tavoli,
      unioni: dati.unioni,
      salaSottoAperta: dati.serata.salaSottoAperta,
      sogliaGruppoGrande: dati.impostazioni.sogliaGruppoGrande,
    });
    return !esito.senzaTavolo.includes(finta.id);
  }, [tavoliIds.length, salaId, personeValide, ora, persone, seggioloni, turno, tuttaSera, dati, iniziale?.id]);

  // Tavoli liberi adatti, da scegliere con un tocco (facoltativo).
  const proposte = useMemo(
    () =>
      tavoliIds.length > 0 || salaId || !personeValide || !isOra(ora)
        ? []
        : tavoliAdatti(dati, { persone, seggioloni, turno, tuttaSera, escludiId: iniziale?.id }),
    [tavoliIds.length, salaId, personeValide, ora, persone, seggioloni, turno, tuttaSera, dati, iniziale?.id],
  );

  async function salva(e: Event) {
    e.preventDefault();
    setErrore(null);
    if (!isOra(ora)) return setErrore('Orario non valido.');
    if (!personeValide) return setErrore('Il numero di persone deve essere almeno 1.');
    if (spostando) return void sposta();
    if (seggioloni > Math.max(seggioloniLiberi, 0) && seggioloni > (iniziale?.seggioloni ?? 0)) {
      return setErrore(
        seggioloniLiberi <= 0
          ? 'In questo turno i seggioloni sono già tutti impegnati.'
          : `In questo turno resta ${seggioloniLiberi === 1 ? '1 seggiolone libero' : `${seggioloniLiberi} seggioloni liberi`}.`,
      );
    }
    const occupanti = conflitti(tavoliIds, dati.prenotazioni, turni, iniziale?.id);
    if (occupanti.length > 0) {
      const chi = occupanti.map((p) => `${p.nome} (${p.ora})`).join(', ');
      return setErrore(
        turni.length > 1
          ? `Per tutta la sera il tavolo è già occupato da: ${chi}. Togli il tavolo e riassegnalo dalla piantina, oppure spegni «Tutta la sera».`
          : `Nel nuovo turno il tavolo è già occupato da: ${chi}. Togli il tavolo e riassegnalo dalla piantina.`,
      );
    }
    // Persone cambiate su una prenotazione che ha già il suo tavolo: si chiede se staccare o aggiungere un tavolo.
    const prima = iniziale ? postiRichiesti(iniziale) : 0;
    if (
      iniziale &&
      iniziale.tavoliIds.length > 0 &&
      stessiTavoli(tavoliIds, iniziale.tavoliIds) &&
      postiNecessari !== prima &&
      (stato === 'in_attesa' || stato === 'arrivato')
    ) {
      const contesto = { tavoli: dati.tavoli, unioni: dati.unioni, sale: dati.sale };
      if (postiNecessari < prima) {
        const r = proponiRimpicciolimento(tavoliIds, postiNecessari, contesto);
        if (r) return setDomanda({ tipo: 'stacca', r });
      } else if (posti.ideali < postiNecessari) {
        const occupati = new Set(tavoliOccupati(dati.prenotazioni, turni, iniziale.id).keys());
        const r = proponiIngrandimento(tavoliIds, postiNecessari, contesto, occupati);
        return setDomanda(r ? { tipo: 'aggiungi', r } : { tipo: 'piantina' });
      }
    }
    await salvaCon(tavoliIds);
  }

  async function salvaCon(tavoliScelti: Id[], apriPiantina = false) {
    setDomanda(null);
    const campi: NuovaPrenotazione = {
      data: dati.data,
      ora,
      // Si può lasciare vuoto (clienti arrivati senza prenotazione): diventa "Senza nome".
      nome: nomeOSenzaNome(nome),
      persone,
      seggioloni,
      telefono,
      note,
      tag,
      motivoBlocco: tag.includes('da-non-riprendere') ? motivoBlocco : undefined,
      tavoliIds: tavoliScelti,
      salaId,
      turno,
      tuttaSera: tuttaSera ? true : undefined,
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
          arrivatoAlle: stato === 'arrivato' || stato === 'andato_via' ? (iniziale.arrivatoAlle ?? new Date().toISOString()) : undefined,
          andatoViaAlle: stato === 'andato_via' ? iniziale.andatoViaAlle : undefined,
        });
      } else {
        await d.creaPrenotazione(campi);
      }
      onSalvato(apriPiantina && iniziale ? iniziale.id : undefined);
    } catch (err) {
      setErrore(messaggioErrore(err));
      setSalvataggio(false);
    }
  }

  /**
   * Sposta la prenotazione a un altro giorno: il tavolo si toglie (quel giorno va riassegnato), il turno si
   * ricalcola con i turni di quella serata, e torna "in attesa".
   */
  async function sposta() {
    if (!iniziale) return;
    setSalvataggio(true);
    try {
      const d = await getDati();
      const serataNuova = await d.getSerata(nuovaData);
      await d.salvaPrenotazione({
        ...iniziale,
        data: nuovaData,
        ora,
        nome: nomeOSenzaNome(nome),
        persone,
        seggioloni,
        telefono,
        note,
        tag,
        motivoBlocco: tag.includes('da-non-riprendere') ? motivoBlocco : undefined,
        tavoliIds: [],
        salaId: undefined,
        turno: turnoPerOra(ora, serataNuova),
        tuttaSera: undefined,
        stato: 'in_attesa',
        arrivatoAlle: undefined,
        andatoViaAlle: undefined,
      });
      onSalvato();
    } catch (err) {
      setErrore(messaggioErrore(err));
      setSalvataggio(false);
    }
  }

  async function elimina() {
    if (!iniziale) return;
    try {
      await (await getDati()).eliminaPrenotazione(iniziale.id);
      onSalvato();
    } catch (err) {
      setErrore(messaggioErrore(err));
    }
  }

  const nomeTavoliCambiati = (r: Ridimensionamento) => nomeCambiati(r.cambiati, dati.tavoli, dati.unioni);

  function testoDomanda(q: Domanda): string {
    const chi = `Ora ${persone === 1 ? 'è 1 persona' : `sono ${persone} persone`}${seggioloni > 0 ? ` (+${seggioloni})` : ''}`;
    if (q.tipo === 'piantina') {
      return `${chi}: il tavolo ha ${testoPosti(posti.ideali, posti.max)} e non c'è un tavolo libero attaccato da aggiungere. Lo ingrandisci dalla piantina?`;
    }
    const resta = `${testoPosti(q.r.posti.ideali, q.r.posti.max)}`;
    return q.tipo === 'stacca'
      ? `${chi}: il tavolo può diventare più piccolo. Stacco ${nomeTavoliCambiati(q.r)}? Restano ${resta}.`
      : `${chi}: i posti non bastano. Aggiungo ${nomeTavoliCambiati(q.r)}, libero e attaccato? Diventano ${resta}.`;
  }

  const nomeTavolo =
    tavoliIds.length > 0
      ? nomeTavoli(tavoliIds, dati, turno)
      : salaId
        ? `${dati.sale.find((s) => s.id === salaId)?.nome ?? 'Sala'} (tavolo da decidere)`
        : null;

  return (
    <dialog ref={dialogo} class="dialogo" aria-labelledby="titolo-prenotazione" onClose={onChiudi}>
      <form class="modulo modulo-prenotazione" onSubmit={(e) => void salva(e)}>
        <header class="dialogo__testa">
          <div>
            <h2 id="titolo-prenotazione">{iniziale ? 'Modifica prenotazione' : 'Nuova prenotazione'}</h2>
            {/* Il giorno sempre scritto: al telefono, con il cliente che detta, si vede per quando si prenota. */}
            <span class="sottotitolo">
              <time dateTime={dati.data}>{titoloData(dati.data)}</time>
            </span>
          </div>
          <button type="button" class="dialogo__chiudi" aria-label="Chiudi" onClick={() => dialogo.current?.close()}>
            ×
          </button>
        </header>

        <div class="dialogo__corpo">
          <div class="campo campo-nome">
            <label for="nome-prenotazione">Nome</label>
            <input
              id="nome-prenotazione"
              value={nome}
              placeholder="Facoltativo: vuoto diventa «Senza nome»"
              maxLength={LIMITI.nome}
              autoComplete="off"
              autoFocus={!iniziale}
              aria-controls={suggeriti.length > 0 ? 'clienti-noti' : undefined}
              onInput={(e) => {
                setNome(e.currentTarget.value);
                setSuggerimentiChiusi(false);
              }}
            />
            {suggeriti.length > 0 && (
              <ul id="clienti-noti" class="clienti-noti" aria-label="Clienti già venuti">
                {suggeriti.map((c) => (
                  <li key={c.chiave}>
                    <button type="button" class="cliente-noto" onClick={() => scegliCliente(c)}>
                      <span class="cliente-noto__nome">{c.nome}</span>
                      <span class="sottotitolo">
                        {testoPersone(c)} · {c.ora}
                        {c.telefono ? ` · ${c.telefono}` : ''}
                      </span>
                      <span class="sottotitolo">
                        {c.volte === 1 ? '1 volta' : `${c.volte} volte`} · ultima {titoloData(c.ultimaData, true)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Telefono subito dopo il nome: si chiede insieme, al telefono (revisione 2026-12-10). */}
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
          {segnalazione && (
            <div class="avviso-segnalato" role="alert">
              <Icona nome="bloccato" dimensione={26} />
              <div>
                <strong>Da non riprendere</strong>
                <p>
                  Segnato {titoloData(segnalazione.data, true)} ({segnalazione.nome})
                  {segnalazione.motivo ? `: ${segnalazione.motivo}` : ''}.
                </p>
                <small>Puoi comunque salvare la prenotazione o annullarla.</small>
              </div>
            </div>
          )}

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
            <div class="campo">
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
              <button type="button" aria-pressed={ora === dati.serata.inizioTurno1} onClick={() => setOra(dati.serata.inizioTurno1)}>
                1° turno {dati.serata.inizioTurno1}
              </button>
              <button type="button" aria-pressed={ora === dati.serata.inizioTurno2} onClick={() => setOra(dati.serata.inizioTurno2)}>
                2° turno {dati.serata.inizioTurno2}
              </button>
            </div>
          )}
          {dati.serata.doppioTurno && turno === 1 && (
            <label class="campo-spunta">
              <input type="checkbox" checked={tuttaSera} onChange={(e) => setTuttaSeraScelta(e.currentTarget.checked)} />
              <span>
                Tutta la sera <span class="sottotitolo">· i tavoli restano anche al 2° turno</span>
              </span>
            </label>
          )}

          <div class="riepilogo-tavolo" aria-live="polite">
            {nomeTavolo ? (
              <>
                <p>
                  Tavolo <strong>{nomeTavolo}</strong>
                  {tavoliIds.length > 0 && ` · ${testoPosti(posti.ideali, posti.max)}`}
                  {tavoliIds.length > 0 && personeValide && posti.max < postiNecessari && (
                    <span class="avviso-errore"> · posti insufficienti</span>
                  )}
                  {tavoliIds.length > 0 && personeValide && posti.max >= postiNecessari && posti.ideali < postiNecessari && (
                    <span class="testo-attenzione"> · stretti</span>
                  )}
                </p>
                <button
                  type="button"
                  class="azione-testo"
                  onClick={() => {
                    setTavoliIds([]);
                    setSalaId(undefined);
                  }}
                >
                  Togli il tavolo
                </button>
              </>
            ) : (
              <>
                <p class="sottotitolo">
                  {proposte.length > 0
                    ? 'Tavolo (facoltativo): toccane uno libero, oppure lascia senza tavolo e assegnalo dopo dalla piantina.'
                    : 'Senza tavolo: si assegna dopo dalla piantina.'}
                </p>
                {proposte.length > 0 && (
                  <TavoliAdatti
                    dati={dati}
                    proposte={proposte}
                    turno={turno}
                    onScegli={(pr) => {
                      setTavoliIds(pr.tavoliIds);
                      setSalaId(pr.tavoliIds.length === 0 ? pr.salaId : undefined);
                    }}
                  />
                )}
                {!postoProbabile && (
                  <p class="testo-attenzione">
                    Attenzione: con le prenotazioni di questo turno potrebbe non esserci un tavolo adatto.
                  </p>
                )}
              </>
            )}
          </div>

          <fieldset class="tag-prenotazione">
            <legend>Tag</legend>
            <div class="tag-prenotazione__elenco">
              {TAG_PRENOTAZIONE.map((t) => (
                <button
                  key={t}
                  type="button"
                  class={`chip${t === 'da-non-riprendere' ? ' chip--blocco' : ''}`}
                  aria-pressed={tag.includes(t)}
                  onClick={() => cambiaTag(t)}
                >
                  <Icona nome={ICONA_TAG[t]} dimensione={18} />
                  {NOMI_TAG[t]}
                </button>
              ))}
            </div>
          </fieldset>
          {tag.includes('da-non-riprendere') && (
            <label class="campo">
              <span>Motivo (breve, sui fatti)</span>
              <input
                maxLength={LIMITI.motivoBlocco}
                value={motivoBlocco}
                onInput={(e) => setMotivoBlocco(e.currentTarget.value)}
              />
              <span class="suggerimento">
                {telefono.trim()
                  ? `Il numero ${telefono.trim()} sarà riconosciuto nelle prossime prenotazioni.`
                  : 'Scrivi anche il telefono: è dal numero che la volta dopo compare l\'avviso.'}
              </span>
            </label>
          )}

          <label class="campo">
            <span>Note (facoltative)</span>
            <textarea rows={2} maxLength={LIMITI.note} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
          </label>

          {iniziale && iniziale.stato === 'in_attesa' && (
            <label class="campo">
              <span>Sposta a un altro giorno</span>
              <input type="date" value={nuovaData} onInput={(e) => setNuovaData(e.currentTarget.value || dati.data)} />
              {spostando && (
                <span class="suggerimento">
                  Si sposta a {titoloData(nuovaData)} alle {ora}. Il tavolo si toglie: va riassegnato quel giorno.
                </span>
              )}
            </label>
          )}

          {errore && (
            <p class="avviso-errore" role="alert">
              {errore}
            </p>
          )}
        </div>

        {domanda && (
          <div class="domanda-tavolo" role="alertdialog" aria-labelledby="domanda-tavolo-testo">
            <p id="domanda-tavolo-testo">{testoDomanda(domanda)}</p>
            <div class="azioni">
              {domanda.tipo === 'piantina' ? (
                <button type="button" class="primario" disabled={salvataggio} onClick={() => void salvaCon(tavoliIds, true)}>
                  Salva e apri la piantina
                </button>
              ) : (
                <button type="button" class="primario" disabled={salvataggio} onClick={() => void salvaCon(domanda.r.tavoliIds)}>
                  {domanda.tipo === 'stacca' ? `Sì, stacca ${nomeTavoliCambiati(domanda.r)}` : `Sì, aggiungi ${nomeTavoliCambiati(domanda.r)}`}
                </button>
              )}
              <button type="button" disabled={salvataggio} onClick={() => void salvaCon(tavoliIds)}>
                No, lascia il tavolo così
              </button>
            </div>
          </div>
        )}

        <footer class="dialogo__piede azioni">
          {iniziale && (
            <PulsanteConferma
              etichetta="Elimina"
              domanda={`Eliminare la prenotazione di ${iniziale.nome}? L'operazione non si può annullare.`}
              conferma="Sì, elimina"
              onConferma={() => void elimina()}
            />
          )}
          <span class="spazio" />
          <button type="button" onClick={() => dialogo.current?.close()}>
            Annulla
          </button>
          <button type="submit" class="primario" disabled={salvataggio}>
            {spostando ? 'Sposta' : iniziale ? 'Salva' : 'Aggiungi'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
