import { render } from 'preact';
import { App } from './App';
import './styles/variabili.css';
import './styles/globale.css';

document.documentElement.dataset.tema = 'sistema';
render(<App />, document.getElementById('app')!);
