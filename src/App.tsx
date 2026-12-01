import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { getDati } from './data';
import { richiediStoragePersistente } from './data/persistenza';
import { Serata } from './pages/Serata';
import { Segnaposto } from './pages/Segnaposto';
import { Tavoli } from './pages/Tavoli';
import {
  IconaImpostazioni,
  IconaPrenotazioni,
  IconaSerata,
  IconaStatistiche,
  IconaTavoli,
} from './ui/Icone';

type Pagina = 'serata' | 'prenotazioni' | 'tavoli' | 'statistiche' | 'impostazioni';

const VOCI: { id: Pagina; etichetta: string; Icona: ComponentType; Pagina: ComponentType }[] = [
  { id: 'serata', etichetta: 'Serata', Icona: IconaSerata, Pagina: Serata },
  {
    id: 'prenotazioni',
    etichetta: 'Prenotazioni',
    Icona: IconaPrenotazioni,
    Pagina: () => <Segnaposto titolo="Prenotazioni" fase="fase 2" />,
  },
  { id: 'tavoli', etichetta: 'Tavoli', Icona: IconaTavoli, Pagina: Tavoli },
  {
    id: 'statistiche',
    etichetta: 'Statistiche',
    Icona: IconaStatistiche,
    Pagina: () => <Segnaposto titolo="Statistiche" fase="fase 4" />,
  },
  {
    id: 'impostazioni',
    etichetta: 'Impostazioni',
    Icona: IconaImpostazioni,
    Pagina: () => <Segnaposto titolo="Impostazioni" fase="fase 4" />,
  },
];

function paginaDaHash(): Pagina {
  const h = location.hash.replace('#/', '');
  return VOCI.some((v) => v.id === h) ? (h as Pagina) : 'serata';
}

export function App() {
  const [pagina, setPagina] = useState<Pagina>(paginaDaHash);

  useEffect(() => {
    const onHash = () => setPagina(paginaDaHash());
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
        <Attiva />
      </main>
    </div>
  );
}
