// Importazione delle prenotazioni dalla foto dell'agenda: si incolla il testo generato dall'AI (Gemini o altre)
// con il prompt di PROMPT_AGENDA.md, si controlla l'anteprima e si inseriscono tutte insieme.

import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Prenotazione, type Serata } from '../data';
import { confrontaAgenda, leggiAgenda, MASSIMO_TESTO, prenotazioniDaAgenda, type RigaAgenda } from '../logic/importaAgenda';
import { turnoPerOra } from '../logic/date';
import prompt from '../../PROMPT_AGENDA.md?raw';
import { assegnaESalva } from './assegnaAutomatica';
import { messaggioErrore } from './errori';
import { Icona } from './Icone';
import { caricaGiorno, NOMI_TAG, testoPersone, titoloData } from './giorno';

interface Props {
  /** Giorno aperto nella pagina Prenotazioni. */
  data: string;
  onChiudi: () => void;
  /** Dopo l'inserimento: il giorno in cui sono finite le prenotazioni e il messaggio da mostrare. */
  onImportato: (giorno: string, messaggio: string, incompleto: boolean) => void;
}

interface Letto {
  righe: RigaAgenda[];
  dataFile?: string;
  avvisi: string[];
}

interface Confronto {
  giorno: string;
  righe: RigaAgenda[];
  serata: Serata;
  scelte: Set<number>;
}

