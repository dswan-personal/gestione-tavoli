import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Id, type Prenotazione, type StatoPrenotazione } from '../data';
import { ID_SALA_SOTTERRANEA } from '../data/datiIniziali';
import { conflitti, seggioloniUsati, tavoliOccupati, turniDi } from '../logic/assegnazioneTavoli';
import { AssegnazioneTavoli } from '../ui/AssegnazioneTavoli';
import { dataDaIndirizzo, dataLocale, spostaGiorno, turnoPerOra } from '../logic/date';
import { assegnaESalva, senzaTavoloDivise } from '../ui/assegnaAutomatica';
import { corrispondeRicerca, minutiRitardo, oraArrotondata, oraAttuale, riepilogoSerata } from '../logic/serata';
import { messaggioErrore } from '../ui/errori';
import { caricaGiorno, decorazioniPiantina, NOMI_STATO, NOMI_TAG, postoPrenotazione, testoPersone, titoloData, type DatiGiorno } from '../ui/giorno';
import { ModuloPrenotazione } from '../ui/ModuloPrenotazione';
import { SaleSerata } from '../ui/SaleSerata';
import { AvvisoSedie } from '../ui/SedieFuori';
import { Icona } from '../ui/Icone';
import { IconeTag } from '../ui/IconeTag';
import { salaDispostaPerSerata } from '../logic/disposizione';

type Modulo = { iniziale?: Prenotazione; predefiniti?: { ora?: string; stato?: StatoPrenotazione; tavoliIds?: Id[] } };

