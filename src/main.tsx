import { render } from 'preact';
import { App } from './App';
import './styles/font.css';
import './styles/variabili.css';
import './styles/globale.css';
import './styles/componenti.css';
import './styles/pagine.css';
import './styles/telefono.css';

// Il tema l'ha già messo index.html (quello dell'ultimo avvio); al primo avvio vale il predefinito, scuro.
if (!document.documentElement.dataset.tema) document.documentElement.dataset.tema = 'scuro';
render(<App />, document.getElementById('app')!);
