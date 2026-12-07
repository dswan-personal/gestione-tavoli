// Sedie di un tavolo scelte a mano (2026-12-07): per ogni lato, come si vede sulla piantina, quali sedie ci sono.
// Un tocco su una sedia la sceglie: poi se ne cambia il tipo, la si toglie o la si sposta su un altro lato.
// La piantina mostra subito le sedie della bozza; si salvano con la prenotazione.

import { useEffect, useState } from 'preact/hooks';
import { POSTI_SCELTI, type Lato, type PostoScelto } from '../data/tipi';
import { latiNellaSala, latiSulloSchermo } from '../logic/sedie';
import { DisegnoPosto } from './Piantina';

export type LatiSedie = Record<Lato, PostoScelto[]>;


const NOMI_LATO: Record<Lato, string> = { nord: 'in alto', sud: 'in basso', ovest: 'a sinistra', est: 'a destra' };
const NOMI_POSTO: Record<PostoScelto, string> = {
  nera: 'Nera',
  verde: 'Verde con braccioli',
  'verde-senza': 'Verde senza braccioli',
  seggiolone: 'Seggiolone',
};

interface Props {
  nomeTavolo: string;
  persone: number;
  seggioloni: number;
  /** Sedie per lato della sala (come si salvano). */
  lati: LatiSedie;
  /** Come è girata la piantina sullo schermo (gradi in senso orario). */
  giro: 0 | 90 | -90;
  onCambia: (lati: LatiSedie) => void;
  /** La prenotazione ha già le sedie scelte a mano: si può tornare a quelle automatiche. */
  sceltaSalvata: boolean;
  disabled?: boolean;
  onSalva: () => void;
  onAutomatiche: () => void;
  onChiudi: () => void;
}

const conta = (n: number, uno: string, tanti: string) => `${n} ${n === 1 ? uno : tanti}`;