/** Vista della serata: contatori, chi deve arrivare, chi è arrivato, piantina con lo stato dei tavoli. */
export function Serata() {
  const [data, setData] = useState(() => dataDaIndirizzo(location.hash) ?? dataLocale());
  const [dati, setDati] = useState<DatiGiorno | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [turnoScelto, setTurnoScelto] = useState<1 | 2 | null>(null);
  const [modulo, setModulo] = useState<Modulo | null>(null);
  const [adesso, setAdesso] = useState(oraAttuale);
  /** Prenotazione già scelta quando si apre la piantina (dal tavolo di una scheda). */
  const [apertaId, setApertaId] = useState<Id | null>(null);
  /** "Modifica sale": piantina a tutto schermo per disporre le sale solo per questa serata. */
  const [saleAperte, setSaleAperte] = useState(false);
  /** "Piantina": la piantina della serata a tutto schermo (la lista resta la vista principale). */
  const [piantinaAperta, setPiantinaAperta] = useState(false);
  const [messaggio, setMessaggio] = useState<string | null>(null);
  const [assegnando, setAssegnando] = useState(false);
  /** Ricerca per nome (o telefono): a che tavolo va una prenotazione. */
  const [ricerca, setRicerca] = useState('');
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
    setTurnoScelto(null);
    setMessaggio(null);
  }, [data]);

  // Esc chiude la piantina a tutto schermo (se non c'è un dialogo aperto sopra).
  useEffect(() => {
    if (!piantinaAperta) return;
    const tasto = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setPiantinaAperta(false);
    };
    window.addEventListener('keydown', tasto);
    return () => window.removeEventListener('keydown', tasto);
  }, [piantinaAperta]);

  async function assegnaTavoli() {
    if (!dati) return;
    setAssegnando(true);
    setErrore(null);
    setMessaggio(null);
    try {
      const esito = await assegnaESalva(dati);
      if (esito.incompleto) setErrore(esito.messaggio);
      else setMessaggio(esito.messaggio);
    } catch (e) {
      setErrore(messaggioErrore(e));
    }
    await carica(data);
    setAssegnando(false);
  }

  // L'ora attuale serve per i ritardi e per il turno in corso.
  useEffect(() => {
    const id = setInterval(() => setAdesso(oraAttuale()), 30_000);
    return () => clearInterval(id);
  }, []);

  async function cambiaStato(p: Prenotazione, stato: StatoPrenotazione) {
    setErrore(null);
    // Tornando al tavolo dopo "Andati via": solo se nel frattempo nessun altro l'ha preso.
    if (p.stato === 'andato_via' && stato === 'arrivato' && dati) {
      const occupanti = conflitti(p.tavoliIds, dati.prenotazioni, turniDi(p), p.id);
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
  const idsSale = new Set(sale.map((s) => s.id));
  const tavoliAperti = dati.tavoli.filter((t) => idsSale.has(t.salaId));
  const r = riepilogoSerata(dati.prenotazioni, turno, tavoliAperti, dati.unioni);
  const divise = senzaTavoloDivise(dati);
  const seggioloniInUso = seggioloniUsati(dati.prenotazioni, turno);
  const occupati = tavoliOccupati(dati.prenotazioni, turno);
  const decorazioni = decorazioniPiantina([...new Set(occupati.values())], dati);

  // Cercando, si guardano tutti e due i turni.
  const cercando = ricerca.trim() !== '';
  const delTurno = dati.prenotazioni.filter((p) => (cercando || p.turno === turno) && corrispondeRicerca(p, ricerca));
  const trovate = cercando ? delTurno.filter((p) => p.stato !== 'cancellata').length : 0;
  const daArrivare = delTurno.filter((p) => p.stato === 'in_attesa');
  const arrivati = delTurno.filter((p) => p.stato === 'arrivato');
  const andatiVia = delTurno.filter((p) => p.stato === 'andato_via');
  const altre = delTurno.filter((p) => p.stato === 'non_presentato');

  const oraNuova = oggi ? oraArrotondata() : turno === 2 ? serata.inizioTurno2 : serata.inizioTurno1;

  /**
   * Apre la piantina a tutto schermo; con una prenotazione, già scelta: sulla sala del suo tavolo, oppure
   * con i tavoli liberi adatti evidenziati se non ce l'ha ancora.
   */
  function apriPiantina(p?: Prenotazione) {
    setApertaId(p?.id ?? null);
    setPiantinaAperta(true);
  }

  const scheda = (p: Prenotazione) => (
    <SchedaPrenotazione
      key={p.id}
      p={p}
      posto={postoPrenotazione(p, dati)}
      ritardo={oggi ? minutiRitardo(p, adesso) : 0}
      onTavolo={p.stato === 'in_attesa' || p.stato === 'arrivato' ? () => apriPiantina(p) : undefined}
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
          <button type="button" disabled={!pronti} onClick={() => apriPiantina()}>
            <Icona nome="tavoli" dimensione={20} /> Piantina
          </button>
          <button type="button" disabled={!pronti} onClick={() => setSaleAperte(true)}>
            Modifica sale
          </button>
          {oggi && (
            <button
              type="button"
              disabled={!pronti}
              onClick={() => setModulo({ predefiniti: { ora: oraArrotondata(), stato: 'arrivato' } })}
            >
              Senza prenotazione
            </button>
          )}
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

      {/* Contatori in una riga sottile: lo spazio va alle liste. */}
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
      {messaggio && !errore && (
        <p class="avviso-ok" role="status">
          {messaggio}
        </p>
      )}
      {(divise.sopra.length > 0 || divise.giu.length > 0) && (
        <p class="avviso avviso--azione">
          <span>
            {divise.sopra.length > 0 &&
              (divise.sopra.length === 1 ? '1 prenotazione non ha ancora un tavolo.' : `${divise.sopra.length} prenotazioni non hanno ancora un tavolo.`)}
            {divise.sopra.length > 0 && divise.giu.length > 0 && ' '}
            {divise.giu.length > 0 &&
              (divise.giu.length === 1 ? '1 gruppo grande da sistemare giù.' : `${divise.giu.length} gruppi grandi da sistemare giù.`)}
          </span>
          {divise.sopra.length > 0 && (
            <button type="button" class="primario" disabled={!pronti || assegnando} onClick={() => void assegnaTavoli()}>
              Assegna sala principale e saletta ({divise.sopra.length})
            </button>
          )}
        </p>
      )}

      <div class="ricerca-serata" role="search">
        <label class="ricerca-serata__campo">
          <Icona nome="cerca" />
          <input
            type="search"
            value={ricerca}
            maxLength={60}
            placeholder="Cerca una prenotazione per nome o telefono"
            aria-label="Cerca una prenotazione per nome o telefono"
            onInput={(e) => setRicerca(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Escape' && setRicerca('')}
          />
        </label>
        {cercando && (
          <>
            <span class="ricerca-serata__esito" aria-live="polite">
              {trovate === 0 ? 'Nessuna prenotazione trovata' : trovate === 1 ? '1 prenotazione trovata' : `${trovate} prenotazioni trovate`}
              {serata.doppioTurno && trovate > 0 && ' (tutti e due i turni)'}
            </span>
            <button type="button" onClick={() => setRicerca('')}>
              Mostra tutte
            </button>
          </>
        )}
      </div>

      {/* Layout A: due colonne a tutta pagina, ognuna scorre per conto suo. */}
      <div class="colonne-serata">
        <section class="colonna-serata" aria-labelledby="titolo-da-arrivare">
          <h2 id="titolo-da-arrivare" class="titolo-sezione">
            Da arrivare <span class="conteggio">{daArrivare.length}</span>
          </h2>
          <div class="colonna-serata__lista">
            {daArrivare.length === 0 ? <p class="sottotitolo">Nessuno da aspettare.</p> : <ul class="lista-schede">{daArrivare.map(scheda)}</ul>}
            {altre.length > 0 && (
              <details class="gruppo-chiuso">
                <summary class="titolo-sezione">
                  Non presentati <span class="conteggio">{altre.length}</span>
                </summary>
                <ul class="lista-schede">{altre.map(scheda)}</ul>
              </details>
            )}
          </div>
        </section>
        <section class="colonna-serata" aria-labelledby="titolo-arrivati">
          <h2 id="titolo-arrivati" class="titolo-sezione">
            Arrivati <span class="conteggio">{arrivati.length}</span>
          </h2>
          <div class="colonna-serata__lista">
            {arrivati.length === 0 ? <p class="sottotitolo">Ancora nessuno.</p> : <ul class="lista-schede">{arrivati.map(scheda)}</ul>}
            {andatiVia.length > 0 && (
              <details class="gruppo-chiuso">
                <summary class="titolo-sezione">
                  Andati via <span class="conteggio">{andatiVia.length}</span>
                </summary>
                <ul class="lista-schede">{andatiVia.map(scheda)}</ul>
              </details>
            )}
          </div>
        </section>
      </div>

      {piantinaAperta && pronti && (
        <div class="sale-serata piantina-serata" role="dialog" aria-modal="true" aria-labelledby="titolo-piantina-serata">
          <header class="sale-serata__testa">
            <div>
              <h1 id="titolo-piantina-serata">Piantina</h1>
              <span class="sottotitolo">{titoloData(data)}</span>
            </div>
            <button type="button" class="primario" onClick={() => setPiantinaAperta(false)}>
              Fine
            </button>
          </header>
          <div class="sale-serata__corpo">
            <AssegnazioneTavoli
              key={`${data}:${apertaId ?? ''}`}
              dati={dati}
              sale={sale}
              noteSale={new Map(sale.filter((x) => salaDispostaPerSerata(serata, x.id)).map((x) => [x.id, 'solo stasera']))}
              turnoIniziale={turno}
              sceltaIniziale={apertaId ?? undefined}
              ritardo={oggi ? (p) => minutiRitardo(p, adesso) : undefined}
              onCambiato={() => carica(data)}
              onModifica={(p) => setModulo({ iniziale: p })}
              azioniScelta={(p) => <AzioniStato p={p} onStato={(st) => void cambiaStato(p, st)} />}
              tavoloLibero={(ids, nome) => (
                <div class="scheda">
                  <h2>Tavolo {nome} libero</h2>
                  <div class="azioni">
                    <button
                      type="button"
                      class="primario"
                      onClick={() => setModulo({ predefiniti: { ora: oraArrotondata(), stato: 'arrivato', tavoliIds: ids } })}
                      disabled={!oggi}
                    >
                      Clienti senza prenotazione
                    </button>
                    <button type="button" onClick={() => setModulo({ predefiniti: { ora: oraNuova, tavoliIds: ids } })}>
                      Prenota questo tavolo
                    </button>
                  </div>
                </div>
              )}
            />
          </div>
        </div>
      )}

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
          onSalvato={(daSistemare) => {
            setModulo(null);
            void carica(data);
            if (daSistemare) {
              setApertaId(daSistemare);
              setPiantinaAperta(true);
            }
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
  /** Tocco sul numero del tavolo: apre la piantina con quel tavolo evidenziato. */
  onTavolo?: () => void;
  onStato: (s: StatoPrenotazione) => void;
  onModifica: () => void;
}

/** Riga della serata, sempre aperta: orario, nome e tavolo grandi, poi persone e note, poi i tasti. */
function SchedaPrenotazione({ p, posto, ritardo, onTavolo, onStato, onModifica }: PropsScheda) {
  const telefono = p.telefono?.replace(/[^\d+]/g, '');
  const tavolo = posto ?? 'Da assegnare';
  const classeTavolo = `voce-prenotazione__tavolo${posto ? '' : ' voce-prenotazione__tavolo--manca'}`;
  return (
    <li class={`scheda-prenotazione scheda-prenotazione--${p.stato}${ritardo ? ' scheda-prenotazione--ritardo' : ''}`}>
      <div class="scheda-prenotazione__testa">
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
        {onTavolo ? (
          <button type="button" class={`${classeTavolo} scheda-prenotazione__tavolo`} aria-label={posto ? `Tavolo ${posto}: vedi sulla piantina` : `Scegli il tavolo per ${p.nome} sulla piantina`} onClick={onTavolo}>
            {tavolo}
          </button>
        ) : (
          <span class={classeTavolo}>{tavolo}</span>
        )}
      </div>
      <div class="scheda-prenotazione__corpo">
        <p class="scheda-prenotazione__note">
          <strong>{testoPersone(p)}</strong>
          {p.stato === 'arrivato' && p.arrivatoAlle && ` · arrivati alle ${oraDi(p.arrivatoAlle)}`}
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
    </li>
  );
}

/** Ora locale (HH:MM) di un istante ISO. */
function oraDi(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function AzioniScheda({ p, onStato, onModifica }: Pick<PropsScheda, 'p' | 'onStato' | 'onModifica'>) {
  return (
    <div class="azioni azioni--piccole">
      <AzioniStato p={p} onStato={onStato} />
      <button type="button" onClick={onModifica}>
        Modifica
      </button>
    </div>
  );
}

/** Pulsanti per cambiare lo stato (Arrivati, Andati via, Annulla...): nella scheda e nella piantina. */
function AzioniStato({ p, onStato }: Pick<PropsScheda, 'p' | 'onStato'>) {
  return (
      <>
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
      </>
  );
}
