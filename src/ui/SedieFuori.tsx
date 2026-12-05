// Quante sedie restano fuori (non usate ai tavoli) e quali mancano, sopra e nella sala tavoloni.

import { NOMI_TIPO_SEDIA, TIPI_SEDIA, type Apparecchiatura, type ConteggioSedie, type TipoSedia, type Zona } from '../logic/sedie';

const UNA_SEDIA: Record<TipoSedia, string> = { nera: 'nera', verde: 'verde con braccioli', 'verde-senza': 'verde senza braccioli' };
/** "1 nera", "3 nere". */
const quanteSedie = (n: number, tipo: TipoSedia) => `${n} ${n === 1 ? UNA_SEDIA[tipo] : NOMI_TIPO_SEDIA[tipo]}`;

const NOMI_ZONA: Record<Zona, string> = { sopra: 'Sopra', tavoloni: 'Sala tavoloni' };

function elenco(c: ConteggioSedie): string {
  const voci = TIPI_SEDIA.filter((k) => c[k] > 0).map((k) => quanteSedie(c[k], k));
  return voci.length > 0 ? voci.join(' · ') : 'nessuna';
}

/** Avviso quando per qualche prenotazione non bastano le sedie (non blocca nulla). */
export function AvvisoSedie({ apparecchiatura }: { apparecchiatura: Apparecchiatura }) {
  if (apparecchiatura.mancanti.length === 0) return null;
  return (
    <p class="avviso-errore" role="alert">
      Mancano sedie:{' '}
      {apparecchiatura.mancanti
        .map((m) => `${quanteSedie(m.quante, m.tipo)} ${m.zona === 'sopra' ? 'sopra' : 'nella sala tavoloni'} (${m.perChi.join(', ')})`)
        .join('; ')}
      .
    </p>
  );
}

/** Riquadro con le sedie fuori, per zona, e l'avviso se ne mancano. */
export function SedieFuori({ apparecchiatura, titolo = 'Sedie fuori' }: { apparecchiatura: Apparecchiatura; titolo?: string }) {
  return (
    <div class="scheda sedie-fuori">
      <h2 class="titolo-sezione">{titolo}</h2>
      <dl class="sedie-fuori__elenco">
        {(['sopra', 'tavoloni'] as const).map((z) => (
          <div key={z}>
            <dt>{NOMI_ZONA[z]}</dt>
            <dd>{elenco(apparecchiatura.fuori[z])}</dd>
          </div>
        ))}
      </dl>
      <AvvisoSedie apparecchiatura={apparecchiatura} />
    </div>
  );
}

const NOMI_ZONA_CONTATORE: Record<Zona, string> = { sopra: 'Sopra (sala e saletta)', tavoloni: 'Sala tavoloni' };

/** Contatore accanto alla piantina: quante sedie avanzano, sopra e giù, e quali. */
export function ContatoreSedie({ apparecchiatura }: { apparecchiatura: Apparecchiatura }) {
  return (
    <div class="scheda contatore-sedie" aria-live="polite">
      <h2 class="contatore-sedie__titolo">Sedie che avanzano</h2>
      <dl class="contatore-sedie__zone">
        {(['sopra', 'tavoloni'] as const).map((z) => {
          const c = apparecchiatura.fuori[z];
          const n = TIPI_SEDIA.reduce((s, k) => s + Math.max(0, c[k]), 0);
          return (
            <div key={z} class="contatore-sedie__zona">
              <dt>{NOMI_ZONA_CONTATORE[z]}</dt>
              <dd>
                <span class="contatore-sedie__numero">{n}</span>
                <span class="contatore-sedie__tipi">{elenco(c)}</span>
              </dd>
            </div>
          );
        })}
      </dl>
      <AvvisoSedie apparecchiatura={apparecchiatura} />
    </div>
  );
}