export function ImportaAgenda({ data, onChiudi, onImportato }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [testo, setTesto] = useState('');
  const [letto, setLetto] = useState<Letto | null>(null);
  const [confronto, setConfronto] = useState<Confronto | null>(null);
  const [assegna, setAssegna] = useState(true);
  const [errori, setErrori] = useState<string[]>([]);
  const [copiato, setCopiato] = useState<string | null>(null);
  const [occupato, setOccupato] = useState(false);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function copiaPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiato('Prompt copiato: incollalo su Gemini insieme alla foto della pagina.');
    } catch {
      setCopiato('Non è stato possibile copiare: apri il file PROMPT_AGENDA.md e copialo da lì.');
    }
  }

  async function leggiFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MASSIMO_TESTO) {
      setErrori(['Il file è troppo grande per essere una pagina di agenda.']);
      return;
    }
    const contenuto = await file.text();
    setTesto(contenuto);
    await controlla(contenuto);
  }

  async function confronta(righe: RigaAgenda[], giorno: string) {
    setOccupato(true);
    try {
      const d = await getDati();
      const [delGiorno, storico, serata] = await Promise.all([
        d.getPrenotazioni(giorno),
        d.getTuttePrenotazioni().catch(() => [] as Prenotazione[]),
        d.getSerata(giorno),
      ]);
      const confrontate = confrontaAgenda(righe, delGiorno, storico);
      const scelte = new Set(confrontate.filter((r) => r.campi && !r.giaPresente).map((r) => r.numero));
      setConfronto({ giorno, righe: confrontate, serata, scelte });
    } catch (e) {
      setErrori([messaggioErrore(e)]);
    }
    setOccupato(false);
  }

  async function controlla(contenuto: string = testo) {
    setErrori([]);
    setConfronto(null);
    const esito = leggiAgenda(contenuto);
    if (!esito.ok) {
      setLetto(null);
      setErrori(esito.errori);
      return;
    }
    const nuovo: Letto = { righe: esito.righe, avvisi: esito.avvisi, ...(esito.data ? { dataFile: esito.data } : {}) };
    setLetto(nuovo);
    // Con una data diversa da quella aperta si chiede quale usare; altrimenti si confronta subito.
    if (!esito.data || esito.data === data) await confronta(esito.righe, data);
  }

  function cambiaScelta(numero: number, scelta: boolean) {
    if (!confronto) return;
    const scelte = new Set(confronto.scelte);
    if (scelta) scelte.add(numero);
    else scelte.delete(numero);
    setConfronto({ ...confronto, scelte });
  }

  async function inserisci() {
    if (!confronto) return;
    const { giorno, serata } = confronto;
    const scelte = confronto.righe.filter((r) => r.campi && confronto.scelte.has(r.numero));
    if (scelte.length === 0) return;
    setOccupato(true);
    setErrori([]);
    try {
      const d = await getDati();
      await d.creaPrenotazioni(prenotazioniDaAgenda(scelte, giorno, serata));
      const n = scelte.length;
      let messaggio = n === 1 ? 'Inserita 1 prenotazione dall\'agenda.' : `Inserite ${n} prenotazioni dall'agenda.`;
      let incompleto = false;
      if (assegna) {
        try {
          const esito = await assegnaESalva(await caricaGiorno(giorno));
          messaggio += ` ${esito.messaggio}`;
          incompleto = esito.incompleto;
        } catch (e) {
          messaggio += ` I tavoli non sono stati assegnati: ${messaggioErrore(e)}`;
          incompleto = true;
        }
      }
      onImportato(giorno, messaggio, incompleto);
    } catch (e) {
      setErrori([messaggioErrore(e, 'Inserimento non riuscito: nessuna prenotazione è stata aggiunta.')]);
      setOccupato(false);
    }
  }

  const dataDiversa = letto?.dataFile !== undefined && letto.dataFile !== data;
  const nScelte = confronto ? confronto.righe.filter((r) => r.campi && confronto.scelte.has(r.numero)).length : 0;
  const nErrori = confronto ? confronto.righe.filter((r) => !r.campi).length : 0;
  const persone = confronto
    ? confronto.righe.filter((r) => r.campi && confronto.scelte.has(r.numero)).reduce((s, r) => s + r.campi!.persone, 0)
    : 0;

  return (
    <dialog ref={dialogo} class="dialogo dialogo--largo" aria-labelledby="titolo-importa" onClose={onChiudi}>
      <div class="modulo modulo-agenda">
        <header class="dialogo__testa">
          <h2 id="titolo-importa">Importa dall'agenda</h2>
          <button type="button" class="dialogo__chiudi" aria-label="Chiudi" onClick={() => dialogo.current?.close()}>
            ×
          </button>
        </header>

        <div class="dialogo__corpo">
          {!letto || (!confronto && !dataDiversa) ? (
            <>
              <ol class="passi-agenda">
                <li>Fai una foto chiara alla pagina dell'agenda.</li>
                <li>
                  Apri{' '}
                  <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer">
                    Gemini
                  </a>
                  , incolla il prompt e allega la foto.{' '}
                  <button type="button" class="azione-testo" onClick={() => void copiaPrompt()}>
                    Copia il prompt
                  </button>
                </li>
                <li>Controlla la tabella, rispondi ai dubbi e scrivi CONFERMO.</li>
                <li>Copia il blocco di codice che ti dà e incollalo qui sotto.</li>
              </ol>
              {copiato && (
                <p class="sottotitolo" role="status">
                  {copiato}
                </p>
              )}
              <label class="campo">
                <span>Testo generato dall'AI</span>
                <textarea
                  rows={7}
                  maxLength={MASSIMO_TESTO}
                  spellcheck={false}
                  placeholder={'{ "formato": "agenda-prenotazioni", … }'}
                  value={testo}
                  onInput={(e) => setTesto(e.currentTarget.value)}
                />
              </label>
              <label class="pulsante-file">
                <input
                  type="file"
                  accept="application/json,.json,text/plain,.txt"
                  onChange={(e) => {
                    const input = e.currentTarget;
                    void leggiFile(input.files?.[0]).finally(() => (input.value = ''));
                  }}
                />
                <span>Oppure carica un file…</span>
              </label>
            </>
          ) : (
            <>
              {letto.avvisi.map((a, i) => (
                <p key={i} class="testo-attenzione">
                  {a}
                </p>
              ))}

              {dataDiversa && (
                <fieldset class="scelta-giorno">
                  <legend>Nella pagina dell'agenda c'è un altro giorno. Dove inserisco le prenotazioni?</legend>
                  {[letto.dataFile!, data].map((g) => (
                    <label key={g} class="campo-spunta">
                      <input
                        type="radio"
                        name="giorno-importa"
                        checked={confronto?.giorno === g}
                        disabled={occupato}
                        onChange={() => void confronta(letto.righe, g)}
                      />
                      <span>
                        {titoloData(g)}
                        <small class="sottotitolo"> · {g === data ? 'giorno aperto nell\'app' : 'scritto sulla pagina'}</small>
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}

              {confronto && (
                <>
                  <p class="sottotitolo">
                    {titoloData(confronto.giorno)} · {nScelte} {nScelte === 1 ? 'prenotazione scelta' : 'prenotazioni scelte'} ·{' '}
                    {persone} {persone === 1 ? 'persona' : 'persone'}
                    {nErrori > 0 && ` · ${nErrori} ${nErrori === 1 ? 'riga non importabile' : 'righe non importabili'}`}
                  </p>
                  <ul class="anteprima-agenda">
                    {confronto.righe.map((r) => {
                      const c = r.campi;
                      const turno = c && confronto.serata.doppioTurno ? turnoPerOra(c.ora, confronto.serata) : null;
                      return (
                        <li key={r.numero} class={`riga-agenda${c ? '' : ' riga-agenda--errore'}`}>
                          <label class="riga-agenda__scelta">
                            <input
                              type="checkbox"
                              disabled={!c || occupato}
                              checked={!!c && confronto.scelte.has(r.numero)}
                              aria-label={`Importa la riga ${r.numero}`}
                              onChange={(e) => cambiaScelta(r.numero, e.currentTarget.checked)}
                            />
                            <span class="riga-agenda__ora">{c?.ora ?? (r.letto.ora || '—')}</span>
                            <span class="riga-agenda__corpo">
                              <span class="riga-agenda__nome">{c?.nome ?? (r.letto.nome || `Riga ${r.numero}`)}</span>
                              <span class="sottotitolo">
                                {c ? testoPersone(c) : r.letto.persone ? `${r.letto.persone} persone?` : ''}
                                {turno ? ` · ${turno}° turno` : ''}
                                {c?.telefono ? ` · ${c.telefono}` : ''}
                                {c && c.tag.length > 0 ? ` · ${c.tag.map((t) => NOMI_TAG[t]).join(', ')}` : ''}
                                {c?.note ? ` · ${c.note}` : ''}
                              </span>
                              {r.errori.map((e, i) => (
                                <span key={`e${i}`} class="riga-agenda__errore">
                                  <Icona nome="assente" dimensione={16} />
                                  {e}
                                </span>
                              ))}
                              {r.avvisi.map((a, i) => (
                                <span key={`a${i}`} class="riga-agenda__avviso">
                                  <Icona nome="cerca" dimensione={16} />
                                  {a}
                                </span>
                              ))}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                  <label class="campo-spunta">
                    <input type="checkbox" checked={assegna} disabled={occupato} onChange={(e) => setAssegna(e.currentTarget.checked)} />
                    <span>Assegna subito i tavoli in automatico</span>
                  </label>
                </>
              )}
            </>
          )}

          {errori.length > 0 && (
            <div class="avviso-errore" role="alert">
              {errori.length === 1 ? (
                <p>{errori[0]}</p>
              ) : (
                <ul>
                  {errori.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <footer class="dialogo__piede azioni">
          {letto && (confronto || dataDiversa) ? (
            <>
              <button
                type="button"
                disabled={occupato}
                onClick={() => {
                  setLetto(null);
                  setConfronto(null);
                  setErrori([]);
                }}
              >
                Torna al testo
              </button>
              <span class="spazio" />
              <button type="button" class="primario" disabled={occupato || nScelte === 0} onClick={() => void inserisci()}>
                {!confronto ? 'Scegli il giorno' : nScelte === 1 ? 'Inserisci 1 prenotazione' : `Inserisci ${nScelte} prenotazioni`}
              </button>
            </>
          ) : (
            <>
              <span class="spazio" />
              <button type="button" onClick={() => dialogo.current?.close()}>
                Annulla
              </button>
              <button type="button" class="primario" disabled={occupato || !testo.trim()} onClick={() => void controlla()}>
                Controlla
              </button>
            </>
          )}
        </footer>
      </div>
    </dialog>
  );
}
