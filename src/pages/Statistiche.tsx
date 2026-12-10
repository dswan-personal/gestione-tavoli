import { useEffect, useState } from 'preact/hooks';
import { getDati } from '../data';
import { intervalloPeriodo, NOMI_PERIODO, type Periodo } from '../logic/calendario';
import { calcolaStatistiche, testoDurata, type Durata, type Statistiche as Dati, type Voce } from '../logic/statistiche';
import { titoloData } from '../ui/giorno';

const PERIODI: Periodo[] = ['mese', 'mese-precedente', 'ultimi-30', 'anno'];

function dataBreve(data: string): string {
  const [a, m, g] = data.split('-').map(Number) as [number, number, number];
  return new Date(a, m - 1, g).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Statistiche delle prenotazioni in un periodo. */
export function Statistiche() {
  const [periodo, setPeriodo] = useState<Periodo>('mese');
  const [stat, setStat] = useState<{ periodo: Periodo; dati: Dati } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const { da, a } = intervalloPeriodo(periodo);

  useEffect(() => {
    let attivo = true;
    void (async () => {
      try {
        const d = await getDati();
        const [prenotazioni, tavoli, unioni] = await Promise.all([d.getPrenotazioniTra(da, a), d.getTavoli(), d.getUnioni()]);
        if (attivo) setStat({ periodo, dati: calcolaStatistiche(prenotazioni, tavoli, unioni) });
      } catch {
        if (attivo) setErrore('Impossibile leggere i dati dal dispositivo.');
      }
    })();
    return () => {
      attivo = false;
    };
  }, [periodo]);

  const s = stat?.periodo === periodo ? stat.dati : null;

  return (
    <section>
      <header class="intestazione">
        <div>
          <h1>Statistiche</h1>
          <span class="sottotitolo">
            {dataBreve(da)} – {dataBreve(a)}
          </span>
        </div>
      </header>

      <div class="scelta-turno" role="group" aria-label="Periodo">
        {PERIODI.map((p) => (
          <button key={p} type="button" aria-pressed={p === periodo} onClick={() => setPeriodo(p)}>
            {NOMI_PERIODO[p]}
          </button>
        ))}
      </div>

      {errore && <p class="avviso-errore">{errore}</p>}

      {s && s.prenotazioni === 0 && <p class="segnaposto">Nessuna prenotazione in questo periodo.</p>}

      {s && s.prenotazioni > 0 && (
        <>
          <div class="contatori">
            <Numero valore={s.prenotazioni} etichetta="prenotazioni" />
            <Numero valore={s.persone} etichetta="persone" />
            <Numero valore={s.mediaPersone.toLocaleString('it-IT')} etichetta="persone per prenotazione" />
            <Numero
              valore={`${s.percentualeNonPresentati}%`}
              etichetta={
                s.nonPresentati === 0
                  ? 'non presentati'
                  : `non presentati · ${s.nonPresentati === 1 ? '1 prenotazione' : `${s.nonPresentati} prenotazioni`}`
              }
            />
            {s.durataMedia && <Numero valore={testoDurata(s.durataMedia.minuti)} etichetta="a tavola in media" />}
          </div>
          <p class="sottotitolo">
            {s.serateConPrenotazioni} {s.serateConPrenotazioni === 1 ? 'serata' : 'serate'} con prenotazioni
            {s.cancellate > 0 && ` · ${s.cancellate} cancellate (escluse dai conteggi)`}
          </p>

          <div class="griglia-statistiche">
            {/* I giorni sempre vuoti (es. quello di chiusura) non si mostrano. */}
            <Grafico titolo="Persone per giorno della settimana" voci={s.perGiornoSettimana.filter((v) => v.persone > 0)} valore="persone" />
            <Grafico titolo="Grandezza dei gruppi (prenotazioni)" voci={s.perGrandezza} valore="prenotazioni" unita="persone" />
            <Grafico titolo="Orari di arrivo (prenotazioni)" voci={s.perOrario} valore="prenotazioni" />
            <Grafico
              titolo="Serate più piene (persone)"
              voci={s.giorniPiuPieni.map((v) => ({ ...v, etichetta: titoloData(v.etichetta) }))}
              valore="persone"
            />
            {s.tavoliPiuUsati.length > 0 && (
              <Grafico
                titolo="Tavoli più usati (prenotazioni)"
                voci={s.tavoliPiuUsati.map((v) => ({ ...v, etichetta: `Tavolo ${v.etichetta}` }))}
                valore="prenotazioni"
              />
            )}
            <GraficoDurate titolo="Tempo a tavola per tavolo (media)" prefisso="Tavolo " durate={s.duratePerTavolo} />
            <GraficoDurate titolo="Tempo a tavola per numero di persone (media)" durate={s.duratePerPersone} />
          </div>
        </>
      )}
    </section>
  );
}

function Numero({ valore, etichetta }: { valore: number | string; etichetta: string }) {
  return (
    <div class="contatore-serata">
      <span class="contatore-serata__valore">{valore}</span>
      <span class="contatore-serata__etichetta">{etichetta}</span>
    </div>
  );
}

/** Barre orizzontali semplici: etichetta, barra proporzionale, valore. */
function Grafico({ titolo, voci, valore, unita }: { titolo: string; voci: Voce[]; valore: 'persone' | 'prenotazioni'; unita?: string }) {
  const massimo = Math.max(1, ...voci.map((v) => v[valore]));
  return (
    <figure class="scheda grafico">
      <figcaption class="grafico__titolo">{titolo}</figcaption>
      <ul class="grafico__voci">
        {voci.map((v) => (
          <li key={v.etichetta} class="grafico__voce">
            <span class="grafico__etichetta">
              {v.etichetta}
              {unita ? ` ${unita}` : ''}
            </span>
            <span class="grafico__barra" aria-hidden="true">
              <span style={{ width: `${(v[valore] / massimo) * 100}%` }} />
            </span>
            <span class="grafico__valore">{v[valore]}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/**
 * Tempo medio a tavola (per tavolo o per numero di persone): da "Arrivati" ad "Andati via". Si misura solo da quando si usa "Andati via";
 * accanto al tempo, su quante prenotazioni è calcolato.
 */
function GraficoDurate({ titolo, prefisso = '', durate }: { titolo: string; prefisso?: string; durate: Durata[] }) {
  const massimo = Math.max(1, ...durate.map((d) => d.minuti));
  return (
    <figure class="scheda grafico grafico--durate">
      <figcaption class="grafico__titolo">{titolo}</figcaption>
      {durate.length === 0 ? (
        <p class="sottotitolo">
          Ancora nessun dato: si misura da «Arrivati» ad «Andati via», quindi serve segnare quando i clienti se ne vanno.
        </p>
      ) : (
        <ul class="grafico__voci">
          {durate.map((d) => (
            <li key={d.etichetta} class="grafico__voce" title={`${d.conteggio} ${d.conteggio === 1 ? 'prenotazione' : 'prenotazioni'}`}>
              <span class="grafico__etichetta">
                {prefisso}
                {d.etichetta}
              </span>
              <span class="grafico__barra" aria-hidden="true">
                <span style={{ width: `${(d.minuti / massimo) * 100}%` }} />
              </span>
              <span class="grafico__valore">
                {testoDurata(d.minuti)}
                <span class="grafico__conteggio"> ({d.conteggio})</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {durate.length > 0 && <p class="sottotitolo">Tra parentesi: su quante prenotazioni è calcolato.</p>}
    </figure>
  );
}
