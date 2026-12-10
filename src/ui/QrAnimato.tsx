// QR animato e lettore con la fotocamera, per passare i dati tra due dispositivi senza wifi (2026-12-10).

import { useEffect, useRef, useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';

/** Fotogrammi al secondo: abbastanza lenti perché anche un telefono vecchio li legga quasi tutti. */
const FOTOGRAMMI_AL_SECONDO = 5;

/** Mostra i fotogrammi uno dopo l'altro, in giro, finché il componente resta sullo schermo. */
export function QrAnimato({ fotogrammi }: { fotogrammi: string[] }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    setIndice(0);
    if (fotogrammi.length < 2) return;
    const t = setInterval(() => setIndice((i) => (i + 1) % fotogrammi.length), 1000 / FOTOGRAMMI_AL_SECONDO);
    return () => clearInterval(t);
  }, [fotogrammi]);

  useEffect(() => {
    const c = tela.current;
    const testo = fotogrammi[indice];
    if (!c || testo === undefined) return;
    const qr = qrcode(0, 'L');
    qr.addData(testo, 'Alphanumeric');
    qr.make();
    const n = qr.getModuleCount();
    const margine = 4;
    const lato = n + margine * 2;
    c.width = lato;
    c.height = lato;
    const g = c.getContext('2d');
    if (!g) return;
    // Sempre nero su bianco, anche col tema scuro: è così che le fotocamere li leggono.
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, lato, lato);
    g.fillStyle = '#000000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(k + margine, r + margine, 1, 1);
  }, [fotogrammi, indice]);

  return (
    <figure class="qr-animato">
      <canvas ref={tela} class="qr-animato__codice" role="img" aria-label="Codice QR da inquadrare con l'altro dispositivo" />
      {fotogrammi.length > 1 && (
        <figcaption class="sottotitolo">
          Codice {indice + 1} di {fotogrammi.length}: tienilo inquadrato finché l'altro non ha finito
        </figcaption>
      )}
    </figure>
  );
}

interface Rilevatore {
  detect(sorgente: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

/** Il lettore di QR del browser (Chrome su Android), se c'è; su iPhone si usa jsQR. */
async function rilevatoreDelBrowser(): Promise<Rilevatore | null> {
  const Classe = (globalThis as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Rilevatore; getSupportedFormats(): Promise<string[]> } })
    .BarcodeDetector;
  if (!Classe) return null;
  try {
    return (await Classe.getSupportedFormats()).includes('qr_code') ? new Classe({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

/** Lato massimo (px) dell'immagine che jsQR analizza: più grande è più lento, più piccolo sbaglia i QR fitti. */
const LATO_ANALISI = 800;

/**
 * Fotocamera posteriore: ogni QR letto va a `onTesto`. Si ferma (e spegne la fotocamera) quando il componente
 * sparisce.
 */
export function LettoreQr({ onTesto }: { onTesto: (testo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const ultimo = useRef(onTesto);
  ultimo.current = onTesto;

  useEffect(() => {
    let attivo = true;
    let flusso: MediaStream | null = null;
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrore('Questo browser non può usare la fotocamera. Apri l\'app con Safari o Chrome.');
        return;
      }
      try {
        flusso = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
      } catch {
        setErrore('Non riesco ad accendere la fotocamera: controlla di averle dato il permesso nelle impostazioni del telefono.');
        return;
      }
      const v = video.current;
      if (!attivo || !v) {
        flusso.getTracks().forEach((t) => t.stop());
        return;
      }
      v.srcObject = flusso;
      await v.play().catch(() => undefined);

      const browser = await rilevatoreDelBrowser();
      const jsQR = browser ? null : (await import('jsqr')).default;
      const tela = document.createElement('canvas');
      const g = tela.getContext('2d', { willReadFrequently: true });

      while (attivo) {
        if (v.readyState >= 2 && v.videoWidth > 0) {
          try {
            if (browser) {
              for (const r of await browser.detect(v)) ultimo.current(r.rawValue);
            } else if (jsQR && g) {
              const k = Math.min(1, LATO_ANALISI / Math.max(v.videoWidth, v.videoHeight));
              tela.width = Math.round(v.videoWidth * k);
              tela.height = Math.round(v.videoHeight * k);
              g.drawImage(v, 0, 0, tela.width, tela.height);
              const img = g.getImageData(0, 0, tela.width, tela.height);
              const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
              if (r?.data) ultimo.current(r.data);
            }
          } catch {
            // Un fotogramma che non si legge: si passa al prossimo.
          }
        }
        await new Promise((ok) => requestAnimationFrame(() => ok(undefined)));
      }
    })();
    return () => {
      attivo = false;
      flusso?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div class="lettore-qr">
      {errore ? (
        <p class="avviso-errore" role="alert">
          {errore}
        </p>
      ) : (
        <video ref={video} class="lettore-qr__video" playsInline muted aria-label="Fotocamera: inquadra il codice dell'altro dispositivo" />
      )}
    </div>
  );
}
