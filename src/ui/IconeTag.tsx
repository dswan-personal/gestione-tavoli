// Icone dei tag accanto al nome della prenotazione (menu fisso, giro pizza, senza glutine, compleanno,
// da non riprendere). Ognuna ha il nome per chi usa un lettore di schermo.

import type { TagPrenotazione } from '../data/tipi';
import { ICONA_TAG, NOMI_TAG } from './giorno';
import { Icona } from './Icone';

export function IconeTag({ tag }: { tag?: TagPrenotazione[] }) {
  if (!tag?.length) return null;
  return (
    <span class="icone-tag">
      {tag.map((t) => (
        <Icona
          key={t}
          nome={ICONA_TAG[t]}
          dimensione={18}
          titolo={NOMI_TAG[t]}
          class={t === 'da-non-riprendere' ? 'icona--blocco' : undefined}
        />
      ))}
    </span>
  );
}
