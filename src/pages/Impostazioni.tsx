import { useEffect, useState } from 'preact/hooks';
import { getDati, type Impostazioni as Imp } from '../data';
import {
  contenutoBackup,
  creaFileBackup,
  DIMENSIONE_MASSIMA,
  giorniDa,
  leggiBackup,
  nomeFileBackup,
  serveBackup,
  type DatiBackup,
} from '../logic/backup';
import { isOra } from '../logic/date';
import { LIMITI } from '../logic/validazione';
import { messaggioErrore } from '../ui/errori';
import { PulsanteConferma } from '../ui/PulsanteConferma';
import { aggiornaAdesso, seguiAggiornamento, VERSIONE_APP } from '../ui/aggiornamento';
import { applicaTema } from '../ui/tema';
import { PassaDati } from '../ui/PassaDati';

const TEMI: { valore: Imp['tema']; etichetta: string }[] = [
  { valore: 'sistema', etichetta: 'Come il dispositivo' },
  { valore: 'scuro', etichetta: 'Serata (scuro)' },
  { valore: 'chiaro', etichetta: 'Giorno (chiaro)' },
];

function testoUltimoBackup(iso: string | undefined): string {
  const g = giorniDa(iso);
  if (g === null) return 'Nessun backup fatto finora.';
  const quando = new Date(iso!).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `Ultimo backup: ${quando}${g >= 1 ? ` (${g} ${g === 1 ? 'giorno' : 'giorni'} fa)` : ''}.`;
}

type Importazione = { stato: 'pronto'; dati: DatiBackup; riepilogo: string; esportatoIl: string } | { stato: 'errore'; errori: string[] };

