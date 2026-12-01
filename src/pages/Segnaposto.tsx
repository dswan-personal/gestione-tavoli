interface Props {
  titolo: string;
  fase: string;
}

/** Pagina provvisoria per le sezioni non ancora sviluppate. */
export function Segnaposto({ titolo, fase }: Props) {
  return (
    <section>
      <header class="intestazione">
        <h1>{titolo}</h1>
      </header>
      <p class="segnaposto">In arrivo nella {fase}.</p>
    </section>
  );
}
