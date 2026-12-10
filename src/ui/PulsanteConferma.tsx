import { useState } from 'preact/hooks';

interface Props {
  /** Testo del pulsante prima della conferma (es. "Elimina"). */
  etichetta: string;
  /** Domanda mostrata dopo il primo tocco. */
  domanda: string;
  /** Testo del pulsante che conferma (es. "Sì, elimina"). */
  conferma: string;
  onConferma: () => void;
  disabled?: boolean;
  /** Classe del primo pulsante: "pericolo" (predefinito) o "" per un'azione neutra che chiede solo conferma. */
  classe?: string;
}

/**
 * Pulsante per azioni da confermare. La conferma compare nella pagina invece di usare `confirm()`,
 * che alcuni browser e le app installate bloccano senza mostrare nulla.
 */
export function PulsanteConferma({ etichetta, domanda, conferma, onConferma, disabled, classe = 'pericolo' }: Props) {
  const [aperto, setAperto] = useState(false);

  if (!aperto) {
    return (
      <button type="button" class={classe || undefined} disabled={disabled} onClick={() => setAperto(true)}>
        {etichetta}
      </button>
    );
  }
  return (
    <div class="conferma" role="alert">
      <p>{domanda}</p>
      <div class="azioni">
        <button
          type="button"
          class="pericolo"
          disabled={disabled}
          onClick={() => {
            setAperto(false);
            onConferma();
          }}
        >
          {conferma}
        </button>
        <button type="button" onClick={() => setAperto(false)}>
          Annulla
        </button>
      </div>
    </div>
  );
}
