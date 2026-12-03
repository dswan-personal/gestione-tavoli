import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { getDati } from './data';
import { richiediStoragePersistente } from './data/persistenza';
import { Calendario } from './pages/Calendario';
import { Impostazioni } from './pages/Impostazioni';
import { Prenotazioni } from './pages/Prenotazioni';
import { Serata } from './pages/Serata';
import { Statistiche } from './pages/Statistiche';
import { Tavoli } from './pages/Tavoli';
import {
  IconaCalendario,
  IconaImpostazioni,
  IconaPrenotazioni,
  IconaSerata,
  IconaStatistiche,
  IconaTavoli,
} from './ui/Icone';

type Pagina = 'serata' | 'prenotazioni' | 'calendario' | 'tavoli' | 'statistiche' | 'impostazioni';

const VOCI: { id: Pagina; etichetta: string; Icona: ComponentType; Pagina: ComponentType }[] = [
  { id: 'serata', etichetta: 'Serata', Icona: IconaSerata, Pagina: Serata },
  { id: 'prenotazioni', etichetta: 'Prenotazioni', Icona: IconaPrenotazioni, Pagina: Prenotazioni },
  { id: 'calendario', etichetta: 'Calendario', Icona: IconaCalendario, Pagina: Calendario },
  { id: 'tavoli', etichetta: 'Tavoli', Icona: IconaTavoli, Pagina: Tavoli },
  { id: 'statistiche', etichetta: 'Statistiche', Icona: IconaStatistiche, Pagina: Statistiche },
  { id: 'impostazioni', etichetta: 'Impostazioni', Icona: IconaImpostazioni, Pagina: Impostazioni },
];

function paginaDaHash(): Pagina {
  const h = location.hash.replace('#/', '').split('/')[0] ?? '';
  return VOCI.some((v) => v.id === h) ? (h as Pagina) : 'serata';
}

export function App() {
  const [pagina, setPagina] = useState<Pagina>(paginaDaHash);
  // Cambiando indirizzo (es. un giorno scelto dal calendario) la pagina riparte da capo.
  const [indirizzo, setIndirizzo] = useState(location.hash);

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
    void getDati().then(async (d) => {
      document.documentElement.dataset.tema = (await d.getImpostazioni()).tema;
    });
    void richiediStoragePersistente();
  }, []);

  const Attiva = VOCI.find((v) => v.id === pagina)!.Pagina;

  return (
    <div class="app">
      <nav class="nav" aria-label="Sezioni">
        {VOCI.map(({ id, etichetta, Icona }) => (
          <button
            key={id}
            class="nav__voce"
            aria-current={pagina === id ? 'page' : undefined}
            onClick={() => (location.hash = `#/${id}`)}
          >
            <Icona />
            {etichetta}
          </button>
        ))}
      </nav>
      <main class="contenuto">
        <Attiva key={indirizzo} />
      </main>
    </div>
  );
}
