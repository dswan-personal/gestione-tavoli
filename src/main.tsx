import { render } from 'preact';
import { App } from './App';
import './styles/font.css';
import './styles/variabili.css';
import './styles/globale.css';
import './styles/componenti.css';
import './styles/pagine.css';

document.documentElement.dataset.tema = 'sistema';
render(<App />, document.getElementById('app')!);
