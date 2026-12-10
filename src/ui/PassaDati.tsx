// Passa i dati a un altro dispositivo con i QR animati, in tutti e due i sensi, senza wifi (2026-12-10).
//
// In un verso solo (2026-12-10, dal titolare: "il telefono prende i dati dal tablet"): chi manda mostra subito
// i dati (da oggi in poi, o tutti) come ultimo passaggio; l'altro tocca «Ricevo i dati» e inquadra. Niente altro.
//
// In tutti e due i sensi: un dispositivo "inizia" (mostra il suo riassunto), l'altro "inquadra". Poi si alternano:
//   riassunto  → l'altro manda i dati che mancano qui, col suo riassunto
//   dati       → si uniscono e si rimanda all'altro quello che manca a lui ("fine")
//   dati fine  → si uniscono: finito.

import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati } from '../data';
import { codifica, decodifica, fotogrammi, nuovoIdInvio, Raccoglitore, type Messaggio } from '../logic/qrAnimato';
import { dataLocale, spostaGiorno } from '../logic/date';
import { datiDal, datiDeiMesi, mesiDaMandare, riassunto, testoUnione, type Riassunto } from '../logic/sincronia';
import { messaggioErrore } from './errori';
import { LettoreQr, QrAnimato } from './QrAnimato';
import { Icona } from './Icone';

type Passo =
  | { tipo: 'scegli' }
  | { tipo: 'mostra'; fotogrammi: string[]; titolo: string; testo: string; poi: 'leggi' | 'fine'; manda?: Periodo }
  | { tipo: 'leggi'; titolo: string }
  | { tipo: 'lavoro'; testo: string }
  | { tipo: 'fine'; testo: string };

/** In un verso solo: dalla serata di oggi in poi, o tutto. */
type Periodo = 'da-oggi' | 'tutto';

/** La serata di "oggi": dopo mezzanotte e fino alle 6 è ancora quella di ieri. */
function serataDiOggi(): string {
  const ora = new Date();
  return ora.getHours() < 6 ? spostaGiorno(dataLocale(ora), -1) : dataLocale(ora);
}

const quantePrenotazioni = (n: number) => (n === 1 ? '1 prenotazione' : `${n} prenotazioni`);

async function preparaQr(m: Messaggio): Promise<string[]> {
  return fotogrammi(await codifica(m), nuovoIdInvio());
}

/** I dati di qui che all'altro mancano (i mesi con il riassunto diverso). */
async function messaggioDati(suo: Riassunto, fine: boolean): Promise<{ messaggio: Messaggio; quante: number }> {
  const tutti = await (await getDati()).datiDaPassare();
  const mio = riassunto(tutti);
  const dati = datiDeiMesi(tutti, mesiDaMandare(mio, suo));
  return { messaggio: { tipo: 'dati', riassunto: mio, dati, fine }, quante: dati.prenotazioni.length };
}

