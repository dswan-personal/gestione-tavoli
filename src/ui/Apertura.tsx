// Animazione d'apertura "B · L'evidenziatore" dal design system: su una pagina d'agenda il segno salvia di
// "tavolo arrivato" passa e scopre il marchio, poi la spunta. Circa 3 secondi, a ogni apertura dell'app.
// Un tocco la salta; con "riduci movimento" del dispositivo non parte. Chiaro o scuro come il tema.

import { useEffect, useState } from 'preact/hooks';
import { LOGO_ACCENTO, LOGO_DUE, LOGO_TRE, posizioneLogo } from './logo';

/** Durata dell'animazione più la pausa sul marchio (ms), poi la dissolvenza. */
const DURATA = 3100;
const DISSOLVENZA = 450;

const RIGHE = [60, 84, 108, 132, 156, 180, 204];

export function Apertura({ onFine }: { onFine: () => void }) {
  const [uscita, setUscita] = useState(false);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      onFine();
      return;
    }
    const t1 = setTimeout(() => setUscita(true), DURATA);
    const t2 = setTimeout(onFine, DURATA + DISSOLVENZA);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onFine]);

  return (
    <div
      class={`apertura${uscita ? ' apertura--uscita' : ''}`}
      role="presentation"
      onClick={onFine}
      onKeyDown={onFine}
    >
      <svg class="apertura__scena" viewBox="0 0 400 250" role="img" aria-label="23 Pizzeria">
        <defs>
          <mask id="apertura-maschera">
            <rect x="0" y="0" width="400" height="250" fill="#000" />
            <rect class="apertura__scopri" x="140" y="70" width="130" height="110" fill="#fff" />
          </mask>
        </defs>
        {RIGHE.map((y) => (
          <line key={y} class="apertura__riga" x1="40" y1={y} x2="360" y2={y} />
        ))}
        <rect class="apertura__segno" x="128" y="98" width="150" height="54" rx="6" transform="rotate(-2 200 125)" />
        <g mask="url(#apertura-maschera)">
          <g class="apertura__logo" transform={posizioneLogo(0.6, 200, 124)}>
            <path d={LOGO_DUE} />
            <path d={LOGO_TRE} />
            <path d={LOGO_ACCENTO} />
          </g>
        </g>
        <path class="apertura__spunta" pathLength={1} d="M288 120 l9 9 l17 -20" />
        <text class="apertura__testo" x="200" y="224" text-anchor="middle">
          Servizio di sala
        </text>
      </svg>
    </div>
  );
}
