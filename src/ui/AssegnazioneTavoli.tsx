// Piantina per dare i tavoli alle prenotazioni di un giorno: a fianco la lista di chi non ha ancora
// un tavolo. Si assegna con "Assegna tavoli" (in automatico), trascinando una prenotazione su un tavolo,
// oppure toccando la prenotazione e poi il tavolo. Un tavolo già assegnato si trascina su un altro
// per spostare la prenotazione (su un tavolo occupato le due prenotazioni si scambiano).

import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Id, type Prenotazione } from '../data';
import {
  assegnaTutte,
  daAssegnare,
  occupaTavoli,
  postiCombinazione,
  postiRichiesti,
  tavoliOccupati,
} from '../logic/assegnazioneTavoli';
import { tavoliUltimaVolta } from '../logic/clienti';
import { messaggioErrore } from './errori';
import { decorazioniPiantina, postoPrenotazione, testoPersone, type DatiGiorno } from './giorno';
import { ContenitorePiantina, Legenda, Piantina, type StatoTavolo } from './Piantina';
import { PulsanteConferma } from './PulsanteConferma';
import { SchedeSale } from './SchedeSale';
import { SedieFuori } from './SedieFuori';

interface Props {
  dati: DatiGiorno;
  /** Dopo ogni salvataggio: ricarica i dati del giorno. */
  onCambiato: () => Promise<void> | void;
  onModifica: (p: Prenotazione) => void;
}

interface Trascinamento {
  prenotazioneId: Id;
  pointerId: number;
  inizioX: number;
  inizioY: number;
  x: number;
  y: number;
  mosso: boolean;
  /** Il trascinamento è partito da un tavolo (e non dalla lista). */
  daTavolo: boolean;
}

type Messaggio = { tipo: 'ok' | 'errore'; testo: string };

/** Oltre questa distanza (px) un tocco diventa un trascinamento. */
const SOGLIA_TRASCINAMENTO = 8;

