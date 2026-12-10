import { useCallback, useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { copiaDaRipristinare, ErroreDatiPiuNuovi, getDati, type CopiaSicurezza } from './data';
import { richiediStoragePersistente } from './data/persistenza';
import { Calendario } from './pages/Calendario';
import { Impostazioni } from './pages/Impostazioni';
import { Prenotazioni } from './pages/Prenotazioni';
import { Serata } from './pages/Serata';
import { Statistiche } from './pages/Statistiche';
import { Tavoli } from './pages/Tavoli';
import { Apertura } from './ui/Apertura';
import { avviaAggiornamenti } from './ui/aggiornamento';
import { AvvisoAggiornamento } from './ui/AvvisoAggiornamento';
import { DatiPiuNuovi } from './ui/DatiPiuNuovi';
import { PromemoriaBackup } from './ui/PromemoriaBackup';
import { applicaTema } from './ui/tema';
import {
  IconaCalendario,
  IconaImpostazioni,
  IconaPrenotazioni,
  IconaSerata,
  IconaStatistiche,
  IconaTavoli,
} from './ui/Icone';

type Pagina = 'serata' | 'prenotazioni' | 'calendario' | 'tavoli' | 'statistiche' | 'impostazioni';

/** `breve`: l'etichetta nel menu in basso del telefono, dove sei voci devono stare in 375 px a 12 px. */
const VOCI: { id: Pagina; etichetta: string; breve?: string; Icona: ComponentType; Pagina: ComponentType }[] = [
  { id: 'serata', etichetta: 'Serata', Icona: IconaSerata, Pagina: Serata },
  { id: 'prenotazioni', etichetta: 'Prenotazioni', breve: 'Prenot.', Icona: IconaPrenotazioni, Pagina: Prenotazioni },
  { id: 'calendario', etichetta: 'Calendario', Icona: IconaCalendario, Pagina: Calendario },
  { id: 'tavoli', etichetta: 'Tavoli', Icona: IconaTavoli, Pagina: Tavoli },
  { id: 'statistiche', etichetta: 'Statistiche', Icona: IconaStatistiche, Pagina: Statistiche },
  { id: 'impostazioni', etichetta: 'Impostazioni', breve: 'Impost.', Icona: IconaImpostazioni, Pagina: Impostazioni },
];

function paginaDaHash(): Pagina {
  const h = location.hash.replace('#/', '').split('/')[0] ?? '';
  return VOCI.some((v) => v.id === h) ? (h as Pagina) : 'serata';
}

export function App() {
  const [pagina, setPagina] = useState<Pagina>(paginaDaHash);
  /** Animazione d'apertura: a ogni avvio dell'app, intanto sotto si caricano i dati. */
  const [apertura, setApertura] = useState(true);
  // Cambiando indirizzo (es. un giorno scelto dal calendario) la pagina riparte da capo.
  const [indirizzo, setIndirizzo] = useState(location.hash);
  /** Dati di una versione più nuova dell'app: al posto delle pagine si propone di ripristinare la copia. */
  const [piuNuovi, setPiuNuovi] = useState<{ copia: CopiaSicurezza | undefined } | null>(null);

  useEffect(() => {
    const onHash = () => {
      setPagina(paginaDaHash());
      setIndirizzo(location.hash);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    // Tema e storage persistente all'avvio.
    getDati().then(
      async (d) => applicaTema((await d.getImpostazioni()).tema),
      async (e: unknown) => {
        if (e instanceof ErroreDatiPiuNuovi) setPiuNuovi({ copia: await copiaDaRipristinare().catch(() => undefined) });
      },
    );
    void richiediStoragePersistente();
    avviaAggiornamenti();
  }, []);

  const Attiva = VOCI.find((v) => v.id === pagina)!.Pagina;
  const chiudiApertura = useCallback(() => setApertura(false), []);

  if (piuNuovi) {
    return (
      <div class="app">
        <DatiPiuNuovi copia={piuNuovi.copia} />
        <AvvisoAggiornamento />
      </div>
    );
  }

  return (
    <div class="app">
      <nav class="nav" aria-label="Sezioni">
        {VOCI.map(({ id, etichetta, breve, Icona }) => (
          <button
            key={id}
            class="nav__voce"
            aria-current={pagina === id ? 'page' : undefined}
            aria-label={etichetta}
            onClick={() => (location.hash = `#/${id}`)}
          >
            <Icona />
            <span class="nav__etichetta" aria-hidden="true">
              {breve ? (
                <>
                  <span class="solo-largo">{etichetta}</span>
                  <span class="solo-telefono">{breve}</span>
                </>
              ) : (
                etichetta
              )}
            </span>
          </button>
        ))}
      </nav>
      <main class="contenuto">
        <Attiva key={indirizzo} />
      </main>
      {/* Il promemoria del backup arriva dopo l'animazione d'apertura, una volta sola. */}
      {apertura ? <Apertura onFine={chiudiApertura} /> : <PromemoriaBackup />}
      {!apertura && <AvvisoAggiornamento />}
    </div>
  );
}
