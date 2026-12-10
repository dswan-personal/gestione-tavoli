// Passa i dati a un altro dispositivo con i QR animati, in tutti e due i sensi, senza wifi (2026-12-10).
//
// Un dispositivo "inizia" (mostra il suo riassunto), l'altro "inquadra". Poi si alternano:
//   riassunto  → l'altro manda i dati che mancano qui, col suo riassunto
//   dati       → si uniscono e si rimanda all'altro quello che manca a lui ("fine")
//   dati fine  → si uniscono: finito.

import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati } from '../data';
import { codifica, decodifica, fotogrammi, nuovoIdInvio, Raccoglitore, type Messaggio } from '../logic/qrAnimato';
import { datiDeiMesi, mesiDaMandare, riassunto, testoUnione, type Riassunto } from '../logic/sincronia';
import { messaggioErrore } from './errori';
import { LettoreQr, QrAnimato } from './QrAnimato';

type Passo =
  | { tipo: 'scegli' }
  | { tipo: 'mostra'; fotogrammi: string[]; titolo: string; testo: string; poi: 'leggi' | 'fine' }
  | { tipo: 'leggi'; titolo: string }
  | { tipo: 'lavoro'; testo: string }
  | { tipo: 'fine'; testo: string };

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

  const inizia = () =>
    void esegui(async () => {
      setPasso({ tipo: 'lavoro', testo: 'Preparo il codice…' });
      const mio = riassunto(await (await getDati()).datiDaPassare());
      setPasso({
        tipo: 'mostra',
        fotogrammi: await preparaQr({ tipo: 'riassunto', riassunto: mio }),
        titolo: "1. Fai inquadrare questo codice all'altro dispositivo",
        testo: "Sull'altro dispositivo: Impostazioni → Passa i dati → «Inquadra l'altro». Quando l'altro mostra il suo codice, tocca «Avanti».",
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
        testo: `Qui ci sono ${quante === 1 ? '1 prenotazione' : `${quante} prenotazioni`} da passare. Quando l'altro ha finito e mostra il suo codice, tocca «Avanti».`,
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
      testo: `${arrivati} Da qui all'altro: ${quante === 1 ? '1 prenotazione' : `${quante} prenotazioni`}. Quando l'altro dice «Fatto», tocca «Fine».`,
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
        <div>
          <h1 id="titolo-passa-dati">Passa i dati</h1>
          <span class="sottotitolo">Tra due dispositivi con i codici QR, senza wifi né internet</span>
        </div>
        <button type="button" class="primario" onClick={onChiudi}>
          {passo.tipo === 'fine' ? 'Fine' : 'Chiudi'}
        </button>
      </header>

      <div class="passa-dati__corpo">
        {errore && (
          <p class="avviso-errore" role="alert">
            {errore}
          </p>
        )}

        {passo.tipo === 'scegli' && (
          <div class="scheda passa-dati__scelta">
            <p>
              Prendi i due dispositivi. Su uno tocca <strong>«Inizia da qui»</strong>, sull'altro <strong>«Inquadra l'altro»</strong>, poi
              seguite i passi. Passano le prenotazioni e le serate che mancano, in tutti e due i sensi; la piantina e le
              impostazioni restano quelle di ciascuno.
            </p>
            <div class="azioni">
              <button type="button" class="primario" onClick={inizia}>
                Inizia da qui
              </button>
              <button type="button" onClick={() => leggi("Inquadra il codice dell'altro dispositivo")}>
                Inquadra l'altro
              </button>
            </div>
          </div>
        )}

        {passo.tipo === 'lavoro' && (
          <p class="sottotitolo" role="status">
            {passo.testo}
          </p>
        )}

        {passo.tipo === 'mostra' && (
          <>
            <h2 class="passa-dati__titolo">{passo.titolo}</h2>
            <QrAnimato fotogrammi={passo.fotogrammi} />
            <p class="sottotitolo">{passo.testo}</p>
            <div class="azioni">
              {passo.poi === 'leggi' ? (
                <button type="button" class="primario" onClick={() => leggi("Ora inquadra il codice dell'altro dispositivo")}>
                  Avanti: inquadra l'altro
                </button>
              ) : (
                <button type="button" class="primario" onClick={onChiudi}>
                  Fine
                </button>
              )}
            </div>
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
