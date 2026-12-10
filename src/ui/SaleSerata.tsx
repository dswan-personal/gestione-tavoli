// "Disponi i tavoli" della pagina Serata: la piantina a tutto schermo per disporre le sale solo per quella
// serata (spostare, girare, aggiungere, togliere, unire tavoli). Le prenotazioni si assegnano dalla "Piantina"
// della Serata o da Prenotazioni → Tavoli (revisione 2026-12-10: un ingresso in meno per la stessa vista).

import { useEffect, useState } from 'preact/hooks';
import { getDati, type Id } from '../data';
import { salaDispostaPerSerata } from '../logic/disposizione';
import { dimenticaModifiche, EditorPiantina, operazioniSerata } from './EditorPiantina';
import { messaggioErrore } from './errori';
import { decorazioniPiantina, numeriTurno, sedieTurno, titoloData, type DatiGiorno } from './giorno';
import { nelTurno, occupaTavoli, tavoliOccupati } from '../logic/assegnazioneTavoli';
import { SedieFuori } from './SedieFuori';
import { PulsanteConferma } from './PulsanteConferma';
import { SchedeSale } from './SchedeSale';
import { PrenotazioniDaDisporre } from './PrenotazioniDaDisporre';

interface Props {
  dati: DatiGiorno;
  /** Ricarica i dati della serata dopo ogni modifica. */
  onCambiato: () => Promise<void> | void;
  onChiudi: () => void;
}

