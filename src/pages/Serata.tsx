import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Id, type Prenotazione, type StatoPrenotazione } from '../data';
import { ID_SALA_SOTTERRANEA } from '../data/datiIniziali';
import { nomeCombinazione, seggioloniUsati, tavoliOccupati } from '../logic/assegnazioneTavoli';
import { dataDaIndirizzo, dataLocale, spostaGiorno, turnoPerOra } from '../logic/date';
import { serveBackup } from '../logic/backup';
import { minutiRitardo, oraArrotondata, oraAttuale, riepilogoSerata } from '../logic/serata';
import { messaggioErrore } from '../ui/errori';
import { caricaGiorno, decorazioniPiantina, NOMI_STATO, postoPrenotazione, testoPersone, titoloData, type DatiGiorno } from '../ui/giorno';
import { ModuloPrenotazione } from '../ui/ModuloPrenotazione';
import { ContenitorePiantina, Legenda, Piantina, type StatoTavolo } from '../ui/Piantina';
import { SchedeSale } from '../ui/SchedeSale';

type Modulo = { iniziale?: Prenotazione; predefiniti?: { ora?: string; stato?: StatoPrenotazione; tavoliIds?: Id[] } };

/** Vista della serata: contatori, chi deve arrivare, chi è arrivato, piantina con lo stato dei tavoli. */
export function Serata() {
  const [data, setData] = useState(() => dataDaIndirizzo(location.hash) ?? dataLocale());
  const [dati, setDati] = useState<DatiGiorno | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [turnoScelto, setTurnoScelto] = useState<1 | 2 | null>(null);
  const [salaId, setSalaId] = useState<Id | null>(null);
  const [tavoloScelto, setTavoloScelto] = useState<Id | null>(null);
  const [modulo, setModulo] = useState<Modulo | null>(null);
  const [adesso, setAdesso] = useState(oraAttuale);
  const richiesta = useRef(data);

  async function carica(giorno: string) {
    richiesta.current = giorno;
    try {
      const letti = await caricaGiorno(giorno);
      if (richiesta.current === giorno) setDati(letti);
    } catch {
      setErrore('Impossibile leggere i dati dal dispositivo.');
    }
  }

  useEffect(() => {
    void carica(data);
    setTavoloScelto(null);
    setTurnoScelto(null);
  }, [data]);

  // L'ora attuale serve per i ritardi e per il turno in corso.
  useEffect(() => {
    const id = setInterval(() => setAdesso(oraAttuale()), 30_000);
    return () => clearInterval(id);
  }, []);

  async function cambiaStato(p: Prenotazione, stato: StatoPrenotazione) {
    setErrore(null);
    try {
      await (await getDati()).salvaPrenotazione({ ...p, stato, arrivatoAlle: undefined });
    } catch (e) {
      setErrore(messaggioErrore(e));
    }
    await carica(data);
  }

  if (!dati) return errore ? <p class="avviso-errore">{errore}</p> : null;
  const pronti = dati.data === data;
  const oggi = data === dataLocale();
  const { serata } = dati;
  const turno: 1 | 2 = turnoScelto ?? (serata.doppioTurno && oggi ? turnoPerOra(adesso, serata) : 1);

  const sale = dati.sale.filter((s) => s.id !== ID_SALA_SOTTERRANEA || serata.salaSottoAperta);
  const sala = sale.find((s) => s.id === salaId) ?? sale[0];
  const idsSale = new Set(sale.map((s) => s.id));
  const tavoliAperti = dati.tavoli.filter((t) => idsSale.has(t.salaId));
  const r = riepilogoSerata(dati.prenotazioni, turno, tavoliAperti, dati.unioni);
  const seggioloniInUso = seggioloniUsati(dati.prenotazioni, turno);
  const occupati = tavoliOccupati(dati.prenotazioni, turno);
  const decorazioni = decorazioniPiantina([...new Set(occupati.values())], dati);

  const delTurno = dati.prenotazioni.filter((p) => p.turno === turno);
  const daArrivare = delTurno.filter((p) => p.stato === 'in_attesa');
  const arrivati = delTurno.filter((p) => p.stato === 'arrivato');
  const altre = delTurno.filter((p) => p.stato === 'non_presentato');

  const tavoliSala = sala ? dati.tavoli.filter((t) => t.salaId === sala.id) : [];
  // Un tavolo libero toccato si evidenzia col suo doppio, se anche l'altra metà è libera.
  const scelti = new Set(tavoloScelto ? (occupati.has(tavoloScelto) ? [tavoloScelto] : tavoliPer(tavoloScelto)) : []);
  const stati = new Map<Id, StatoTavolo>();
  const note = new Map<Id, string>();
  for (const t of tavoliSala) {
    const p = occupati.get(t.id);
    if (!t.attivo) stati.set(t.id, 'inattivo');
    else if (scelti.has(t.id)) stati.set(t.id, 'selezionato');
    else if (p) stati.set(t.id, p.stato === 'arrivato' ? 'arrivato' : 'prenotato');
    if (p) note.set(t.id, p.nome.slice(0, 10));
  }

  const prenotazioneScelta = tavoloScelto ? occupati.get(tavoloScelto) : undefined;
  const tavoloLibero = tavoloScelto && !prenotazioneScelta ? dati.tavoli.find((t) => t.id === tavoloScelto) : undefined;

  /** Tavoli da proporre per un tavolo libero toccato: il doppio intero se entrambe le metà sono libere. */
  function tavoliPer(id: Id): Id[] {
    const doppio = dati!.unioni.find((u) => u.tipo === 'standard' && u.tavoliIds.includes(id));
    return doppio && doppio.tavoliIds.every((x) => !occupati.has(x)) ? doppio.tavoliIds : [id];
  }

  const oraNuova = oggi ? oraArrotondata() : turno === 2 ? serata.inizioTurno2 : serata.inizioTurno1;

  const scheda = (p: Prenotazione) => (
    <SchedaPrenotazione
      key={p.id}
      p={p}
      posto={postoPrenotazione(p, dati)}
      ritardo={oggi ? minutiRitardo(p, adesso) : 0}
      onStato={(s) => void cambiaStato(p, s)}
      onModifica={() => setModulo({ iniziale: p })}
    />
  );

  return (
    <section>
      <header class="intestazione">
        <div>
          <h1>{oggi ? 'Stasera' : 'Serata'}</h1>
          <span class="sottotitolo">
            <time dateTime={data}>{titoloData(data)}</time>
            {serata.doppioTurno && ` · doppio turno ${serata.inizioTurno1} e ${serata.inizioTurno2}`}
          </span>
        </div>
        <div class="azioni">
          <button type="button" aria-label="Giorno precedente" onClick={() => setData(spostaGiorno(data, -1))}>
            ‹
          </button>
          {!oggi && (
            <button type="button" onClick={() => setData(dataLocale())}>
              Oggi
            </button>
          )}
          <button type="button" aria-label="Giorno successivo" onClick={() => setData(spostaGiorno(data, 1))}>
            ›
          </button>
          <button type="button" class="primario" disabled={!pronti} onClick={() => setModulo({ predefiniti: { ora: oraNuova } })}>
            Nuova prenotazione
          </button>
        </div>
      </header>

      {serata.doppioTurno && (
        <div class="scelta-turno" role="group" aria-label="Turno">
          {([1, 2] as const).map((t) => (
            <button key={t} type="button" aria-pressed={turno === t} onClick={() => setTurnoScelto(t)}>
              {t}° turno · {t === 1 ? serata.inizioTurno1 : serata.inizioTurno2}
            </button>
          ))}
        </div>
      )}

      <div class="contatori" aria-live="polite">
        <Contatore valore={r.personeAttese} etichetta="persone attese" />
        <Contatore valore={r.personeArrivate} etichetta="persone arrivate" />
        <Contatore valore={r.prenotazioniDaArrivare} etichetta={r.prenotazioniDaArrivare === 1 ? 'tavolo da arrivare' : 'tavoli da arrivare'} />
        <Contatore valore={r.tavoliLiberi} di={r.tavoliTotali} etichetta="tavoli liberi" />
      </div>
      {seggioloniInUso > 0 && (
        <p class="suggerimento">
          Seggioloni in questo turno: {seggioloniInUso} su {dati.impostazioni.seggioloni}
        </p>
      )}

      {errore && (
        <p class="avviso-errore" role="alert">
          {errore}
        </p>
      )}
      {oggi && serveBackup(dati.impostazioni.ultimoBackup) && (
        <p class="avviso avviso--azione">
          <span>
            {dati.impostazioni.ultimoBackup ? 'È passata più di una settimana dall\'ultimo backup.' : 'Non hai ancora fatto un backup dei dati.'}
          </span>
          <a href="#/impostazioni">Vai al backup</a>
        </p>
      )}
      {r.daAssegnare > 0 && (
        <p class="avviso">
          {r.daAssegnare === 1 ? '1 prenotazione non ha' : `${r.daAssegnare} prenotazioni non hanno`} ancora un tavolo.
        </p>
      )}

      <div class="layout-serata">
        <div class="colonna-liste">
          <section aria-labelledby="titolo-da-arrivare">
            <h2 id="titolo-da-arrivare" class="titolo-sezione">
              Da arrivare <span class="conteggio">{daArrivare.length}</span>
            </h2>
            {daArrivare.length === 0 ? (
              <p class="sottotitolo">Nessuno da aspettare.</p>
            ) : (
              <ul class="lista-schede">{daArrivare.map(scheda)}</ul>
            )}
          </section>
          <section aria-labelledby="titolo-arrivati">
            <h2 id="titolo-arrivati" class="titolo-sezione">
              Arrivati <span class="conteggio">{arrivati.length}</span>
            </h2>
            {arrivati.length === 0 ? <p class="sottotitolo">Ancora nessuno.</p> : <ul class="lista-schede">{arrivati.map(scheda)}</ul>}
          </section>
          {altre.length > 0 && (
            <section aria-labelledby="titolo-non-presentati">
              <h2 id="titolo-non-presentati" class="titolo-sezione">
                Non presentati <span class="conteggio">{altre.length}</span>
              </h2>
              <ul class="lista-schede">{altre.map(scheda)}</ul>
            </section>
          )}
        </div>

        <div>
          {sala && <SchedeSale sale={sale} attiva={sala.id} onCambia={(id) => { setSalaId(id); setTavoloScelto(null); }} />}
          {sala && tavoliSala.length === 0 && <p class="segnaposto">La piantina di questa sala non è ancora disegnata.</p>}
          {sala && tavoliSala.length > 0 && (
            <ContenitorePiantina>
              <Piantina
                sala={sala}
                tavoli={tavoliSala}
                unioni={dati.unioni}
                stati={stati}
                note={note}
                gruppi={decorazioni.gruppi}
                seggioloni={decorazioni.seggioloni}
                onTocca={(id) => setTavoloScelto(id === tavoloScelto ? null : id)}
                etichetta={`Sala: ${sala.nome}`}
              />
            </ContenitorePiantina>
          )}
          <Legenda stati={['libero', 'prenotato', 'arrivato', 'selezionato']} />

          <div aria-live="polite" class="dettaglio-tavolo">
            {prenotazioneScelta && <ul class="lista-schede">{scheda(prenotazioneScelta)}</ul>}
            {tavoloLibero && (
              <div class="scheda">
                <h2>Tavolo {nomeCombinazione(tavoliPer(tavoloLibero.id), dati.tavoli, dati.unioni)} libero</h2>
                <div class="azioni">
                  <button
                    type="button"
                    class="primario"
                    onClick={() => setModulo({ predefiniti: { ora: oraArrotondata(), stato: 'arrivato', tavoliIds: tavoliPer(tavoloLibero.id) } })}
                    disabled={!oggi}
                  >
                    Clienti senza prenotazione
                  </button>
                  <button type="button" onClick={() => setModulo({ predefiniti: { ora: oraNuova, tavoliIds: tavoliPer(tavoloLibero.id) } })}>
                    Prenota questo tavolo
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {modulo && pronti && (
        <ModuloPrenotazione
          key={modulo.iniziale?.id ?? 'nuova'}
          dati={dati}
          iniziale={modulo.iniziale}
          predefiniti={modulo.predefiniti}
          onChiudi={() => setModulo(null)}
          onSalvato={() => {
            setModulo(null);
            setTavoloScelto(null);
            void carica(data);
          }}
        />
      )}
    </section>
  );
}

function Contatore({ valore, etichetta, di }: { valore: number; etichetta: string; di?: number }) {
  return (
    <div class="contatore-serata">
      <span class="contatore-serata__valore">
        {valore}
        {di !== undefined && <span class="contatore-serata__di">/{di}</span>}
      </span>
      <span class="contatore-serata__etichetta">{etichetta}</span>
    </div>
  );
}

interface PropsScheda {
  p: Prenotazione;
  posto: string | null;
  ritardo: number;
  onStato: (s: StatoPrenotazione) => void;
  onModifica: () => void;
}

function SchedaPrenotazione({ p, posto, ritardo, onStato, onModifica }: PropsScheda) {
  const telefono = p.telefono?.replace(/[^\d+]/g, '');
  return (
    <li class={`scheda-prenotazione scheda-prenotazione--${p.stato}${ritardo ? ' scheda-prenotazione--ritardo' : ''}`}>
      <div class="scheda-prenotazione__testa">
        <span class="voce-prenotazione__ora">{p.ora}</span>
        <span class="voce-prenotazione__corpo">
          <span class="voce-prenotazione__nome">{p.nome}</span>
          <span class="sottotitolo">
            {testoPersone(p)}
            {ritardo > 0 && <span class="testo-attenzione"> · in ritardo di {ritardo} min</span>}
          </span>
        </span>
        <span class={`voce-prenotazione__tavolo${posto ? '' : ' voce-prenotazione__tavolo--manca'}`}>{posto ?? 'Da assegnare'}</span>
      </div>
      {(p.note || telefono) && (
        <p class="scheda-prenotazione__note">
          {p.note}
          {p.note && telefono && ' · '}
          {telefono && <a href={`tel:${telefono}`}>{p.telefono}</a>}
        </p>
      )}
      <div class="azioni azioni--piccole">
        {p.stato === 'in_attesa' && (
          <>
            <button type="button" class="primario" onClick={() => onStato('arrivato')}>
              Arrivati
            </button>
            <button type="button" onClick={() => onStato('non_presentato')}>
              Non presentati
            </button>
          </>
        )}
        {p.stato !== 'in_attesa' && (
          <>
            <span class={`distintivo distintivo--${p.stato}`}>{NOMI_STATO[p.stato]}</span>
            <button type="button" onClick={() => onStato('in_attesa')}>
              Annulla
            </button>
          </>
        )}
        <button type="button" onClick={onModifica}>
          Modifica
        </button>
      </div>
    </li>
  );
}