export function PassaDati({ onChiudi }: { onChiudi: () => void }) {
  const [passo, setPasso] = useState<Passo>({ tipo: 'scegli' });
  const [errore, setErrore] = useState<string | null>(null);
  const [letti, setLetti] = useState({ ricevuti: 0, totale: 0 });
  const raccoglitore = useRef(new Raccoglitore());
  const occupato = useRef(false);

  // Esc chiude, come un dialogo.
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => e.key === 'Escape' && onChiudi();
    window.addEventListener('keydown', tasto);
    return () => window.removeEventListener('keydown', tasto);
  }, [onChiudi]);

  async function esegui(azione: () => Promise<void>) {
    setErrore(null);
    try {
      await azione();
    } catch (e) {
      setErrore(messaggioErrore(e));
      setPasso({ tipo: 'scegli' });
    }
  }

  function leggi(titolo: string) {
    raccoglitore.current = new Raccoglitore();
    occupato.current = false;
    setLetti({ ricevuti: 0, totale: 0 });
    setPasso({ tipo: 'leggi', titolo });
  }

  const manda = (periodo: Periodo) =>
    void esegui(async () => {
      setPasso({ tipo: 'lavoro', testo: 'Preparo il codice…' });
      const tutti = await (await getDati()).datiDaPassare();
      const dati = periodo === 'tutto' ? tutti : datiDal(tutti, serataDiOggi());
      setPasso({
        tipo: 'mostra',
        fotogrammi: await preparaQr({ tipo: 'dati', riassunto: riassunto(tutti), dati, fine: true }),
        titolo: "Fai inquadrare questo codice all'altro dispositivo",
        testo: `${quantePrenotazioni(dati.prenotazioni.length)} ${periodo === 'tutto' ? 'in tutto' : "da oggi in poi"}. Sull'altro: Impostazioni → Passa i dati → «Ricevo i dati». Quando dice «Fatto», tocca «Fine» in alto.`,
        poi: 'fine',
        manda: periodo,
      });
    });

  const inizia = () =>
    void esegui(async () => {
      setPasso({ tipo: 'lavoro', testo: 'Preparo il codice…' });
      const mio = riassunto(await (await getDati()).datiDaPassare());
      setPasso({
        tipo: 'mostra',
        fotogrammi: await preparaQr({ tipo: 'riassunto', riassunto: mio }),
        titolo: "1. Fai inquadrare questo codice all'altro dispositivo",
        testo: "Sull'altro dispositivo: Impostazioni → Passa i dati → «Ricevo i dati». Quando l'altro mostra il suo codice, tocca «Avanti».",
        poi: 'leggi',
      });
    });

  /** Un messaggio completo letto dalla fotocamera. */
  async function ricevuto(testo: string) {
    const esito = await decodifica(testo);
    if (!esito.ok) {
      setErrore(esito.errore);
      leggi("Inquadra il codice dell'altro dispositivo");
      return;
    }
    const m = esito.messaggio;
    if (m.tipo === 'riassunto') {
      setPasso({ tipo: 'lavoro', testo: 'Preparo i dati…' });
      const { messaggio, quante } = await messaggioDati(m.riassunto, false);
      setPasso({
        tipo: 'mostra',
        fotogrammi: await preparaQr(messaggio),
        titolo: "2. Fai inquadrare questo codice all'altro dispositivo",
        testo: `Qui ci sono ${quantePrenotazioni(quante)} da passare. Quando l'altro ha finito e mostra il suo codice, tocca «Avanti».`,
        poi: 'leggi',
      });
      return;
    }
    setPasso({ tipo: 'lavoro', testo: 'Unisco i dati…' });
    const unione = await (await getDati()).unisciDati(m.dati);
    const arrivati = `Ricevuto: ${testoUnione(unione)}.`;
    if (m.fine) {
      setPasso({ tipo: 'fine', testo: `${arrivati} Ora i due dispositivi hanno gli stessi dati.` });
      return;
    }
    const { messaggio, quante } = await messaggioDati(m.riassunto, true);
    setPasso({
      tipo: 'mostra',
      fotogrammi: await preparaQr(messaggio),
      titolo: "3. Ultimo passo: fai inquadrare questo codice all'altro dispositivo",
      testo: `${arrivati} Da qui all'altro: ${quantePrenotazioni(quante)}. Quando l'altro dice «Fatto», tocca «Fine» in alto.`,
      poi: 'fine',
    });
  }

  function letto(testo: string) {
    if (occupato.current) return;
    const r = raccoglitore.current;
    if (!r.aggiungi(testo)) return;
    setLetti(r.avanzamento);
    if (!r.completo) return;
    occupato.current = true;
    void esegui(() => ricevuto(r.testo()));
  }

  return (
    <div class="sale-serata passa-dati" role="dialog" aria-modal="true" aria-labelledby="titolo-passa-dati">
      <header class="sale-serata__testa">
        {/* Un'uscita sola in alto: "Indietro" torna alla scelta, "Fine"/"Chiudi" chiude (revisione 2026-12-10). */}
        {passo.tipo !== 'scegli' && passo.tipo !== 'fine' && (
          <button type="button" onClick={() => setPasso({ tipo: 'scegli' })}>
            <Icona nome="indietro" /> Indietro
          </button>
        )}
        <div class="passa-dati__intestazione">
          <h1 id="titolo-passa-dati">Passa i dati</h1>
          {passo.tipo === 'scegli' && <span class="sottotitolo">Tra due dispositivi con i codici QR, senza wifi né internet</span>}
        </div>
        <button type="button" onClick={onChiudi}>
          {passo.tipo === 'fine' || (passo.tipo === 'mostra' && passo.poi === 'fine') ? 'Fine' : 'Chiudi'}
        </button>
      </header>

      <div class="passa-dati__corpo">
        {errore && (
          <p class="avviso-errore" role="alert">
            {errore}
          </p>
        )}

        {passo.tipo === 'scegli' && (
          <>
            {/* Tre scelte uguali e grandi: nessuna è "quella giusta", dipende da cosa si vuole fare. */}
            <div class="passa-dati__scelte">
              <button type="button" class="passa-dati__scelta-tasto" onClick={() => manda('da-oggi')}>
                <strong>Mando i dati</strong>
                <span class="sottotitolo">Questo dispositivo ha le prenotazioni: mostra il codice all'altro.</span>
              </button>
              <button type="button" class="passa-dati__scelta-tasto" onClick={() => leggi("Inquadra il codice dell'altro dispositivo")}>
                <strong>Ricevo i dati</strong>
                <span class="sottotitolo">Inquadra il codice dell'altro: arrivano le prenotazioni che mancano qui.</span>
              </button>
              <button type="button" class="passa-dati__scelta-tasto" onClick={inizia}>
                <strong>Scambio in tutti e due i sensi</strong>
                <span class="sottotitolo">Tutti e due hanno prenotazioni nuove: sull'altro tocca «Ricevo i dati», poi seguite i passi.</span>
              </button>
            </div>
            <p class="sottotitolo">
              Chi riceve prende le modifiche più recenti. La piantina e le impostazioni restano quelle di ciascun dispositivo.
            </p>
          </>
        )}

        {passo.tipo === 'lavoro' && (
          <p class="sottotitolo" role="status">
            {passo.testo}
          </p>
        )}

        {passo.tipo === 'mostra' && (
          <>
            <h2 class="passa-dati__titolo">{passo.titolo}</h2>
            {passo.manda && (
              <div class="schede-sale" role="tablist" aria-label="Quali prenotazioni">
                {(['da-oggi', 'tutto'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    class="schede-sale__voce"
                    aria-selected={passo.manda === p}
                    onClick={() => passo.manda !== p && manda(p)}
                  >
                    {p === 'da-oggi' ? 'Da oggi in poi' : 'Tutte'}
                  </button>
                ))}
              </div>
            )}
            <QrAnimato fotogrammi={passo.fotogrammi} />
            <p class="sottotitolo">{passo.testo}</p>
            {passo.poi === 'leggi' && (
              <div class="azioni">
                <button type="button" class="primario" onClick={() => leggi("Ora inquadra il codice dell'altro dispositivo")}>
                  Avanti: inquadra l'altro
                </button>
              </div>
            )}
          </>
        )}

        {passo.tipo === 'leggi' && (
          <>
            <h2 class="passa-dati__titolo">{passo.titolo}</h2>
            <LettoreQr onTesto={letto} />
            <p class="sottotitolo" role="status">
              {letti.totale === 0
                ? 'Avvicina il telefono finché il codice riempie bene il riquadro.'
                : `Letti ${letti.ricevuti} codici su ${letti.totale}…`}
            </p>
            {letti.totale > 0 && (
              <progress class="passa-dati__avanzamento" max={letti.totale} value={letti.ricevuti} aria-label="Codici letti" />
            )}
          </>
        )}

        {passo.tipo === 'fine' && (
          <div class="scheda">
            <h2 class="passa-dati__titolo">Fatto</h2>
            <p role="status">{passo.testo}</p>
          </div>
        )}
      </div>
    </div>
  );
}