export function SaleSerata({ dati, onCambiato, onChiudi }: Props) {
  /** Turno di cui "Disponi i tavoli" mostra i tavoli uniti per le prenotazioni. */
  const [turnoDisponi, setTurnoDisponi] = useState<1 | 2>(1);
  /** Tavoli selezionati in "Disponi i tavoli": "Fine" (ed Esc) prima chiudono la selezione, poi la piantina. */
  const [selezionati, setSelezionati] = useState<Id[]>([]);
  /** Prenotazione scelta nella lista: i suoi tavoli si vedono tratteggiati sulla piantina. */
  const [sceltaId, setSceltaId] = useState<Id | null>(null);
  const fine = () => {
    if (selezionati.length > 0) setSelezionati([]);
    else if (sceltaId) setSceltaId(null);
    else onChiudi();
  };
  const [salaId, setSalaId] = useState<Id>(dati.sale[0]?.id ?? '');
  const [errore, setErrore] = useState<string | null>(null);
  const [avviso, setAvviso] = useState<string | null>(null);

  // Esc chiude, come un dialogo.
  useEffect(() => {
    const tasto = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) fine();
    };
    window.addEventListener('keydown', tasto);
    return () => window.removeEventListener('keydown', tasto);
  });

  async function esegui(azione: () => Promise<void>): Promise<boolean> {
    setErrore(null);
    setAvviso(null);
    try {
      await azione();
      await onCambiato();
      return true;
    } catch (e) {
      setErrore(messaggioErrore(e));
      await onCambiato();
      return false;
    }
  }

  const sala = dati.sale.find((s) => s.id === salaId) ?? dati.sale[0];
  const note = new Map(dati.sale.filter((s) => salaDispostaPerSerata(dati.serata, s.id)).map((s) => [s.id, 'solo questa sera']));
  const disposta = sala ? salaDispostaPerSerata(dati.serata, sala.id) : false;

  const turni: (1 | 2)[] = dati.serata.doppioTurno ? [1, 2] : [1];
  const turnoVisto: 1 | 2 = dati.serata.doppioTurno ? turnoDisponi : 1;
  // Tavoli uniti per le prenotazioni del turno (chi resta tutta la sera anche al 2°): gli stessi della serata.
  const gruppiTurno = decorazioniPiantina(
    dati.prenotazioni.filter((p) => occupaTavoli(p) && nelTurno(p, turnoVisto) && p.tavoliIds.length > 1),
    dati,
  ).gruppi;
  const sceltaTurno = dati.serata.doppioTurno && (
    <div class="schede-sale" role="tablist" aria-label="Turno">
      {turni.map((t) => (
        <button key={t} type="button" role="tab" class="schede-sale__voce" aria-selected={turnoVisto === t} onClick={() => { setTurnoDisponi(t); setSceltaId(null); }}>
          {t}° turno · {t === 1 ? dati.serata.inizioTurno1 : dati.serata.inizioTurno2}
        </button>
      ))}
    </div>
  );
  const sedieFuori = turni.map((t) => (
    <SedieFuori key={t} apparecchiatura={sedieTurno(dati, t)} titolo={turni.length > 1 ? `Sedie fuori · ${t}° turno` : 'Sedie fuori'} />
  ));

  const tornaASempre = sala && (
    <div class="scheda scheda-ripristino">
      <h2>{disposta ? 'Disposta solo per questa sera' : 'Piantina di sempre'}</h2>
      <p class="sottotitolo">
        {disposta
          ? `Le modifiche di ${sala.nome} valgono solo per ${titoloData(dati.data)}.`
          : 'Quello che cambi qui vale solo per questa serata: la piantina di sempre non si tocca.'}
      </p>
      {avviso && (
        <p class="avviso-ok" role="status">
          {avviso}
        </p>
      )}
      {disposta && (
        <div class="azioni">
          <PulsanteConferma
            etichetta="Torna alla piantina di sempre"
            domanda={`Rimettere ${sala.nome} come sempre per questa serata? Chi è su un tavolo aggiunto per questa sera torna senza tavolo.`}
            conferma="Sì, torna come sempre"
            onConferma={() =>
              void esegui(async () => {
                const tolte = await (await getDati()).salvaDisposizioneSerata(dati.data, sala.id, null);
                dimenticaModifiche(`${dati.data}:${sala.id}`);
                setAvviso(
                  tolte.length > 0
                    ? `Piantina di sempre rimessa. Tornano senza tavolo: ${tolte.join(', ')}.`
                    : 'Piantina di sempre rimessa.',
                );
              })
            }
          />
        </div>
      )}
    </div>
  );

  return (
    <div class="sale-serata" role="dialog" aria-modal="true" aria-labelledby="titolo-sale-serata">
      <header class="sale-serata__testa">
        <div>
          <h1 id="titolo-sale-serata">Disponi i tavoli</h1>
          <span class="sottotitolo">{titoloData(dati.data)} · le modifiche valgono solo per questa sera</span>
        </div>
        <button type="button" onClick={fine}>
          Fine
        </button>
      </header>

      <div class="sale-serata__corpo">
        {sala && (
          <>
            <SchedeSale
              sale={dati.sale}
              attiva={sala.id}
              note={note}
              onCambia={(id) => {
                setSalaId(id);
                setSceltaId(null);
                setSelezionati([]);
                setErrore(null);
                setAvviso(null);
              }}
            />
            <EditorPiantina
              key={`${dati.data}:${sala.id}`}
              sala={sala}
              sale={dati.sale}
              tavoli={dati.tavoli}
              unioni={dati.unioni}
              operazioni={operazioniSerata(dati.data, sala.id, dati.tavoli, dati.unioni, dati.prenotazioni)}
              storia={`${dati.data}:${sala.id}`}
              disposta={disposta}
              esegui={esegui}
              errore={errore}
              perSempre={false}
              gruppi={gruppiTurno}
              sopra={sceltaTurno}
              selezionati={selezionati}
              onSelezionati={setSelezionati}
              extra={
                <>
                  {sedieFuori}
                  {tornaASempre}
                </>
              }
              numeri={numeriTurno(dati, turnoVisto)}
              occupati={new Set(tavoliOccupati(dati.prenotazioni, turnoVisto).keys())}
              evidenziati={new Set(dati.prenotazioni.find((p) => p.id === sceltaId)?.tavoliIds ?? [])}
              sempre={
                <PrenotazioniDaDisporre
                  key={`${sala.id}:${turnoVisto}`}
                  sceltaId={sceltaId}
                  onScegli={setSceltaId}
                  dati={dati}
                  sala={sala}
                  turno={turnoVisto}
                  selezionati={selezionati.filter((id) => dati.tavoli.some((t) => t.id === id && t.salaId === sala.id))}
                  esegui={esegui}
                  onAssegnato={() => setSelezionati([])}
                />
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
