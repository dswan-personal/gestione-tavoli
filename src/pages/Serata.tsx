import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Id, type Prenotazione, type StatoPrenotazione } from '../data';
import { ID_SALA_SOTTERRANEA } from '../data/datiIniziali';
import { conflitti, seggioloniUsati, tavoliOccupati } from '../logic/assegnazioneTavoli';
import { dataDaIndirizzo, dataLocale, spostaGiorno, turnoPerOra } from '../logic/date';
import { serveBackup } from '../logic/backup';
import { minutiRitardo, oraArrotondata, oraAttuale, riepilogoSerata } from '../logic/serata';
import { messaggioErrore } from '../ui/errori';
import { caricaGiorno, decorazioniPiantina, nomeTavoli, NOMI_STATO, NOMI_TAG, postoPrenotazione, testoPersone, titoloData, type DatiGiorno } from '../ui/giorno';
import { ModuloPrenotazione } from '../ui/ModuloPrenotazione';
import { SaleSerata } from '../ui/SaleSerata';
import { AvvisoSedie } from '../ui/SedieFuori';
import { Icona } from '../ui/Icone';
import { IconeTag } from '../ui/IconeTag';
import { salaDispostaPerSerata } from '../logic/disposizione';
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
  /** Scheda aperta nella lista (una alla volta): il suo tavolo si evidenzia sulla piantina. */
  const [apertaId, setApertaId] = useState<Id | null>(null);
  /** "Modifica sale": piantina a tutto schermo per disporre le sale solo per questa serata. */
  const [saleAperte, setSaleAperte] = useState(false);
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
    // Tornando al tavolo dopo "Andati via": solo se nel frattempo nessun altro l'ha preso.
    if (p.stato === 'andato_via' && stato === 'arrivato' && dati) {
      const occupanti = conflitti(p.tavoliIds, dati.prenotazioni, p.turno, p.id);
      if (occupanti.length > 0) {
        setErrore(`Il tavolo di ${p.nome} è già stato dato a ${occupanti.map((o) => o.nome).join(', ')}: per rimetterli lì, prima sposta l'altra prenotazione.`);
        return;
      }
    }
    // L'orario di arrivo resta a chi è venuto (arrivati o andati via); si azzera tornando in attesa.
    const arrivatoAlle = stato === 'arrivato' || stato === 'andato_via' ? p.arrivatoAlle : undefined;
    try {
      await (await getDati()).salvaPrenotazione({ ...p, stato, arrivatoAlle, andatoViaAlle: undefined });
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
  const andatiVia = delTurno.filter((p) => p.stato === 'andato_via');
  const altre = delTurno.filter((p) => p.stato === 'non_presentato');

  const tavoliSala = sala ? dati.tavoli.filter((t) => t.salaId === sala.id) : [];
  // Un tavolo libero toccato si evidenzia col suo doppio, se anche l'altra metà è libera.
  const aperta = apertaId ? dati.prenotazioni.find((p) => p.id === apertaId) : undefined;
  const scelti = new Set(
    tavoloScelto
      ? occupati.has(tavoloScelto)
        ? [tavoloScelto]
        : tavoliPer(tavoloScelto)
      : (aperta?.tavoliIds ?? []),
  );
  const stati = new Map<Id, StatoTavolo>();
  const note = new Map<Id, string>();
  for (const t of tavoliSala) {
    const p = occupati.get(t.id);
    if (!t.attivo) stati.set(t.id, 'inattivo');
    else if (scelti.has(t.id)) stati.set(t.id, 'selezionato');
    else if (p) stati.set(t.id, p.stato === 'arrivato' ? 'arrivato' : oggi && minutiRitardo(p, adesso) > 0 ? 'ritardo' : 'prenotato');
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

  const scheda = (p: Prenotazione, sempreAperta = false) => (
    <SchedaPrenotazione
      key={p.id}
      p={p}
      posto={postoPrenotazione(p, dati)}
      ritardo={oggi ? minutiRitardo(p, adesso) : 0}
      aperta={sempreAperta || apertaId === p.id}
      onApri={
        sempreAperta
          ? undefined
          : () => {
              const nuova = apertaId === p.id ? null : p.id;
              setApertaId(nuova);
              setTavoloScelto(null);
              // La piantina passa alla sala del suo tavolo.
              const salaTavolo = nuova ? dati.tavoli.find((t) => t.id === p.tavoliIds[0])?.salaId : undefined;
              if (salaTavolo) setSalaId(salaTavolo);
            }
      }
      onStato={(s) => void cambiaStato(p, s)}
      onModifica={() => setModulo({ iniziale: p })}
    />
  );

  return (
    <section class="pagina-serata">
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
            <Icona nome="indietro" />
          </button>
          {!oggi && (
            <button type="button" onClick={() => setData(dataLocale())}>
              Oggi
            </button>
          )}
          <button type="button" aria-label="Giorno successivo" onClick={() => setData(spostaGiorno(data, 1))}>
            <Icona nome="avanti" />
          </button>
          <button type="button" disabled={!pronti} onClick={() => setSaleAperte(true)}>
            Modifica sale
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

      <AvvisoSedie apparecchiatura={decorazioni.apparecchiatura} />

      {/* Contatori in una riga sottile: lo spazio va alla lista e alla piantina. */}
      <div class="contatori-serata" aria-live="polite">
        <Contatore valore={r.personeAttese} etichetta="persone attese" />
        <Contatore valore={r.personeArrivate} etichetta="arrivate" />
        <Contatore valore={r.prenotazioniDaArrivare} etichetta={r.prenotazioniDaArrivare === 1 ? 'tavolo da arrivare' : 'tavoli da arrivare'} />
        <Contatore valore={r.tavoliLiberi} di={r.tavoliTotali} etichetta="tavoli liberi" />
        {seggioloniInUso > 0 && (
          <Contatore valore={seggioloniInUso} di={dati.impostazioni.seggioloni} etichetta={seggioloniInUso === 1 ? 'seggiolone' : 'seggioloni'} />
        )}
      </div>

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
              <ul class="lista-schede">{daArrivare.map((p) => scheda(p))}</ul>
            )}
          </section>
          <section aria-labelledby="titolo-arrivati">
            <h2 id="titolo-arrivati" class="titolo-sezione">
              Arrivati <span class="conteggio">{arrivati.length}</span>
            </h2>
            {arrivati.length === 0 ? <p class="sottotitolo">Ancora nessuno.</p> : <ul class="lista-schede">{arrivati.map((p) => scheda(p))}</ul>}
          </section>
          {andatiVia.length > 0 && (
            <section aria-labelledby="titolo-andati-via">
              <h2 id="titolo-andati-via" class="titolo-sezione">
                Andati via <span class="conteggio">{andatiVia.length}</span>
              </h2>
              <ul class="lista-schede">{andatiVia.map((p) => scheda(p))}</ul>
            </section>
          )}
          {altre.length > 0 && (
            <section aria-labelledby="titolo-non-presentati">
              <h2 id="titolo-non-presentati" class="titolo-sezione">
                Non presentati <span class="conteggio">{altre.length}</span>
              </h2>
              <ul class="lista-schede">{altre.map((p) => scheda(p))}</ul>
            </section>
          )}
        </div>

        <div class="colonna-piantina-serata">
          {sala && (
            <SchedeSale
              sale={sale}
              attiva={sala.id}
              note={new Map(sale.filter((x) => salaDispostaPerSerata(serata, x.id)).map((x) => [x.id, 'solo stasera']))}
              onCambia={(id) => {
                setSalaId(id);
                setTavoloScelto(null);
              }}
            />
          )}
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
                numeri={decorazioni.numeri}
                apparecchiatura={decorazioni.apparecchiatura}
                onTocca={(id) => setTavoloScelto(id === tavoloScelto ? null : id)}
                etichetta={`Sala: ${sala.nome}`}
              />
            </ContenitorePiantina>
          )}
          <Legenda stati={['libero', 'prenotato', 'arrivato', 'ritardo', 'selezionato']} />

          <div aria-live="polite" class="dettaglio-tavolo">
            {prenotazioneScelta && <ul class="lista-schede">{scheda(prenotazioneScelta, true)}</ul>}
            {tavoloLibero && (
              <div class="scheda">
                <h2>Tavolo {nomeTavoli(tavoliPer(tavoloLibero.id), dati, turno)} libero</h2>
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

      {saleAperte && pronti && (
        <SaleSerata
          dati={dati}
          onCambiato={() => carica(data)}
          onModifica={(p) => setModulo({ iniziale: p })}
          onChiudi={() => setSaleAperte(false)}
        />
      )}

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
    <div class="contatore-mini">
      <span class="contatore-mini__valore">
        {valore}
        {di !== undefined && <span class="contatore-mini__di">/{di}</span>}
      </span>
      <span class="contatore-mini__etichetta">{etichetta}</span>
    </div>
  );
}

