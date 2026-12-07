// Aggiornamenti dell'app: la versione nuova si scarica da sola, ma si usa solo quando lo decide l'utente
// (pulsante "Aggiorna"). Fino ad allora resta quella di prima, anche senza internet.

import { registerSW } from 'virtual:pwa-register';

/** Ogni quanto si controlla se c'è una versione nuova: sul tablet l'app resta aperta per giorni. */
const INTERVALLO_CONTROLLO = 60 * 60 * 1000;

let pronta = false;
let applica: ((ricarica?: boolean) => Promise<void>) | undefined;
const ascoltatori = new Set<(pronta: boolean) => void>();

/** Versione dell'app in uso: data e codice della modifica pubblicata. */
export const VERSIONE_APP = `${__DATA_VERSIONE__} · ${__CODICE_VERSIONE__}`;

export function avviaAggiornamenti(): void {
  if (applica || !('serviceWorker' in navigator)) return;
  applica = registerSW({
    onNeedRefresh() {
      pronta = true;
      ascoltatori.forEach((f) => f(true));
    },
    onRegisteredSW(_url, registrazione) {
      if (!registrazione) return;
      const controlla = () => {
        if (navigator.onLine) void registrazione.update().catch(() => undefined);
      };
      setInterval(controlla, INTERVALLO_CONTROLLO);
      // Anche quando si torna sull'app dopo averla lasciata in secondo piano.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') controlla();
      });
    },
  });
}

/** Avvisa quando una versione nuova è pronta; restituisce la funzione per smettere di ascoltare. */
export function seguiAggiornamento(f: (pronta: boolean) => void): () => void {
  ascoltatori.add(f);
  f(pronta);
  return () => ascoltatori.delete(f);
}

/** Passa alla versione nuova e ricarica l'app. */
export async function aggiornaAdesso(): Promise<void> {
  await applica?.(true);
}
