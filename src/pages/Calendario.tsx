import { useEffect, useState } from 'preact/hooks';
import { getDati, type Serata } from '../data';
import {
  nomeMese,
  riassuntoPerGiorno,
  settimaneDelMese,
  spostaMese,
  type RiassuntoGiorno,
} from '../logic/calendario';
import { dataLocale } from '../logic/date';
import { Icona } from '../ui/Icone';

const INTESTAZIONI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

interface Mese {
  chiave: string;
  giorni: Map<string, RiassuntoGiorno>;
  serate: Map<string, Serata>;
}

/** Calendario mensile: prenotazioni e persone per giorno; un tocco apre le prenotazioni di quel giorno. */
export function Calendario() {
  const oggi = new Date();
  const [{ anno, mese }, setMese] = useState({ anno: oggi.getFullYear(), mese: oggi.getMonth() + 1 });
  const [dati, setDati] = useState<Mese | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  const settimane = settimaneDelMese(anno, mese);
  const da = settimane[0]![0]!.data;
  const a = settimane[settimane.length - 1]![6]!.data;
  const chiave = `${anno}-${mese}`;

  useEffect(() => {
    let attivo = true;
    void (async () => {
      try {
        const d = await getDati();
        const [prenotazioni, serate] = await Promise.all([d.getPrenotazioniTra(da, a), d.getSerateTra(da, a)]);
        if (attivo) {
          setDati({ chiave, giorni: riassuntoPerGiorno(prenotazioni), serate: new Map(serate.map((s) => [s.data, s])) });
        }
      } catch {
        if (attivo) setErrore('Impossibile leggere i dati dal dispositivo.');
      }
    })();
    return () => {
      attivo = false;
    };
  }, [chiave]);

  const oggiData = dataLocale();
  let totPrenotazioni = 0;
  let totPersone = 0;
  if (dati?.chiave === chiave) {
    for (const s of settimane) {
      for (const g of s) {
        const r = g.delMese ? dati.giorni.get(g.data) : undefined;
        if (r) {
          totPrenotazioni += r.prenotazioni;
          totPersone += r.persone;
        }
      }
    }
  }

  const sposta = (n: number) => setMese(spostaMese(anno, mese, n));

  return (
    <section>
      <header class="intestazione">
        <div>
          <h1 class="maiuscola">{nomeMese(anno, mese)}</h1>
          <span class="sottotitolo">
            {totPrenotazioni} {totPrenotazioni === 1 ? 'prenotazione' : 'prenotazioni'} · {totPersone} persone
          </span>
        </div>
        <div class="azioni">
          <button type="button" aria-label="Mese precedente" onClick={() => sposta(-1)}>
            <Icona nome="indietro" />
          </button>
          <button type="button" aria-label="Mese successivo" onClick={() => sposta(1)}>
            <Icona nome="avanti" />
          </button>
          {/* "Oggi" dopo le frecce, come in Serata e Prenotazioni. */}
          <button type="button" onClick={() => setMese({ anno: oggi.getFullYear(), mese: oggi.getMonth() + 1 })}>
            Oggi
          </button>
        </div>
      </header>

      {errore && <p class="avviso-errore">{errore}</p>}

      <div class="calendario" role="grid" aria-label={`Calendario di ${nomeMese(anno, mese)}`}>
        <div class="calendario__riga" role="row">
          {INTESTAZIONI.map((g) => (
            <span key={g} class="calendario__intestazione" role="columnheader">
              {g}
            </span>
          ))}
        </div>
        {settimane.map((s) => (
          <div key={s[0]!.data} class="calendario__riga" role="row">
            {s.map((g) => {
              const r = dati?.chiave === chiave ? dati.giorni.get(g.data) : undefined;
              const serata = dati?.chiave === chiave ? dati.serate.get(g.data) : undefined;
              const classi = [
                'calendario__giorno',
                g.delMese ? '' : 'calendario__giorno--fuori',
                g.data === oggiData ? 'calendario__giorno--oggi' : '',
                g.data < oggiData ? 'calendario__giorno--passato' : '',
              ].join(' ');
              const descrizione = r ? `${r.prenotazioni} prenotazioni, ${r.persone} persone` : 'nessuna prenotazione';
              return (
                <div key={g.data} role="gridcell">
                  <button
                    type="button"
                    class={classi}
                    aria-label={`${g.giorno}: ${descrizione}${serata?.doppioTurno ? ', doppio turno' : ''}${serata?.salaSottoAperta ? ', sala tavoloni aperta' : ''}`}
                    aria-current={g.data === oggiData ? 'date' : undefined}
                    onClick={() => (location.hash = `#/prenotazioni/${g.data}`)}
                  >
                    <span class="calendario__numero">{g.giorno}</span>
                    {r && (
                      <span class="calendario__dati">
                        <span>
                          <strong>{r.persone}</strong>
                          <span class="calendario__unita"> pers.</span>
                        </span>
                        <span class="calendario__prenotazioni">{r.prenotazioni} pren.</span>
                      </span>
                    )}
                    {(serata?.doppioTurno || serata?.salaSottoAperta) && (
                      <span class="calendario__segni" aria-hidden="true">
                        {serata.doppioTurno && <span class="distintivo">2 turni</span>}
                        {serata.salaSottoAperta && <span class="distintivo">tavoloni</span>}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