export function AssegnazioneTavoli({ dati, onCambiato, onModifica }: Props) {
  const { serata } = dati;
  const [turno, setTurno] = useState<1 | 2>(1);
  const [salaId, setSalaId] = useState<Id>(dati.sale[0]?.id ?? '');
  const [sceltaId, setSceltaId] = useState<Id | null>(null);
  const [unisci, setUnisci] = useState(false);
  const [messaggio, setMessaggio] = useState<Messaggio | null>(null);
  const [occupato, setOccupato] = useState(false);
  const [trascina, setTrascina] = useState<Trascinamento | null>(null);
  const corrente = useRef<Trascinamento | null>(null);
  /** Dopo un trascinamento il browser manda anche un "click": va ignorato. */
  const ignoraClick = useRef(false);

  const turnoVisto: 1 | 2 = serata.doppioTurno ? turno : 1;
  const delTurno = dati.prenotazioni.filter((p) => occupaTavoli(p) && (!serata.doppioTurno || p.turno === turnoVisto));
  const senzaTavolo = delTurno.filter(daAssegnare);
  const conTavolo = delTurno.filter((p) => !daAssegnare(p));
  const tutteDaAssegnare = dati.prenotazioni.filter(daAssegnare);
  // "Togli tutti i tavoli": tutta la serata (come "Assegna tavoli"), ma non chi è già seduto.
  const daTogliere = dati.prenotazioni.filter((p) => p.stato === 'in_attesa' && (p.tavoliIds.length > 0 || p.salaId));
  const occupanti = tavoliOccupati(dati.prenotazioni, turnoVisto);
  const scelta = delTurno.find((p) => p.id === sceltaId) ?? null;
  const decorazioni = decorazioniPiantina(conTavolo, dati);

  // Se la prenotazione scelta sparisce (cambio turno, cancellata), si toglie la scelta.
  useEffect(() => {
    if (sceltaId && !scelta) {
      setSceltaId(null);
      setUnisci(false);
    }
  }, [sceltaId, scelta]);

  const sala = dati.sale.find((s) => s.id === salaId) ?? dati.sale[0];
  const tavoliSala = sala ? dati.tavoli.filter((t) => t.salaId === sala.id) : [];

  // Stato dei tavoli: chi è seduto dove, e la prenotazione scelta in evidenza.
  const stati = new Map<Id, StatoTavolo>();
  const note = new Map<Id, string>();
  const disabilitati = new Set<Id>();
  const trascinabili = new Set<Id>();
  for (const t of tavoliSala) {
    const occ = occupanti.get(t.id);
    if (!t.attivo) {
      stati.set(t.id, 'inattivo');
      disabilitati.add(t.id);
    } else if (occ) {
      stati.set(t.id, occ.id === sceltaId ? 'selezionato' : occ.stato === 'arrivato' ? 'arrivato' : 'prenotato');
      note.set(t.id, occ.nome.slice(0, 10));
      trascinabili.add(t.id);
    }
  }

  async function salvaTutte(lista: Prenotazione[], ok?: string) {
    setOccupato(true);
    setMessaggio(null);
    try {
      const d = await getDati();
      for (const p of lista) await d.salvaPrenotazione(p);
      if (ok) setMessaggio({ tipo: 'ok', testo: ok });
    } catch (e) {
      setMessaggio({ tipo: 'errore', testo: messaggioErrore(e) });
    }
    await onCambiato();
    setOccupato(false);
  }

  /** Tavoli da dare toccando `id`: un doppio libero si prende intero. */
  function tavoliDa(id: Id, perId: Id): Id[] {
    const doppio = dati.unioni.find((u) => u.tipo === 'standard' && u.tavoliIds.includes(id));
    if (!doppio) return [id];
    const liberi = doppio.tavoliIds.every((x) => {
      const o = occupanti.get(x);
      return !o || o.id === perId;
    });
    return liberi ? doppio.tavoliIds.filter((x) => dati.tavoli.some((t) => t.id === x && t.attivo)) : [id];
  }

  /** Mette la prenotazione sul tavolo `tavoloId` (o lo aggiunge, in modalità "unisci"). */
  function assegna(p: Prenotazione, tavoloId: Id) {
    const t = dati.tavoli.find((x) => x.id === tavoloId);
    if (!t || !t.attivo) return;
    const occ = occupanti.get(tavoloId);

    if (unisci && p.tavoliIds.length > 0) {
      if (occ && occ.id !== p.id) {
        setMessaggio({ tipo: 'errore', testo: `Il tavolo ${t.nome} è già di ${occ.nome}.` });
        return;
      }
      const altraSala = dati.tavoli.find((x) => x.id === p.tavoliIds[0])?.salaId !== t.salaId;
      if (altraSala) {
        setMessaggio({ tipo: 'errore', testo: 'Si possono unire solo tavoli della stessa sala.' });
        return;
      }
      // Ritoccando un tavolo suo lo si toglie (ne resta almeno uno).
      const nuovi = p.tavoliIds.includes(tavoloId)
        ? p.tavoliIds.length > 1
          ? p.tavoliIds.filter((x) => x !== tavoloId)
          : p.tavoliIds
        : [...p.tavoliIds, ...tavoliDa(tavoloId, p.id).filter((x) => !p.tavoliIds.includes(x))];
      void salvaTutte([{ ...p, tavoliIds: nuovi, salaId: undefined }]);
      return;
    }

    if (occ?.id === p.id) return;
    const nuovi = tavoliDa(tavoloId, p.id);
    if (occ) {
      if (p.tavoliIds.length === 0) {
        setMessaggio({
          tipo: 'errore',
          testo: `Il tavolo ${t.nome} è già di ${occ.nome}. Spostala prima, oppure scegli un tavolo libero.`,
        });
        return;
      }
      // Scambio: chi era sul tavolo prende i tavoli di questa prenotazione.
      void salvaTutte(
        [
          { ...occ, tavoliIds: p.tavoliIds, salaId: undefined },
          { ...p, tavoliIds: occ.tavoliIds, salaId: undefined },
        ],
        `${p.nome} e ${occ.nome} si sono scambiati il tavolo.`,
      );
      return;
    }
    // I tavoli presi devono essere tutti liberi (o già suoi).
    const liberi = nuovi.filter((x) => {
      const o = occupanti.get(x);
      return !o || o.id === p.id;
    });
    void salvaTutte([{ ...p, tavoliIds: liberi, salaId: undefined }]);
    setSceltaId(null);
  }

  function togli(p: Prenotazione) {
    void salvaTutte([{ ...p, tavoliIds: [], salaId: undefined }]);
    setUnisci(false);
  }

  async function assegnaAutomaticamente() {
    const storico = await (await getDati()).getTuttePrenotazioni().catch(() => [] as Prenotazione[]);
    const ultimaVolta = new Map<Id, Id[]>();
    for (const p of tutteDaAssegnare) {
      const prima = tavoliUltimaVolta(p, storico);
      if (prima.length > 0) ultimaVolta.set(p.id, prima);
    }
    const esito = assegnaTutte({
      prenotazioni: dati.prenotazioni,
      sale: dati.sale,
      tavoli: dati.tavoli,
      unioni: dati.unioni,
      salaSottoAperta: serata.salaSottoAperta,
      sogliaGruppoGrande: dati.impostazioni.sogliaGruppoGrande,
      ultimaVolta,
    });
    const perId = new Map(dati.prenotazioni.map((p) => [p.id, p]));
    const aggiornate = esito.assegnate.map((a) => ({
      ...perId.get(a.id)!,
      tavoliIds: a.tavoliIds,
      salaId: a.salaId,
    }));
    const parti: string[] = [];
    const n = esito.assegnate.length;
    if (n > 0) parti.push(n === 1 ? 'Assegnata 1 prenotazione' : `Assegnate ${n} prenotazioni`);
    const abituali = esito.assegnate.filter((a) => a.comeUltimaVolta).length;
    if (abituali > 0) parti.push(`${abituali} al tavolo dell'ultima volta`);
    const senza = esito.senzaTavolo.map((id) => perId.get(id)?.nome).filter(Boolean);
    if (senza.length > 0) parti.push(`nessun tavolo adatto per: ${senza.join(', ')}`);
    await salvaTutte(aggiornate, `${parti.join('; ')}.`);
    if (senza.length > 0) setMessaggio({ tipo: 'errore', testo: `${parti.join('; ')}.` });
  }

  // ---- Trascinamento (mouse e dita), con gli eventi del puntatore sulla finestra ----

  function inizia(p: Prenotazione, e: PointerEvent, daTavolo: boolean) {
    if (e.button > 0 || occupato) return;
    const t: Trascinamento = {
      prenotazioneId: p.id,
      pointerId: e.pointerId,
      inizioX: e.clientX,
      inizioY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      mosso: false,
      daTavolo,
    };
    corrente.current = t;
    setTrascina(t);
  }

  useEffect(() => {
    if (!trascina) return;
    const muovi = (e: PointerEvent) => {
      const t = corrente.current;
      if (!t || e.pointerId !== t.pointerId) return;
      const mosso = t.mosso || Math.hypot(e.clientX - t.inizioX, e.clientY - t.inizioY) > SOGLIA_TRASCINAMENTO;
      if (mosso) e.preventDefault();
      const nuovo = { ...t, x: e.clientX, y: e.clientY, mosso };
      corrente.current = nuovo;
      setTrascina(nuovo);
    };
    const fine = (e: PointerEvent) => {
      const t = corrente.current;
      if (!t || e.pointerId !== t.pointerId) return;
      corrente.current = null;
      setTrascina(null);
      if (!t.mosso) return; // È un tocco: lo gestisce il click.
      ignoraClick.current = true;
      setTimeout(() => (ignoraClick.current = false), 0);
      const p = dati.prenotazioni.find((x) => x.id === t.prenotazioneId);
      if (!p) return;
      const sotto = document.elementFromPoint(e.clientX, e.clientY);
      const tavolo = sotto?.closest<SVGGElement>('[data-tavolo]')?.dataset.tavolo;
      if (tavolo) {
        setUnisci(false);
        assegna(p, tavolo);
      } else if (sotto?.closest('[data-lista-da-assegnare]') && p.tavoliIds.length > 0) {
        togli(p);
      }
    };
    const annulla = () => {
      corrente.current = null;
      setTrascina(null);
    };
    window.addEventListener('pointermove', muovi, { passive: false });
    window.addEventListener('pointerup', fine);
    window.addEventListener('pointercancel', annulla);
    return () => {
      window.removeEventListener('pointermove', muovi);
      window.removeEventListener('pointerup', fine);
      window.removeEventListener('pointercancel', annulla);
    };
    // Gli ascoltatori servono solo mentre c'è un trascinamento in corso.
  }, [trascina !== null]);

  function toccaPrenotazione(p: Prenotazione) {
    if (ignoraClick.current) return;
    setMessaggio(null);
    setUnisci(false);
    setSceltaId(sceltaId === p.id ? null : p.id);
  }

  function toccaTavolo(id: Id) {
    if (ignoraClick.current) return;
    setMessaggio(null);
    if (scelta) {
      assegna(scelta, id);
      return;
    }
    const occ = occupanti.get(id);
    if (occ) setSceltaId(occ.id);
  }

  const trascinata = trascina?.mosso ? dati.prenotazioni.find((p) => p.id === trascina.prenotazioneId) : undefined;

  // Funzione e non componente: un componente definito qui dentro verrebbe ricreato a ogni render
  // e il pulsante perderebbe il click dopo il pointerdown.
  function voce(p: Prenotazione) {
    const posto = postoPrenotazione(p, dati);
    const posti = postiCombinazione(p.tavoliIds, dati.tavoli, dati.unioni, dati.sale);
    const pochi = p.tavoliIds.length > 0 && posti.max < postiRichiesti(p);
    return (
      <li key={p.id}>
        <button
          type="button"
          class={`voce-assegna${p.id === sceltaId ? ' voce-assegna--scelta' : ''}${trascina?.prenotazioneId === p.id && trascina.mosso ? ' voce-assegna--trascinata' : ''}`}
          aria-pressed={p.id === sceltaId}
          onPointerDown={(e) => inizia(p, e, false)}
          onClick={() => toccaPrenotazione(p)}
        >
          <span class="voce-assegna__ora">{p.ora}</span>
          <span class="voce-assegna__corpo">
            <span class="voce-assegna__nome">{p.nome}</span>
            <span class="sottotitolo">{testoPersone(p)}</span>
          </span>
          <span class={`voce-assegna__tavolo${posto ? '' : ' voce-assegna__tavolo--manca'}`}>
            {posto ?? 'Senza tavolo'}
            {pochi && <span class="avviso-errore"> · pochi posti</span>}
          </span>
        </button>
      </li>
    );
  }

  return (
    <div class="layout-piantina assegnazione">
      <div class="assegnazione__piantina">
        <SchedeSale sale={dati.sale} attiva={sala?.id ?? ''} onCambia={setSalaId} />
        <p class="suggerimento">
          {scelta
            ? unisci
              ? `Tocca i tavoli liberi da unire a ${scelta.nome}; ritocca un suo tavolo per toglierlo.`
              : `Tocca il tavolo per ${scelta.nome}, oppure trascinalo.`
            : 'Trascina una prenotazione su un tavolo, oppure toccala e poi tocca il tavolo. Trascina un tavolo assegnato su un altro per spostarlo.'}
        </p>
        {sala && tavoliSala.length === 0 ? (
          <p class="segnaposto">La piantina di questa sala non è ancora disegnata.</p>
        ) : (
          sala && (
            <ContenitorePiantina>
              <Piantina
                sala={sala}
                tavoli={tavoliSala}
                unioni={dati.unioni}
                stati={stati}
                note={note}
                gruppi={decorazioni.gruppi}
                seggioloni={decorazioni.seggioloni}
                numeri={decorazioni.numeri}
                apparecchiatura={decorazioni.apparecchiatura}
                disabilitati={disabilitati}
                trascinabili={trascinabili}
                onTocca={toccaTavolo}
                onPremi={(id, e) => {
                  const occ = occupanti.get(id);
                  if (occ) inizia(occ, e, true);
                }}
                etichetta={`Assegna i tavoli: ${sala.nome}`}
              />
            </ContenitorePiantina>
          )
        )}
        <Legenda stati={['libero', 'prenotato', 'arrivato', 'selezionato']} />
      </div>

      <aside class="pannello" aria-live="polite">
        {serata.doppioTurno && (
          <div class="schede-sale" role="tablist" aria-label="Turno">
            {([1, 2] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                class="schede-sale__voce"
                aria-selected={turnoVisto === t}
                onClick={() => {
                  setTurno(t);
                  setSceltaId(null);
                }}
              >
                {t}° turno · {t === 1 ? serata.inizioTurno1 : serata.inizioTurno2}
              </button>
            ))}
          </div>
        )}

        <div class="azioni">
          <button type="button" disabled={occupato || tutteDaAssegnare.length === 0} onClick={() => void assegnaAutomaticamente()}>
            Assegna tavoli
            {tutteDaAssegnare.length > 0 && ` (${tutteDaAssegnare.length})`}
          </button>
          {daTogliere.length > 0 && (
            <PulsanteConferma
              etichetta="Togli tutti i tavoli"
              domanda={`Togliere il tavolo a ${
                daTogliere.length === 1 ? '1 prenotazione' : `${daTogliere.length} prenotazioni`
              } di questa serata? Tornano tutte "senza tavolo". Chi è già arrivato resta al suo tavolo.`}
              conferma="Sì, togli i tavoli"
              disabled={occupato}
              onConferma={() => {
                setSceltaId(null);
                setUnisci(false);
                void salvaTutte(
                  daTogliere.map((p) => ({ ...p, tavoliIds: [], salaId: undefined })),
                  daTogliere.length === 1 ? 'Tolto il tavolo a 1 prenotazione.' : `Tolti i tavoli a ${daTogliere.length} prenotazioni.`,
                );
              }}
            />
          )}
        </div>

        <SedieFuori apparecchiatura={decorazioni.apparecchiatura} titolo={serata.doppioTurno ? `Sedie fuori · ${turnoVisto}° turno` : 'Sedie fuori'} />

        {messaggio && (
          <p class={messaggio.tipo === 'ok' ? 'avviso-ok' : 'avviso-errore'} role={messaggio.tipo === 'ok' ? 'status' : 'alert'}>
            {messaggio.testo}
          </p>
        )}

        {scelta && (
          <div class="scheda scheda-scelta">
            <h2>{scelta.nome}</h2>
            <p class="sottotitolo">
              {scelta.ora} · {testoPersone(scelta)}
              {scelta.note ? ` · ${scelta.note}` : ''}
            </p>
            <p>
              {scelta.tavoliIds.length > 0 ? (
                <>
                  Tavolo <strong>{postoPrenotazione(scelta, dati)}</strong>
                </>
              ) : (
                (postoPrenotazione(scelta, dati) ?? 'Senza tavolo')
              )}
            </p>
            <div class="azioni azioni--piccole">
              {scelta.tavoliIds.length > 0 && (
                <button type="button" aria-pressed={unisci} onClick={() => setUnisci(!unisci)}>
                  {unisci ? 'Fine unione' : 'Unisci altri tavoli'}
                </button>
              )}
              {(scelta.tavoliIds.length > 0 || scelta.salaId) && (
                <button type="button" onClick={() => togli(scelta)}>
                  Togli il tavolo
                </button>
              )}
              <button type="button" onClick={() => onModifica(scelta)}>
                Modifica
              </button>
            </div>
          </div>
        )}

        <section data-lista-da-assegnare>
          <h2 class="titolo-sezione">Senza tavolo · {senzaTavolo.length}</h2>
          {senzaTavolo.length === 0 ? (
            <p class="sottotitolo">Tutte le prenotazioni di questo turno hanno un tavolo.</p>
          ) : (
            <ul class="lista-assegna">
              {senzaTavolo.map((p) => (
                voce(p)
              ))}
            </ul>
          )}
        </section>

        {conTavolo.length > 0 && (
          <section>
            <h2 class="titolo-sezione">Con il tavolo · {conTavolo.length}</h2>
            <ul class="lista-assegna">
              {conTavolo.map((p) => (
                voce(p)
              ))}
            </ul>
          </section>
        )}
      </aside>

      {trascinata && trascina && (
        <div class="fantasma-trascina" style={{ left: `${trascina.x}px`, top: `${trascina.y}px` }} aria-hidden="true">
          {trascinata.nome} · {postiRichiesti(trascinata)}
        </div>
      )}
    </div>
  );
}
