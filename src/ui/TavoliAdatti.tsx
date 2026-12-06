// Elenco dei tavoli liberi adatti a una prenotazione, come pulsanti: un tocco e il tavolo è dato.
// Serve dove trascinare col dito è scomodo (modulo, pannello della piantina).

import type { Id } from '../data';
import type { Proposta } from '../logic/assegnazioneTavoli';
import { nomeTavoli, type DatiGiorno } from './giorno';

interface Props {
  dati: DatiGiorno;
  proposte: Proposta[];
  turno: 1 | 2;
  /** Tavoli già scelti: il loro pulsante risulta premuto. */
  scelti?: Id[];
  disabled?: boolean;
  onScegli: (p: Proposta) => void;
}

/** Nome da mostrare: i numeri dei camerieri, oppure la sala se il tavolo si decide dopo. */
export function nomeProposta(p: Proposta, dati: DatiGiorno, turno: 1 | 2): string {
  if (p.tavoliIds.length > 0) return nomeTavoli(p.tavoliIds, dati, turno);
  return `${dati.sale.find((s) => s.id === p.salaId)?.nome ?? 'Sala'} (tavolo da decidere)`;
}

export function TavoliAdatti({ dati, proposte, turno, scelti = [], disabled, onScegli }: Props) {
  const chiaveScelti = [...scelti].sort().join('|');
  return (
    <ul class="tavoli-adatti">
      {proposte.map((p) => {
        const premuto = p.tavoliIds.length > 0 && [...p.tavoliIds].sort().join('|') === chiaveScelti;
        return (
          <li key={`${p.salaId}:${p.tavoliIds.join('|')}`}>
            <button type="button" class="tavoli-adatti__voce" aria-pressed={premuto} disabled={disabled} onClick={() => onScegli(p)}>
              <span class="tavoli-adatti__nome">{nomeProposta(p, dati, turno)}</span>
              <span class="tavoli-adatti__posti">
                {p.posti.max} posti{p.usaPostiMassimi ? ' · stretti' : ''}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
