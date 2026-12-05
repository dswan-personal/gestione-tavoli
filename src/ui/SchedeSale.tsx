import type { Id, Sala } from '../data/tipi';

interface Props {
  sale: Sala[];
  attiva: Id;
  onCambia: (id: Id) => void;
  /** Testo aggiunto al nome della sala (es. "chiusa"). */
  note?: ReadonlyMap<Id, string>;
}

/** Schede per passare da una sala all'altra. */
export function SchedeSale({ sale, attiva, onCambia, note }: Props) {
  if (sale.length < 2) return null;
  return (
    <div class="schede-sale" role="tablist" aria-label="Sale">
      {sale.map((s) => (
        <button
          key={s.id}
          role="tab"
          type="button"
          aria-selected={s.id === attiva}
          class="schede-sale__voce"
          data-sala={s.id}
          onClick={() => onCambia(s.id)}
        >
          {s.nome}
          {note?.get(s.id) && <span class="schede-sale__nota"> · {note.get(s.id)}</span>}
        </button>
      ))}
    </div>
  );
}
