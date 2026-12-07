// Schermata mostrata quando i dati vengono da una versione dell'app più nuova di questa (si è tornati a una
// versione precedente). Invece di bloccarsi con un errore propone la copia fatta prima dell'aggiornamento.

import { useState } from 'preact/hooks';
import { eliminaDati, ripristinaCopia, type CopiaSicurezza } from '../data';
import { PulsanteConferma } from './PulsanteConferma';

interface Props {
  copia: CopiaSicurezza | undefined;
}

const quando = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function DatiPiuNuovi({ copia }: Props) {
  const [occupato, setOccupato] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  async function esegui(azione: () => Promise<void>) {
    setOccupato(true);
    setErrore(null);
    try {
      await azione();
      location.reload();
    } catch {
      setErrore('Operazione non riuscita. Riprova; se continua, riapri l’app.');
      setOccupato(false);
    }
  }

  return (
    <main class="contenuto dati-piu-nuovi">
      <section class="scheda modulo" aria-labelledby="titolo-dati-piu-nuovi">
        <h1 id="titolo-dati-piu-nuovi">Questi dati vengono da una versione più nuova dell’app</h1>
        <p>
          L’app è stata riportata a una versione precedente, che non sa leggere i dati salvati dalla versione più
          nuova.
        </p>
        {errore && (
          <p class="avviso-errore" role="alert">
            {errore}
          </p>
        )}
        {copia ? (
          <>
            <p>
              C’è una copia dei dati fatta in automatico il <strong>{quando(copia.creataIl)}</strong>, prima
              dell’aggiornamento. Ripristinandola torni ai dati di quel momento: quello che è stato inserito dopo
              (prenotazioni nuove o modificate) si perde.
            </p>
            <div class="azioni">
              <PulsanteConferma
                etichetta="Ripristina la copia"
                domanda={`I dati attuali verranno sostituiti con la copia del ${quando(copia.creataIl)}. Continuare?`}
                conferma="Sì, ripristina"
                disabled={occupato}
                onConferma={() => void esegui(() => ripristinaCopia(copia))}
              />
            </div>
          </>
        ) : (
          <>
            <p>
              Non c’è una copia che questa versione sappia leggere. Puoi ripubblicare la versione più nuova
              dell’app, oppure ricominciare con i dati vuoti e poi caricare un file di backup da Impostazioni.
            </p>
            <div class="azioni">
              <PulsanteConferma
                etichetta="Ricomincia con i dati vuoti"
                domanda="Tutti i dati di questo dispositivo verranno cancellati. Dopo potrai caricare un file di backup da Impostazioni. Continuare?"
                conferma="Sì, cancella"
                disabled={occupato}
                onConferma={() => void esegui(() => eliminaDati())}
              />
            </div>
          </>
        )}
        <p class="sottotitolo">Le istruzioni complete sono nel file COME_TORNARE_INDIETRO.md del repository.</p>
      </section>
    </main>
  );
}
