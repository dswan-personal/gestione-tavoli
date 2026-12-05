// Icone dell'app, dal design system "23 Pizzeria" (forme in iconeDati.ts). Nessuna libreria esterna: funzionano offline.

import { FORME_ICONE, type NomeIcona } from './iconeDati';

export type { NomeIcona };

interface Props {
  nome: NomeIcona;
  /** Grandezza in px (predefinita 24, come la griglia). */
  dimensione?: number;
  class?: string;
  /** Testo per chi usa un lettore di schermo; senza, l'icona è decorativa (c'è già un'etichetta accanto). */
  titolo?: string;
}

/** Un'icona del set: tratto 1,75, angoli arrotondati, colore del testo intorno. */
export function Icona({ nome, dimensione = 24, class: classe, titolo }: Props) {
  return (
    <svg
      class={`icona${classe ? ` ${classe}` : ''}`}
      viewBox="0 0 24 24"
      width={dimensione}
      height={dimensione}
      fill="none"
      stroke="currentColor"
      stroke-width={1.75}
      stroke-linecap="round"
      stroke-linejoin="round"
      role={titolo ? 'img' : undefined}
      aria-label={titolo}
      aria-hidden={titolo ? undefined : true}
    >
      {FORME_ICONE[nome].map(([tag, { class: c, ...attr }], i) => {
        const piena = c === 'f' ? { fill: 'currentColor', stroke: 'none' } : {};
        if (tag === 'path') return <path key={i} {...attr} {...piena} />;
        if (tag === 'rect') return <rect key={i} {...attr} {...piena} />;
        if (tag === 'circle') return <circle key={i} {...attr} {...piena} />;
        return <ellipse key={i} {...attr} {...piena} />;
      })}
    </svg>
  );
}

// Voci del menu (usate da App).
export const IconaSerata = () => <Icona nome="serata" />;
export const IconaPrenotazioni = () => <Icona nome="prenotazioni" />;
export const IconaCalendario = () => <Icona nome="calendario" />;
export const IconaTavoli = () => <Icona nome="tavoli" />;
export const IconaStatistiche = () => <Icona nome="statistiche" />;
export const IconaImpostazioni = () => <Icona nome="impostazioni" />;
