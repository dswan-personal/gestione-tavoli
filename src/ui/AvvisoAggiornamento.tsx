// Avviso discreto in basso: c'è una versione nuova dell'app. Non interrompe il lavoro e non si aggiorna da solo.

import { useEffect, useState } from 'preact/hooks';
import { aggiornaAdesso, seguiAggiornamento } from './aggiornamento';

export function AvvisoAggiornamento() {
  const [pronta, setPronta] = useState(false);
  const [rimandato, setRimandato] = useState(false);
  const [inCorso, setInCorso] = useState(false);

  useEffect(() => seguiAggiornamento(setPronta), []);

  if (!pronta || rimandato) return null;
  return (
    <div class="avviso-aggiornamento" role="status">
      <p>
        <strong>Nuova versione disponibile.</strong> Aggiorna quando non sei in servizio.
      </p>
      <div class="azioni">
        <button
          type="button"
          class="primario"
          disabled={inCorso}
          onClick={() => {
            setInCorso(true);
            void aggiornaAdesso().catch(() => setInCorso(false));
          }}
        >
          Aggiorna
        </button>
        <button type="button" disabled={inCorso} onClick={() => setRimandato(true)}>
          Più tardi
        </button>
      </div>
    </div>
  );
}