export function Impostazioni() {
  const [imp, setImp] = useState<Imp | null>(null);
  const [doppio, setDoppio] = useState(false);
  const [turno1, setTurno1] = useState('20:00');
  const [turno2, setTurno2] = useState('21:30');
  const [soglia, setSoglia] = useState('8');
  const [seggioloni, setSeggioloni] = useState('3');
  const [messaggio, setMessaggio] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null);
  const [importazione, setImportazione] = useState<Importazione | null>(null);
  const [occupato, setOccupato] = useState(false);
  const [aggiornamentoPronto, setAggiornamentoPronto] = useState(false);
  const [passaDati, setPassaDati] = useState(false);
  /** Esito dell'ultimo salvataggio delle serate, mostrato accanto ai campi. */
  const [esitoSerate, setEsitoSerate] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null);
  useEffect(() => seguiAggiornamento(setAggiornamentoPronto), []);

  async function carica() {
    const i = await (await getDati()).getImpostazioni();
    setImp(i);
    setDoppio(i.turniPredefiniti.doppioTurno);
    setTurno1(i.turniPredefiniti.inizioTurno1);
    setTurno2(i.turniPredefiniti.inizioTurno2);
    setSoglia(String(i.sogliaGruppoGrande));
    setSeggioloni(String(i.seggioloni));
  }

  useEffect(() => {
    carica().catch(() => setMessaggio({ tipo: 'errore', testo: 'Impossibile leggere le impostazioni.' }));
  }, []);

  if (!imp) return messaggio ? <p class="avviso-errore">{messaggio.testo}</p> : null;

  async function salva(nuove: Imp, conferma: string) {
    setMessaggio(null);
    try {
      await (await getDati()).salvaImpostazioni(nuove);
      setImp(nuove);
      setMessaggio({ tipo: 'ok', testo: conferma });
    } catch (e) {
      setMessaggio({ tipo: 'errore', testo: messaggioErrore(e) });
    }
  }

  /**
   * Serate: si salvano da sole a ogni cambio, come gli orari della serata in Prenotazioni e il tema
   * (revisione 2026-12-10: un solo modo di salvare).
   */
  async function salvaSerate(c: { doppio?: boolean; turno1?: string; turno2?: string; soglia?: string; seggioloni?: string }) {
    const v = { doppio, turno1, turno2, soglia, seggioloni, ...c };
    if (!isOra(v.turno1) || !isOra(v.turno2)) {
      setEsitoSerate({ tipo: 'errore', testo: 'Orari dei turni non validi.' });
      return;
    }
    const nSoglia = Number(v.soglia);
    const nSeggioloni = Number(v.seggioloni);
    if (!Number.isInteger(nSoglia) || nSoglia < 2 || nSoglia > LIMITI.persone) {
      setEsitoSerate({ tipo: 'errore', testo: `"Gruppo grande da" deve essere tra 2 e ${LIMITI.persone}.` });
      return;
    }
    if (!Number.isInteger(nSeggioloni) || nSeggioloni < 0 || nSeggioloni > LIMITI.seggioloni) {
      setEsitoSerate({ tipo: 'errore', testo: `I seggioloni devono essere tra 0 e ${LIMITI.seggioloni}.` });
      return;
    }
    const nuove: Imp = {
      ...imp!,
      turniPredefiniti: { doppioTurno: v.doppio, inizioTurno1: v.turno1, inizioTurno2: v.turno2 },
      sogliaGruppoGrande: nSoglia,
      seggioloni: nSeggioloni,
    };
    try {
      await (await getDati()).salvaImpostazioni(nuove);
      setImp(nuove);
      setEsitoSerate({ tipo: 'ok', testo: 'Salvato.' });
    } catch (e) {
      setEsitoSerate({ tipo: 'errore', testo: messaggioErrore(e) });
    }
  }

  async function cambiaTema(tema: Imp['tema']) {
    applicaTema(tema);
    await salva({ ...imp!, tema }, 'Tema salvato.');
  }

  async function scaricaBackup() {
    setMessaggio(null);
    setOccupato(true);
    try {
      const d = await getDati();
      const adesso = new Date();
      const file = creaFileBackup(await d.esporta(), adesso);
      const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = nomeFileBackup(adesso);
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const agg = { ...(await d.getImpostazioni()), ultimoBackup: adesso.toISOString() };
      await d.salvaImpostazioni(agg);
      setImp(agg);
      setMessaggio({ tipo: 'ok', testo: `Backup scaricato (${file.dati.prenotazioni.length} prenotazioni). Conservalo fuori dal tablet, ad esempio su un'altra memoria o nel cloud.` });
    } catch (e) {
      setMessaggio({ tipo: 'errore', testo: messaggioErrore(e, 'Non è stato possibile creare il backup.') });
    } finally {
      setOccupato(false);
    }
  }

  async function leggiFile(file: File | undefined) {
    setImportazione(null);
    setMessaggio(null);
    if (!file) return;
    if (file.size > DIMENSIONE_MASSIMA) {
      setImportazione({ stato: 'errore', errori: ['Il file è troppo grande per essere un backup.'] });
      return;
    }
    const esito = leggiBackup(await file.text());
    setImportazione(
      esito.ok
        ? { stato: 'pronto', dati: esito.dati, riepilogo: contenutoBackup(esito.dati), esportatoIl: esito.esportatoIl }
        : { stato: 'errore', errori: esito.errori },
    );
  }

  async function ripristina(dati: DatiBackup) {
    setOccupato(true);
    try {
      await (await getDati()).importa(dati);
      // Ricarica l'app: tema, sale e prenotazioni ripartono dai dati importati.
      location.hash = '#/serata';
      location.reload();
    } catch (e) {
      setOccupato(false);
      setImportazione({ stato: 'errore', errori: [messaggioErrore(e, 'Ripristino non riuscito. I dati attuali non sono stati modificati.')] });
    }
  }

  const promemoria = serveBackup(imp.ultimoBackup);

  return (
    <section class="pagina-impostazioni">
      <header class="intestazione">
        <h1>Impostazioni</h1>
      </header>

      {messaggio && (
        <p class={messaggio.tipo === 'ok' ? 'avviso-ok' : 'avviso-errore'} role={messaggio.tipo === 'ok' ? 'status' : 'alert'}>
          {messaggio.testo}
        </p>
      )}

      <section class="scheda modulo" aria-labelledby="titolo-backup">
        <h2 id="titolo-backup">Backup</h2>
        <p class={promemoria ? 'testo-attenzione' : 'sottotitolo'}>
          {testoUltimoBackup(imp.ultimoBackup)}
          {promemoria && ' Conviene farne uno almeno una volta a settimana: i dati sono salvati solo su questo dispositivo.'}
        </p>
        <div class="azioni">
          <button type="button" class="primario" disabled={occupato} onClick={() => void scaricaBackup()}>
            Scarica backup
          </button>
          <label class="pulsante-file">
            <input
              type="file"
              accept="application/json,.json"
              disabled={occupato}
              onChange={(e) => {
                const input = e.currentTarget;
                void leggiFile(input.files?.[0]).finally(() => (input.value = ''));
              }}
            />
            <span>Ripristina da un backup…</span>
          </label>
        </div>
        {importazione?.stato === 'errore' && (
          <div class="avviso-errore" role="alert">
            <p>Il file non può essere ripristinato:</p>
            <ul>
              {importazione.errori.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {importazione?.stato === 'pronto' && (
          <div class="avviso">
            <p>
              Backup
              {importazione.esportatoIl && ` del ${new Date(importazione.esportatoIl).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
              : {importazione.riepilogo}
            </p>
            <p>Ripristinandolo, i dati attuali verranno sostituiti. Se non sei sicuro, scarica prima un backup di quelli attuali.</p>
            <div class="azioni">
              <PulsanteConferma
                etichetta="Sostituisci i dati con il backup"
                domanda="Tutti i dati attuali di questo dispositivo verranno sostituiti da quelli del backup. Continuare?"
                conferma="Sì, sostituisci"
                disabled={occupato}
                onConferma={() => void ripristina(importazione.dati)}
              />
              <button type="button" onClick={() => setImportazione(null)}>
                Annulla
              </button>
            </div>
          </div>
        )}
      </section>

      <section class="scheda modulo" aria-labelledby="titolo-passa-dati-sezione">
        <h2 id="titolo-passa-dati-sezione">Passa i dati a un altro dispositivo</h2>
        <p class="sottotitolo">
          Per avere le stesse prenotazioni sul tablet e sul telefono: i due si inquadrano a vicenda con dei codici QR,
          senza wifi né internet. Passa solo quello che manca, in tutti e due i sensi.
        </p>
        <div class="azioni">
          <button type="button" onClick={() => setPassaDati(true)}>
            Passa i dati
          </button>
        </div>
      </section>
      {passaDati && <PassaDati onChiudi={() => setPassaDati(false)} />}

      <form class="scheda modulo" aria-labelledby="titolo-turni" onSubmit={(e) => e.preventDefault()}>
        <h2 id="titolo-turni">Serate</h2>
        <p class="sottotitolo">
          Valori predefiniti: ogni serata si può cambiare dalla pagina Prenotazioni. Si salvano da soli a ogni cambio.
        </p>
        <label class="campo-spunta">
          <input
            type="checkbox"
            checked={doppio}
            onChange={(e) => {
              setDoppio(e.currentTarget.checked);
              void salvaSerate({ doppio: e.currentTarget.checked });
            }}
          />
          <span>Doppio turno di solito</span>
        </label>
        <div class="griglia-campi">
          <label class="campo">
            <span>Inizio 1° turno</span>
            <input type="time" required value={turno1} onInput={(e) => setTurno1(e.currentTarget.value)} onChange={(e) => void salvaSerate({ turno1: e.currentTarget.value })} />
          </label>
          <label class="campo">
            <span>Inizio 2° turno</span>
            <input type="time" required value={turno2} onInput={(e) => setTurno2(e.currentTarget.value)} onChange={(e) => void salvaSerate({ turno2: e.currentTarget.value })} />
          </label>
          <label class="campo">
            <span>Gruppo grande da</span>
            <input
              type="number"
              inputMode="numeric"
              min={2}
              max={LIMITI.persone}
              required
              value={soglia}
              onInput={(e) => setSoglia(e.currentTarget.value)}
              onChange={(e) => void salvaSerate({ soglia: e.currentTarget.value })}
            />
          </label>
          <label class="campo">
            <span>Seggioloni nel locale</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={LIMITI.seggioloni}
              required
              value={seggioloni}
              onInput={(e) => setSeggioloni(e.currentTarget.value)}
              onChange={(e) => void salvaSerate({ seggioloni: e.currentTarget.value })}
            />
          </label>
        </div>
        <p class="sottotitolo">
          Da quante persone un gruppo è grande: va prima nella sala tavoloni, quando è aperta.
        </p>
        {esitoSerate && (
          <p class={esitoSerate.tipo === 'ok' ? 'avviso-ok' : 'avviso-errore'} role={esitoSerate.tipo === 'ok' ? 'status' : 'alert'}>
            {esitoSerate.testo}
          </p>
        )}
      </form>

      {/* Titolo h2 come le altre schede; il gruppo di scelte resta un radiogroup con lo stesso nome. */}
      <section class="scheda modulo" aria-labelledby="titolo-tema">
        <h2 id="titolo-tema">Tema</h2>
        <div role="radiogroup" aria-labelledby="titolo-tema">
          {TEMI.map((t) => (
            <label key={t.valore} class="campo-spunta">
              <input type="radio" name="tema" checked={imp.tema === t.valore} onChange={() => void cambiaTema(t.valore)} />
              <span>{t.etichetta}</span>
            </label>
          ))}
        </div>
      </section>

      <section class="scheda modulo" aria-labelledby="titolo-versione">
        <h2 id="titolo-versione">Versione dell’app</h2>
        <p>
          In uso: <strong class="cifre" title={VERSIONE_APP}>{VERSIONE_APP.split(' · ')[0]}</strong>
        </p>
        {aggiornamentoPronto ? (
          <>
            <p class="sottotitolo">È pronta una versione nuova. Aggiorna quando non sei in servizio.</p>
            <div class="azioni">
              <button type="button" class="primario" onClick={() => void aggiornaAdesso()}>
                Aggiorna adesso
              </button>
            </div>
          </>
        ) : (
          <p class="sottotitolo">
            Le versioni nuove si scaricano da sole e si usano solo quando tocchi «Aggiorna». Prima di ogni cambio
            nel formato dei dati l’app ne fa una copia, per poter tornare alla versione precedente.
          </p>
        )}
      </section>
    </section>
  );
}