export function SedieDelTavolo(props: Props) {
  const [scelto, setScelto] = useState<{ lato: Lato; i: number } | null>(null);
  // Se la piantina si gira (tablet ruotato), la sedia scelta non è più dov'era.
  useEffect(() => setScelto(null), [props.giro]);
  // Da qui in poi i lati sono quelli dello schermo.
  const p = { ...props, lati: latiSulloSchermo(props.lati, props.giro), onCambia: (l: LatiSedie) => props.onCambia(latiNellaSala(l, props.giro)) };
  const tutti = Object.values(p.lati).flat();
  const sedie = tutti.filter((x) => x !== 'seggiolone').length;
  const seggioloni = tutti.length - sedie;
  const giuste = sedie === p.persone && seggioloni === p.seggioloni;
  const postoScelto = scelto ? p.lati[scelto.lato][scelto.i] : undefined;

  const cambia = (lato: Lato, elenco: PostoScelto[]) => p.onCambia({ ...p.lati, [lato]: elenco });

  function aggiungi(lato: Lato) {
    const qui = p.lati[lato];
    // Del tipo dell'ultima sedia di quel lato, se no del tipo più presente al tavolo.
    const sedieTavolo = tutti.filter((x): x is Exclude<PostoScelto, 'seggiolone'> => x !== 'seggiolone');
    const piuPresente = (['nera', 'verde', 'verde-senza'] as const).reduce((m, k) =>
      sedieTavolo.filter((x) => x === k).length > sedieTavolo.filter((x) => x === m).length ? k : m,
    );
    const ultimo = [...qui].reverse().find((x) => x !== 'seggiolone');
    const tipo = ultimo ?? (sedieTavolo.length > 0 ? piuPresente : 'nera');
    cambia(lato, [...qui, tipo]);
    setScelto({ lato, i: qui.length });
  }

  function sposta(lato: Lato) {
    if (!scelto || !postoScelto) return;
    const da = p.lati[scelto.lato].filter((_, i) => i !== scelto.i);
    const a = [...(lato === scelto.lato ? da : p.lati[lato]), postoScelto];
    p.onCambia({ ...p.lati, [scelto.lato]: da, [lato]: a });
    setScelto({ lato, i: a.length - 1 });
  }

  function togli() {
    if (!scelto) return;
    cambia(scelto.lato, p.lati[scelto.lato].filter((_, i) => i !== scelto.i));
    setScelto(null);
  }

  function cambiaTipo(posto: PostoScelto) {
    if (!scelto) return;
    cambia(scelto.lato, p.lati[scelto.lato].map((x, i) => (i === scelto.i ? posto : x)));
  }

  const lato = (l: Lato) => (
    <div class={`sedie-tavolo__lato sedie-tavolo__lato--${l}`} role="group" aria-label={`Sedie ${NOMI_LATO[l]}`}>
      {p.lati[l].map((posto, i) => {
        const premuto = scelto?.lato === l && scelto.i === i;
        return (
          <button
            key={i}
            type="button"
            class="sedie-tavolo__posto"
            aria-pressed={premuto}
            aria-label={`${NOMI_POSTO[posto]} ${NOMI_LATO[l]}, ${i + 1}ª`}
            disabled={p.disabled}
            onClick={() => setScelto(premuto ? null : { lato: l, i })}
          >
            <DisegnoPosto posto={posto} lato={l} />
          </button>
        );
      })}
      {scelto && scelto.lato !== l ? (
        <button type="button" class="sedie-tavolo__aggiungi" disabled={p.disabled} onClick={() => sposta(l)}>
          Sposta qui
        </button>
      ) : (
        <button
          type="button"
          class="sedie-tavolo__aggiungi"
          aria-label={`Aggiungi una sedia ${NOMI_LATO[l]}`}
          disabled={p.disabled}
          onClick={() => aggiungi(l)}
        >
          +
        </button>
      )}
    </div>
  );

  return (
    <section class="sedie-tavolo" aria-label="Sedie del tavolo">
      <h3 class="titolo-sezione">Sedie del tavolo</h3>
      <p class="sottotitolo">Tocca una sedia per cambiarla, toglierla o spostarla su un altro lato. La piantina si aggiorna subito.</p>
      <div class="sedie-tavolo__schema">
        {lato('nord')}
        {lato('ovest')}
        <div class="sedie-tavolo__tavolo" aria-hidden="true">
          {p.nomeTavolo}
        </div>
        {lato('est')}
        {lato('sud')}
      </div>

      {scelto && postoScelto && (
        <div class="sedie-tavolo__scelta" role="group" aria-label="Sedia scelta">
          <div class="sedie-tavolo__tipi">
            {POSTI_SCELTI.map((k) => (
              <button key={k} type="button" aria-pressed={postoScelto === k} disabled={p.disabled} onClick={() => cambiaTipo(k)}>
                <DisegnoPosto posto={k} lato="nord" />
                {NOMI_POSTO[k]}
              </button>
            ))}
          </div>
          <button type="button" disabled={p.disabled} onClick={togli}>
            Togli questa sedia
          </button>
        </div>
      )}

      <p class={giuste ? 'sedie-tavolo__conto' : 'sedie-tavolo__conto avviso-errore'} role="status">
        {conta(sedie, 'sedia', 'sedie')}
        {seggioloni > 0 || p.seggioloni > 0 ? ` e ${conta(seggioloni, 'seggiolone', 'seggioloni')}` : ''} per{' '}
        {conta(p.persone, 'persona', 'persone')}
        {p.seggioloni > 0 ? ` + ${conta(p.seggioloni, 'seggiolone', 'seggioloni')}` : ''}
        {sedie < p.persone ? ` · ${p.persone - sedie === 1 ? 'manca 1 posto' : `mancano ${p.persone - sedie} posti`}` : ''}
        {sedie > p.persone ? ` · ${conta(sedie - p.persone, 'sedia in più', 'sedie in più')}` : ''}
      </p>

      <div class="azioni azioni--piccole">
        <button type="button" class="primario" disabled={p.disabled} onClick={p.onSalva}>
          Salva le sedie
        </button>
        {p.sceltaSalvata && (
          <button type="button" disabled={p.disabled} onClick={p.onAutomatiche}>
            Torna automatiche
          </button>
        )}
        <button type="button" disabled={p.disabled} onClick={p.onChiudi}>
          Annulla
        </button>
      </div>
    </section>
  );
}
