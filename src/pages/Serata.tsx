import { dataLocale } from '../logic/date';

export function Serata() {
  const oggi = new Date();
  const titolo = oggi.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <section>
      <header class="intestazione">
        <h1>Stasera</h1>
        <span class="sottotitolo">
          <time dateTime={dataLocale(oggi)}>{titolo}</time>
        </span>
      </header>
      <p class="segnaposto">La vista della serata (da arrivare, arrivati, riepilogo) arriva nella fase 3.</p>
    </section>
  );
}