interface PropsScheda {
  p: Prenotazione;
  posto: string | null;
  ritardo: number;
  /** Mostra persone, note e pulsanti; chiusa è una riga sola (orario, nome, tavolo). */
  aperta: boolean;
  /** Tocco sulla riga: apre o chiude. Senza, la scheda resta sempre aperta. */
  onApri?: () => void;
  onStato: (s: StatoPrenotazione) => void;
  onModifica: () => void;
}

function SchedaPrenotazione({ p, posto, ritardo, aperta, onApri, onStato, onModifica }: PropsScheda) {
  const telefono = p.telefono?.replace(/[^\d+]/g, '');
  const riga = (
    <>
      <span class="voce-prenotazione__ora">{p.ora}</span>
      <span class="scheda-prenotazione__nome">
        {p.nome}
        <IconeTag tag={p.tag} />
        {ritardo > 0 && (
          <span class="scheda-prenotazione__stato scheda-prenotazione__stato--ritardo">
            <Icona nome="ritardo" dimensione={18} titolo="In ritardo" />+{ritardo}′
          </span>
        )}
        {p.stato === 'arrivato' && (
          <span class="scheda-prenotazione__stato scheda-prenotazione__stato--arrivato">
            <Icona nome="arrivato" dimensione={18} titolo="Arrivati" />
          </span>
        )}
      </span>
      <span class={`voce-prenotazione__tavolo${posto ? '' : ' voce-prenotazione__tavolo--manca'}`}>{posto ?? 'Da assegnare'}</span>
    </>
  );
  return (
    <li
      class={`scheda-prenotazione scheda-prenotazione--${p.stato}${ritardo ? ' scheda-prenotazione--ritardo' : ''}${aperta ? ' scheda-prenotazione--aperta' : ''}`}
    >
      {onApri ? (
        <button type="button" class="scheda-prenotazione__testa" aria-expanded={aperta} onClick={onApri}>
          {riga}
        </button>
      ) : (
        <div class="scheda-prenotazione__testa">{riga}</div>
      )}
      {aperta && (
        <div class="scheda-prenotazione__corpo">
          <p class="scheda-prenotazione__note">
            {testoPersone(p)}
            {ritardo > 0 && <span class="testo-attenzione"> · in ritardo di {ritardo} min</span>}
            {p.tag?.length ? ` · ${p.tag.map((t) => NOMI_TAG[t]).join(', ')}` : ''}
            {p.motivoBlocco && ` (${p.motivoBlocco})`}
            {p.note && ` · ${p.note}`}
            {telefono && (
              <>
                {' · '}
                <a href={`tel:${telefono}`}>{p.telefono}</a>
              </>
            )}
          </p>
          <AzioniScheda p={p} onStato={onStato} onModifica={onModifica} />
        </div>
      )}
    </li>
  );
}

function AzioniScheda({ p, onStato, onModifica }: Pick<PropsScheda, 'p' | 'onStato' | 'onModifica'>) {
  return (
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
        {p.stato === 'arrivato' && (
          <>
            <span class={`distintivo distintivo--${p.stato}`}>{NOMI_STATO[p.stato]}</span>
            <button type="button" class="primario" onClick={() => onStato('andato_via')}>
              Andati via
            </button>
            <button type="button" onClick={() => onStato('in_attesa')}>
              Annulla
            </button>
          </>
        )}
        {p.stato === 'andato_via' && (
          <>
            <span class={`distintivo distintivo--${p.stato}`}>{NOMI_STATO[p.stato]}</span>
            <button type="button" onClick={() => onStato('arrivato')}>
              Annulla
            </button>
          </>
        )}
        {p.stato !== 'in_attesa' && p.stato !== 'arrivato' && p.stato !== 'andato_via' && (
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
  );
}
