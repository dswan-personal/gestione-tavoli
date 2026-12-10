import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Prenotazione, type Serata } from '../data';
import { ID_SALA_SOTTERRANEA } from '../data/datiIniziali';
import { daAssegnare } from '../logic/assegnazioneTavoli';
import { dataDaIndirizzo, dataLocale, isData, isOra, spostaGiorno } from '../logic/date';
import { messaggioErrore } from '../ui/errori';
import { caricaGiorno, NOMI_STATO, postoPrenotazione, testoPersone, titoloData, type DatiGiorno } from '../ui/giorno';
import { AssegnazioneTavoli } from '../ui/AssegnazioneTavoli';
import { assegnaESalva, senzaTavoloDivise } from '../ui/assegnaAutomatica';
import { IconeTag } from '../ui/IconeTag';
import { ImportaAgenda } from '../ui/ImportaAgenda';
import { ModuloPrenotazione } from '../ui/ModuloPrenotazione';
import { dataRicordata, ricordaData } from '../logic/dataVista';
import { Icona } from '../ui/Icone';

type Modulo = { tipo: 'nuova' } | { tipo: 'modifica'; prenotazione: Prenotazione } | null;
type Vista = 'elenco' | 'tavoli';

export function Prenotazioni() {
  // Senza data nell'indirizzo (es. dal menu) riprende il giorno guardato poco fa nella Serata o qui.
  const [data, setData] = useState(() => dataDaIndirizzo(location.hash) ?? dataRicordata() ?? dataLocale());
  useEffect(() => ricordaData(data), [data]);
  const [dati, setDati] = useState<DatiGiorno | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [modulo, setModulo] = useState<Modulo>(null);
  const [impostazioniAperte, setImpostazioniAperte] = useState(false);
  const [vista, setVista] = useState<Vista>('elenco');
  /** Prenotazione da aprire sulla piantina dei tavoli (es. dopo il modulo, per ingrandire il tavolo a mano). */
  const [sceltaPiantina, setSceltaPiantina] = useState<string | null>(null);
  const [messaggio, setMessaggio] = useState<string | null>(null);
  const [assegnando, setAssegnando] = useState(false);
  const [importa, setImporta] = useState(false);
  /** Esito di un'importazione finita in un altro giorno: si mostra dopo il cambio di data. */
  const esitoDopoCambio = useRef<{ testo: string; incompleto: boolean } | null>(null);
  /** Ultima data richiesta: le letture arrivate in ritardo per un altro giorno vengono ignorate. */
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
    const esito = esitoDopoCambio.current;
    esitoDopoCambio.current = null;
    setMessaggio(esito && !esito.incompleto ? esito.testo : null);
    if (esito?.incompleto) setErrore(esito.testo);
    setConfermaUnTurno(false);
  }, [data]);

  function dopoImportazione(giorno: string, testo: string, incompleto: boolean) {
    setImporta(false);
    setVista('elenco');
    if (giorno !== data) {
      esitoDopoCambio.current = { testo, incompleto };
      setData(giorno);
      return;
    }
    setErrore(incompleto ? testo : null);
    setMessaggio(incompleto ? null : testo);
    void carica(data);
  }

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

  /** Spegnere il doppio turno con prenotazioni al 2° turno: prima si chiede (revisione 2026-12-10). */
  const [confermaUnTurno, setConfermaUnTurno] = useState(false);

  async function salvaSerata(s: Serata) {
    setErrore(null);
    try {
      await (await getDati()).salvaSerata(s);
    } catch (e) {
      setErrore(messaggioErrore(e));
    }
    await carica(data);
  }

  if (!dati) return errore ? <p class="avviso-errore">{errore}</p> : null;
  // Durante il cambio di data resta visibile la pagina; la lista compare quando i dati sono pronti.
  const pronti = dati.data === data;

  const { serata } = dati;
  const attive = dati.prenotazioni.filter((p) => p.stato !== 'cancellata');
  const persone = attive.filter((p) => p.stato !== 'non_presentato').reduce((s, p) => s + p.persone, 0);
  const turni: (1 | 2)[] = serata.doppioTurno ? [1, 2] : [1];
  const daAssegnareTot = dati.prenotazioni.filter(daAssegnare).length;
  const divise = senzaTavoloDivise(dati);
  const haSalaSotto = dati.sale.some((s) => s.id === ID_SALA_SOTTERRANEA);
  const alSecondo = attive.filter((p) => p.turno === 2 && p.stato !== 'non_presentato');

  return (
    <section>
      <header class="intestazione">
        <div>
          <h1>Prenotazioni</h1>
          <span class="sottotitolo">
            {pronti ? `${attive.length} ${attive.length === 1 ? 'prenotazione' : 'prenotazioni'} · ${persone} ${persone === 1 ? 'persona' : 'persone'}` : '…'}
          </span>
        </div>
        <div class="azioni">
          <button type="button" class="solo-largo" disabled={!pronti} onClick={() => setImporta(true)}>
            Importa dall'agenda
          </button>
          <button type="button" class="primario" disabled={!pronti} onClick={() => setModulo({ tipo: 'nuova' })}>
            Nuova prenotazione
          </button>
        </div>
      </header>

      <div class="barra-data">
        <button type="button" aria-label="Giorno precedente" onClick={() => setData(spostaGiorno(data, -1))}>
          <Icona nome="indietro" />
        </button>
        <label class="barra-data__campo">
          <span class="barra-data__titolo">{titoloData(data)}</span>
          <input
            type="date"
            value={data}
            aria-label="Data"
            onChange={(e) => {
              const v = e.currentTarget.value;
              if (isData(v)) setData(v);
            }}
          />
        </label>
        <button type="button" aria-label="Giorno successivo" onClick={() => setData(spostaGiorno(data, 1))}>
          <Icona nome="avanti" />
        </button>
        {data !== dataLocale() && (
          <button type="button" class="barra-data__oggi" onClick={() => setData(dataLocale())}>
            Oggi
          </button>
        )}
      </div>

      {pronti && (
      <div class="scheda impostazioni-serata">
        {/* Sul telefono le impostazioni della serata stanno chiuse in una riga, così la lista parte più in alto. */}
        <button
          type="button"
          class="solo-telefono impostazioni-serata__apri"
          aria-expanded={impostazioniAperte}
          onClick={() => setImpostazioniAperte((a) => !a)}
        >
          <span>
            {serata.doppioTurno ? `Doppio turno · ${serata.inizioTurno1} / ${serata.inizioTurno2}` : 'Un turno solo'}
            {haSalaSotto && serata.salaSottoAperta ? ' · tavoloni aperta' : ''}
          </span>
        </button>
        <div class={`impostazioni-serata__corpo${impostazioniAperte ? ' impostazioni-serata__corpo--aperto' : ''}`}>
        <label class="campo-spunta">
          <input
            type="checkbox"
            checked={serata.doppioTurno}
            onChange={(e) => {
              const acceso = e.currentTarget.checked;
              if (!acceso && alSecondo.length > 0) {
                e.currentTarget.checked = true;
                setConfermaUnTurno(true);
                return;
              }
              setConfermaUnTurno(false);
              void salvaSerata({ ...serata, doppioTurno: acceso });
            }}
          />
          <span>Doppio turno</span>
        </label>
        {confermaUnTurno && serata.doppioTurno && (
          <div class="conferma" role="alert">
            <p>
              {alSecondo.length === 1 ? "C'è 1 prenotazione" : `Ci sono ${alSecondo.length} prenotazioni`} al 2° turno (
              {alSecondo
                .slice(0, 4)
                .map((p) => p.nome)
                .join(', ')}
              {alSecondo.length > 4 ? '…' : ''}). Con un turno solo nella Serata non si vedono più e i loro tavoli si
              sovrappongono a quelli del 1° turno. Spegni lo stesso il doppio turno?
            </p>
            <div class="azioni">
              <button
                type="button"
                class="pericolo"
                onClick={() => {
                  setConfermaUnTurno(false);
                  void salvaSerata({ ...serata, doppioTurno: false });
                }}
              >
                Sì, spegni
              </button>
              <button type="button" onClick={() => setConfermaUnTurno(false)}>
                No, lascialo
              </button>
            </div>
          </div>
        )}
        {serata.doppioTurno && (
          <div class="riga-campi">
            <label class="campo">
              <span>1° turno</span>
              <input
                type="time"
                value={serata.inizioTurno1}
                onChange={(e) => {
                  const v = e.currentTarget.value;
                  if (isOra(v)) void salvaSerata({ ...serata, inizioTurno1: v });
                }}
              />
            </label>
            <label class="campo">
              <span>2° turno</span>
              <input
                type="time"
                value={serata.inizioTurno2}
                onChange={(e) => {
                  const v = e.currentTarget.value;
                  if (isOra(v)) void salvaSerata({ ...serata, inizioTurno2: v });
                }}
              />
            </label>
          </div>
        )}
        {haSalaSotto && (
          <label class="campo-spunta">
            <input
              type="checkbox"
              checked={serata.salaSottoAperta}
              onChange={(e) => void salvaSerata({ ...serata, salaSottoAperta: e.currentTarget.checked })}
            />
            <span>
              Sala tavoloni aperta
              <small class="sottotitolo">
                {' '}
                · i gruppi da {dati.impostazioni.sogliaGruppoGrande} persone in su vanno prima lì
              </small>
            </span>
          </label>
        )}
        <button type="button" class="solo-telefono" onClick={() => setImporta(true)}>
          Importa dall'agenda
        </button>
        </div>
      </div>
      )}

      {errore && (
        <p class="avviso-errore" role="alert">
          {errore}
        </p>
      )}

      {pronti && (
        <div class="schede-sale scelta-vista" role="tablist" aria-label="Vista">
          <button type="button" role="tab" class="schede-sale__voce" aria-selected={vista === 'elenco'} onClick={() => setVista('elenco')}>
            Elenco
          </button>
          <button type="button" role="tab" class="schede-sale__voce" aria-selected={vista === 'tavoli'} onClick={() => setVista('tavoli')}>
            Tavoli{daAssegnareTot > 0 ? ` · ${daAssegnareTot} senza tavolo` : ''}
          </button>
        </div>
      )}

      {pronti && vista === 'tavoli' && (
        <AssegnazioneTavoli
          key={`${data}:${sceltaPiantina ?? ''}`}
          dati={dati}
          sceltaIniziale={sceltaPiantina ?? undefined}
          onCambiato={() => carica(data)}
          onModifica={(p) => setModulo({ tipo: 'modifica', prenotazione: p })}
        />
      )}

      {pronti && vista === 'elenco' && messaggio && !errore && (
        <p class="avviso-ok" role="status">
          {messaggio}
        </p>
      )}
      {pronti && vista === 'elenco' && daAssegnareTot > 0 && (
        <p class="avviso avviso--azione">
          <span>
            {divise.sopra.length > 0 &&
              (divise.sopra.length === 1 ? '1 prenotazione non ha ancora un tavolo.' : `${divise.sopra.length} prenotazioni non hanno ancora un tavolo.`)}
            {divise.sopra.length > 0 && divise.giu.length > 0 && ' '}
            {divise.giu.length > 0 &&
              (divise.giu.length === 1 ? '1 gruppo grande da sistemare giù.' : `${divise.giu.length} gruppi grandi da sistemare giù.`)}
          </span>
          {divise.sopra.length > 0 && (
            <button type="button" class="primario" disabled={assegnando} onClick={() => void assegnaTavoli()}>
              Assegna sala principale e saletta ({divise.sopra.length})
            </button>
          )}
        </p>
      )}

      {pronti && vista === 'elenco' && dati.prenotazioni.length === 0 && <p class="segnaposto">Nessuna prenotazione per questa data.</p>}

      {pronti && vista === 'elenco' && turni.map((turno) => {
        const lista = dati.prenotazioni.filter((p) => (serata.doppioTurno ? p.turno === turno : true));
        if (lista.length === 0) return null;
        return (
          <section key={turno} class="gruppo-prenotazioni" aria-label={serata.doppioTurno ? `${turno}° turno` : 'Prenotazioni'}>
            {serata.doppioTurno && (
              <h2 class="gruppo-prenotazioni__titolo">
                {turno}° turno · {turno === 1 ? serata.inizioTurno1 : serata.inizioTurno2}
              </h2>
            )}
            <ul class="lista-prenotazioni">
              {lista.map((p) => {
                const posto = postoPrenotazione(p, dati);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      class={`voce-prenotazione voce-prenotazione--${p.stato}`}
                      onClick={() => setModulo({ tipo: 'modifica', prenotazione: p })}
                    >
                      <span class="voce-prenotazione__ora">{p.ora}</span>
                      <span class="voce-prenotazione__corpo">
                        <span class="voce-prenotazione__nome">
                          {p.nome}
                          <IconeTag tag={p.tag} />
                        </span>
                        <span class="sottotitolo">
                          {testoPersone(p)}
                          {p.tuttaSera && ' · tutta la sera'}
                          {p.note ? ` · ${p.note}` : ''}
                        </span>
                      </span>
                      <span class={`voce-prenotazione__tavolo${posto ? '' : ' voce-prenotazione__tavolo--manca'}`}>
                        {posto ?? 'Da assegnare'}
                      </span>
                      {p.stato !== 'in_attesa' && <span class={`distintivo distintivo--${p.stato}`}>{NOMI_STATO[p.stato]}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {importa && pronti && (
        <ImportaAgenda data={data} onChiudi={() => setImporta(false)} onImportato={dopoImportazione} />
      )}

      {modulo && pronti && (
        <ModuloPrenotazione
          key={modulo.tipo === 'modifica' ? modulo.prenotazione.id : 'nuova'}
          dati={dati}
          iniziale={modulo.tipo === 'modifica' ? modulo.prenotazione : undefined}
          onChiudi={() => setModulo(null)}
          onSalvato={(daSistemare) => {
            setModulo(null);
            void carica(data);
            if (daSistemare) {
              setSceltaPiantina(daSistemare);
              setVista('tavoli');
            }
          }}
        />
      )}
    </section>
  );
}
