// Piantina per dare i tavoli alle prenotazioni di un giorno: a fianco la lista di chi non ha ancora
// un tavolo. Si assegna con "Assegna sala principale e saletta" (in automatico; la sala tavoloni a mano), toccando la prenotazione e poi un tavolo
// (sulla piantina o nell'elenco dei tavoli adatti), oppure trascinandola per la maniglia su un tavolo.
// Un tavolo già assegnato si trascina su un altro per spostare la prenotazione (su un tavolo occupato le
// due prenotazioni si scambiano). Serve la pagina Prenotazioni, "Modifica sale" e la piantina della Serata.
// Col dito la lista scorre normalmente: si trascina solo dalla maniglia (col mouse da tutta la riga).

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati, type Id, type Prenotazione, type Sala } from '../data';
import { ID_SALA_TAVOLONI } from '../data/datiIniziali';
import {
  daAssegnare,
  occupaTavoli,
  postiCombinazione,
  postiRichiesti,
  tavoliOccupati,
  turniDi,
} from '../logic/assegnazioneTavoli';
import { calcolaAssegnazione, tavoliAdatti, vaGiu } from './assegnaAutomatica';
import { messaggioErrore } from './errori';
import { decorazioniPiantina, nomeTavoli, postoPrenotazione, testoPersone, type DatiGiorno } from './giorno';
import { ContenitorePiantina, Legenda, Piantina, type StatoTavolo } from './Piantina';
import { PulsanteConferma } from './PulsanteConferma';
import { SchedeSale } from './SchedeSale';
import { SedieDelTavolo, type LatiSedie } from './SedieDelTavolo';
import { SedieFuori } from './SedieFuori';
import { latiAttuali, sedieSceltePer, SOLO_NELLA_SALA_TAVOLONI } from '../logic/sedie';
import { tavoliDaSpostareInsieme } from '../logic/piantina';
import { nomeSulTavolo } from '../logic/clienti';
import { prenotazioniAltroTurno, secondoTurnoDopoAndatiVia } from '../logic/serata';
import { nomeTavoliCambiati, proponiRimpicciolimento, type Ridimensionamento } from '../logic/ridimensiona';
import { TavoliAdatti } from './TavoliAdatti';

interface Props {
  dati: DatiGiorno;
  /** Dopo ogni salvataggio: ricarica i dati del giorno. */
  onCambiato: () => Promise<void> | void;
  onModifica: (p: Prenotazione) => void;
  /** Sale da mostrare (predefinito: tutte). */
  sale?: Sala[];
  /** Testo accanto al nome della sala (es. "solo stasera"). */
  noteSale?: ReadonlyMap<Id, string>;
  turnoIniziale?: 1 | 2;
  /** Prenotazione già scelta all'apertura (es. dalla Serata). */
  sceltaIniziale?: Id;
  /** Minuti di ritardo (Serata di oggi): i tavoli di chi è in ritardo si colorano. */
  ritardo?: (p: Prenotazione) => number;
  /** Pulsanti in più nella scheda della prenotazione scelta (es. "Arrivati"). */
  azioniScelta?: (p: Prenotazione) => ComponentChildren;
  /**
   * "Assegna sala principale e saletta" e "Togli i tavoli…" (predefinito sì). Nella Piantina della Serata, durante
   * il servizio, non ci sono: si usano da Prenotazioni → Tavoli, prima della serata (revisione 2026-12-10).
   */
  azioniDiMassa?: boolean;
  /** Contenuto del pannello per un tavolo libero toccato senza prenotazione scelta. */
  tavoloLibero?: (tavoliIds: Id[], nome: string) => ComponentChildren;
}

interface Trascinamento {
  prenotazioneId: Id;
  pointerId: number;
  inizioX: number;
  inizioY: number;
  x: number;
  y: number;
  mosso: boolean;
  /** Il trascinamento è partito da un tavolo (e non dalla lista). */
  daTavolo: boolean;
}

/** `info`: spiegazione neutra (il salvia è solo per gli arrivati e i salvataggi riusciti). */
type Messaggio = { tipo: 'ok' | 'errore' | 'info'; testo: string };

/** Oltre questa distanza (px) un tocco diventa un trascinamento. */
const SOGLIA_TRASCINAMENTO = 8;

export function AssegnazioneTavoli(props: Props) {
  const { dati, onCambiato, onModifica } = props;
  const { serata } = dati;
  const saleVisibili = props.sale ?? dati.sale;
  const iniziale = props.sceltaIniziale ? dati.prenotazioni.find((p) => p.id === props.sceltaIniziale) : undefined;
  const [turno, setTurno] = useState<1 | 2>(iniziale?.turno ?? props.turnoIniziale ?? 1);
  const [salaId, setSalaId] = useState<Id>(
    () => dati.tavoli.find((t) => t.id === iniziale?.tavoliIds[0])?.salaId ?? saleVisibili[0]?.id ?? '',
  );
  const [sceltaId, setSceltaId] = useState<Id | null>(iniziale?.id ?? null);
  /** Tavolo libero toccato senza una prenotazione scelta (solo se c'è `tavoloLibero`). */
  const [liberoId, setLiberoId] = useState<Id | null>(null);
  const [unisci, setUnisci] = useState(false);
  /** Sedie del tavolo della prenotazione scelta, mentre si cambiano a mano (la piantina le mostra subito). */
  const [bozzaSedie, setBozzaSedie] = useState<LatiSedie | null>(null);
  /** Come è girata sullo schermo ogni sala vista (l'editor delle sedie mostra i lati come si vedono). */
  const [giri, setGiri] = useState<Record<Id, 0 | 90 | -90>>({});
  const [messaggio, setMessaggio] = useState<Messaggio | null>(null);
  const [occupato, setOccupato] = useState(false);
  const [trascina, setTrascina] = useState<Trascinamento | null>(null);
  const corrente = useRef<Trascinamento | null>(null);
  /** Scheda della prenotazione scelta: sugli schermi stretti ci si scorre quando la si sceglie dalla lista. */
  const schedaScelta = useRef<HTMLDivElement>(null);
  const scorriAllaScelta = useRef(false);
  /** Dopo un trascinamento il browser manda anche un "click": va ignorato. */
  const ignoraClick = useRef(false);

  const turnoVisto: 1 | 2 = serata.doppioTurno ? turno : 1;
  const delTurno = dati.prenotazioni.filter((p) => occupaTavoli(p) && (!serata.doppioTurno || p.turno === turnoVisto));
  // Senza tavolo: quelli di sopra (per "Assegna sala principale e saletta") e i gruppi grandi da sistemare giù.
  const senzaTavolo = delTurno.filter((p) => daAssegnare(p) && !vaGiu(p, dati));
  const perGiu = delTurno.filter((p) => daAssegnare(p) && vaGiu(p, dati));
  const conTavolo = delTurno.filter((p) => !daAssegnare(p));
  const tutteDaAssegnare = dati.prenotazioni.filter((p) => daAssegnare(p) && !vaGiu(p, dati));
  // "Togli tutti i tavoli": tutta la serata (come "Assegna tavoli"), ma non chi è già seduto.
  const daTogliere = dati.prenotazioni.filter((p) => p.stato === 'in_attesa' && (p.tavoliIds.length > 0 || p.salaId));
  const occupanti = tavoliOccupati(dati.prenotazioni, turnoVisto);
  /**
   * Piantina del 1° turno: sui tavoli lasciati da chi è andato via si vede già la prenotazione del 2° turno.
   * Toccandoli si passa al 2° turno con quella prenotazione aperta; da qui non si trascinano.
   */
  const dopoAndatiVia =
    serata.doppioTurno && turnoVisto === 1 ? secondoTurnoDopoAndatiVia(dati.prenotazioni) : new Map<Id, Prenotazione>();
  /** Chi si vede su ogni tavolo: chi lo occupa in questo turno, o chi arriva al 2° turno dopo "Andati via". */
  const visti = new Map([...dopoAndatiVia, ...occupanti]);
  /** Doppio turno: tavoli che hanno anche una prenotazione dell'altro turno (si vedono con il segno "2 turni"). */
  const altroTurno = serata.doppioTurno ? prenotazioniAltroTurno(dati.prenotazioni, turnoVisto) : new Map<Id, Prenotazione>();
  /** Prenotazioni del turno visto: le altre sul piano sono quelle del 1° turno che restano tutta la sera. */
  const idsDelTurno = new Set(delTurno.map((p) => p.id));
  const restaDal1 = (p: Prenotazione) => !idsDelTurno.has(p.id);
  /** Tavoli già presi per `p`: chi resta tutta la sera ha bisogno dei tavoli liberi anche al 2° turno. */
  const occupantiPer = (p: Prenotazione) =>
    serata.doppioTurno && turniDi(p).length > 1 ? tavoliOccupati(dati.prenotazioni, turniDi(p)) : occupanti;
  const scelta = delTurno.find((p) => p.id === sceltaId) ?? null;
  /** Tavolo da staccare se la prenotazione scelta sta comoda anche con un tavolo in meno. */
  const staccabile = scelta
    ? proponiRimpicciolimento(scelta.tavoliIds, postiRichiesti(scelta), { tavoli: dati.tavoli, unioni: dati.unioni, sale: dati.sale })
    : null;
  const conBozza = (p: Prenotazione): Prenotazione =>
    bozzaSedie && p.id === sceltaId
      ? { ...p, sedie: { tavoliIds: p.tavoliIds, persone: p.persone, seggioloni: p.seggioloni ?? 0, lati: bozzaSedie } }
      : p;
  // Al 2° turno si disegnano anche i tavoli di chi resta dal 1° (uniti e con il nome).
  const dal1 = [...new Set(visti.values())].filter(restaDal1);
  const decorazioni = decorazioniPiantina([...conTavolo, ...dal1].map(conBozza), dati);

  // Cambiando prenotazione (o tavolo) la bozza delle sedie si chiude.
  const chiaveScelta = scelta ? `${scelta.id}:${scelta.tavoliIds.join('|')}:${scelta.persone}:${scelta.seggioloni ?? 0}` : '';
  useEffect(() => setBozzaSedie(null), [chiaveScelta]);

  function apriSedie(p: Prenotazione) {
    const salvate = sedieSceltePer(p);
    const lati = salvate
      ? { nord: [], sud: [], est: [], ovest: [], ...salvate.lati }
      : latiAttuali(decorazioni.apparecchiatura, p, dati.tavoli);
    setBozzaSedie(lati as LatiSedie);
  }

  async function salvaSedie(p: Prenotazione, lati: LatiSedie | null) {
    const { sedie: _vecchie, ...senza } = p;
    const aggiornata: Prenotazione = lati
      ? { ...senza, sedie: { tavoliIds: p.tavoliIds, persone: p.persone, seggioloni: p.seggioloni ?? 0, lati } }
      : senza;
    await salvaTutte([aggiornata], lati ? 'Sedie salvate.' : 'Sedie di nuovo automatiche.');
    setBozzaSedie(null);
  }

  useEffect(() => {
    if (!scorriAllaScelta.current || !sceltaId) return;
    scorriAllaScelta.current = false;
    // Solo quando il pannello sta sotto la piantina (telefono, tablet in verticale).
    if (!window.matchMedia('(max-width: 1000px)').matches) return;
    const lento = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    schedaScelta.current?.scrollIntoView({ behavior: lento ? 'smooth' : 'auto', block: 'start' });
  }, [sceltaId]);

  // Se la prenotazione scelta sparisce (cambio turno, cancellata), si toglie la scelta.
  useEffect(() => {
    if (sceltaId && !scelta) {
      setSceltaId(null);
      setUnisci(false);
    }
  }, [sceltaId, scelta]);

  const sala = saleVisibili.find((s) => s.id === salaId) ?? saleVisibili[0];
  const tavoliSala = sala ? dati.tavoli.filter((t) => t.salaId === sala.id) : [];
  // "Togli i tavoli di questa sala": come "Togli tutti i tavoli", ma solo la sala che si vede (2026-12-08).
  const daTogliereSala = sala
    ? daTogliere.filter((p) => p.salaId === sala.id || p.tavoliIds.some((id) => tavoliSala.some((t) => t.id === id)))
    : [];

  // Tavoli liberi adatti alla prenotazione scelta: in elenco e "proposti" sulla piantina.
  const adatti =
    scelta && !unisci
      ? tavoliAdatti(dati, {
          persone: scelta.persone,
          seggioloni: scelta.seggioloni,
          turno: turnoVisto,
          tuttaSera: serata.doppioTurno && scelta.tuttaSera === true,
          escludiId: scelta.id,
        }).filter(
          // "Sposta su un tavolo libero" non propone il tavolo che ha già (revisione 2026-12-10).
          (a) => !(a.tavoliIds.length === scelta.tavoliIds.length && a.tavoliIds.every((id) => scelta.tavoliIds.includes(id))),
        )
      : [];
  const proposti = new Set(adatti.flatMap((a) => a.tavoliIds).filter((id) => !scelta?.tavoliIds.includes(id)));
  const libero = liberoId && !scelta && !visti.has(liberoId) ? dati.tavoli.find((t) => t.id === liberoId && t.attivo) : undefined;
  const liberiScelti = libero ? tavoliDa(libero.id) : [];

  // Stato dei tavoli: chi è seduto dove, e la prenotazione scelta in evidenza.
  const stati = new Map<Id, StatoTavolo>();
  const note = new Map<Id, string>();
  const disabilitati = new Set<Id>();
  const trascinabili = new Set<Id>();
  const dueTurni = new Map<Id, string>();
  for (const t of tavoliSala) {
    const occ = visti.get(t.id);
    const altra = altroTurno.get(t.id);
    if (occ && altra) dueTurni.set(t.id, `${altra.turno}° turno: ${altra.nome} alle ${altra.ora}`);
    if (!t.attivo) {
      stati.set(t.id, 'inattivo');
      disabilitati.add(t.id);
    } else if (occ) {
      stati.set(
        t.id,
        occ.id === sceltaId
          ? 'selezionato'
          : occ.stato === 'arrivato'
            ? 'arrivato'
            : props.ritardo && props.ritardo(occ) > 0
              ? 'ritardo'
              : 'prenotato',
      );
      // Sui tavoli già pronti per il 2° turno si vede anche l'orario: non sono clienti del 1° turno.
      note.set(t.id, dopoAndatiVia.has(t.id) && !occupanti.has(t.id) ? `${occ.ora} ${nomeSulTavolo(occ.nome, 8)}` : nomeSulTavolo(occ.nome, 10));
      // Chi resta dal 1° turno si sposta dal 1° turno.
      if (!restaDal1(occ)) trascinabili.add(t.id);
    } else if (liberiScelti.includes(t.id)) {
      stati.set(t.id, 'selezionato');
    } else if (proposti.has(t.id)) {
      stati.set(t.id, 'proposto');
    }
  }

  async function salvaTutte(lista: Prenotazione[], ok?: string) {
    setOccupato(true);
    setMessaggio(null);
    try {
      const d = await getDati();
      for (const p of lista) await d.salvaPrenotazione(p);
      if (ok) setMessaggio({ tipo: 'ok', testo: ok });
    } catch (e) {
      setMessaggio({ tipo: 'errore', testo: messaggioErrore(e) });
    }
    await onCambiato();
    setOccupato(false);
  }

  /**
   * Tavoli da dare toccando `id`: un tavolo unito (doppio, o unione con i tavoli attaccati) si prende intero, se è
   * tutto libero: è un tavolo solo, e le sedie si dispongono attorno a tutto il blocco (2026-12-08).
   */
  function tavoliDa(id: Id, per?: Prenotazione): Id[] {
    const perId = per?.id;
    const attivi = dati.tavoli.filter((t) => t.attivo);
    const blocco = tavoliDaSpostareInsieme(id, attivi, dati.unioni).filter((x) => attivi.some((t) => t.id === x));
    if (blocco.length < 2) return [id];
    const occ = per ? occupantiPer(per) : occupanti;
    const liberi = blocco.every((x) => {
      const o = occ.get(x);
      return !o || o.id === perId;
    });
    return liberi ? blocco : [id];
  }

  /** Mette la prenotazione sul tavolo `tavoloId` (o lo aggiunge, in modalità "unisci"). */
  function assegna(p: Prenotazione, tavoloId: Id) {
    const t = dati.tavoli.find((x) => x.id === tavoloId);
    if (!t || !t.attivo) return;
    const occupantiP = occupantiPer(p);
    const occ = occupantiP.get(tavoloId);
    // Tavoli che non si possono scambiare: di chi resta dal 1° turno, o presi al 2° turno da un'altra prenotazione
    // (per chi resta tutta la sera).
    if (occ && occ.id !== p.id && restaDal1(occ)) {
      setMessaggio({ tipo: 'errore', testo: `Il tavolo ${t.nome} è di ${occ.nome}, che resta tutta la sera.` });
      return;
    }
    if (occ && occ.id !== p.id && occupanti.get(tavoloId)?.id !== occ.id) {
      setMessaggio({ tipo: 'errore', testo: `${p.nome} resta tutta la sera, ma al 2° turno il tavolo ${t.nome} è di ${occ.nome}.` });
      return;
    }

    if (unisci && p.tavoliIds.length > 0) {
      if (occ && occ.id !== p.id) {
        setMessaggio({ tipo: 'errore', testo: `Il tavolo ${t.nome} è già di ${occ.nome}.` });
        return;
      }
      const altraSala = dati.tavoli.find((x) => x.id === p.tavoliIds[0])?.salaId !== t.salaId;
      if (altraSala) {
        setMessaggio({ tipo: 'errore', testo: 'Si possono unire solo tavoli della stessa sala.' });
        return;
      }
      // Ritoccando un tavolo suo lo si toglie (ne resta almeno uno).
      const nuovi = p.tavoliIds.includes(tavoloId)
        ? p.tavoliIds.length > 1
          ? p.tavoliIds.filter((x) => x !== tavoloId)
          : p.tavoliIds
        : [...p.tavoliIds, ...tavoliDa(tavoloId, p).filter((x) => !p.tavoliIds.includes(x))];
      void salvaTutte([{ ...p, tavoliIds: nuovi, salaId: undefined }]);
      return;
    }

    if (occ?.id === p.id) return;
    const nuovi = tavoliDa(tavoloId, p);
    if (occ) {
      if (p.tavoliIds.length === 0) {
        setMessaggio({
          tipo: 'errore',
          testo: `Il tavolo ${t.nome} è già di ${occ.nome}. Spostala prima, oppure scegli un tavolo libero.`,
        });
        return;
      }
      // Scambio: chi era sul tavolo prende i tavoli di questa prenotazione.
      void salvaTutte(
        [
          { ...occ, tavoliIds: p.tavoliIds, salaId: undefined },
          { ...p, tavoliIds: occ.tavoliIds, salaId: undefined },
        ],
        `${p.nome} e ${occ.nome} si sono scambiati il tavolo.`,
      );
      return;
    }
    // I tavoli presi devono essere tutti liberi (o già suoi).
    const liberi = nuovi.filter((x) => {
      const o = occupantiP.get(x);
      return !o || o.id === p.id;
    });
    void salvaTutte([{ ...p, tavoliIds: liberi, salaId: undefined }]);
    setSceltaId(null);
  }

  /** Dà alla prenotazione i tavoli di una proposta (tutti liberi per costruzione). */
  function assegnaProposta(p: Prenotazione, tavoliIds: Id[], salaPropostaId: Id) {
    void salvaTutte([{ ...p, tavoliIds, salaId: tavoliIds.length === 0 ? salaPropostaId : undefined }]);
    setSceltaId(null);
  }

  /** Si presentano in meno: si stacca un tavolo in fondo e torna libero (2026-12-10). */
  function stacca(p: Prenotazione, r: Ridimensionamento) {
    const nome = nomeTavoliCambiati(r.cambiati, dati.tavoli, dati.unioni);
    void salvaTutte([{ ...p, tavoliIds: r.tavoliIds, salaId: undefined }], `Staccato ${nome}: ora è libero.`);
  }

  function togli(p: Prenotazione) {
    void salvaTutte([{ ...p, tavoliIds: [], salaId: undefined }]);
    setUnisci(false);
  }

  async function assegnaAutomaticamente() {
    const esito = await calcolaAssegnazione(dati);
    await salvaTutte(esito.aggiornate, esito.messaggio);
    if (esito.incompleto) setMessaggio({ tipo: 'errore', testo: esito.messaggio });
  }

  // ---- Trascinamento (mouse e dita), con gli eventi del puntatore sulla finestra ----

  function inizia(p: Prenotazione, e: PointerEvent, daTavolo: boolean) {
    if (e.button > 0 || occupato) return;
    const t: Trascinamento = {
      prenotazioneId: p.id,
      pointerId: e.pointerId,
      inizioX: e.clientX,
      inizioY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      mosso: false,
      daTavolo,
    };
    corrente.current = t;
    setTrascina(t);
  }

  useEffect(() => {
    if (!trascina) return;
    const muovi = (e: PointerEvent) => {
      const t = corrente.current;
      if (!t || e.pointerId !== t.pointerId) return;
      const mosso = t.mosso || Math.hypot(e.clientX - t.inizioX, e.clientY - t.inizioY) > SOGLIA_TRASCINAMENTO;
      if (mosso) e.preventDefault();
      const nuovo = { ...t, x: e.clientX, y: e.clientY, mosso };
      corrente.current = nuovo;
      setTrascina(nuovo);
    };
    const fine = (e: PointerEvent) => {
      const t = corrente.current;
      if (!t || e.pointerId !== t.pointerId) return;
      corrente.current = null;
      setTrascina(null);
      if (!t.mosso) return; // È un tocco: lo gestisce il click.
      ignoraClick.current = true;
      setTimeout(() => (ignoraClick.current = false), 0);
      const p = dati.prenotazioni.find((x) => x.id === t.prenotazioneId);
      if (!p) return;
      const sotto = document.elementFromPoint(e.clientX, e.clientY);
      const tavolo = sotto?.closest<SVGGElement>('[data-tavolo]')?.dataset.tavolo;
      if (tavolo) {
        setUnisci(false);
        assegna(p, tavolo);
      } else if (sotto?.closest('[data-lista-da-assegnare]') && p.tavoliIds.length > 0) {
        togli(p);
      }
    };
    const annulla = () => {
      corrente.current = null;
      setTrascina(null);
    };
    window.addEventListener('pointermove', muovi, { passive: false });
    window.addEventListener('pointerup', fine);
    window.addEventListener('pointercancel', annulla);
    return () => {
      window.removeEventListener('pointermove', muovi);
      window.removeEventListener('pointerup', fine);
      window.removeEventListener('pointercancel', annulla);
    };
    // Gli ascoltatori servono solo mentre c'è un trascinamento in corso.
  }, [trascina !== null]);

  function toccaPrenotazione(p: Prenotazione) {
    if (ignoraClick.current) return;
    setMessaggio(null);
    setUnisci(false);
    setLiberoId(null);
    scorriAllaScelta.current = sceltaId !== p.id;
    setSceltaId(sceltaId === p.id ? null : p.id);
  }

  /**
   * Tocco su un tavolo: mostra la sua prenotazione, mai uno scambio (per spostare o scambiare si trascina, così un
   * tocco sbagliato non cambia niente). Un tavolo libero, o il tocco fuori dai tavoli, chiude la selezione.
   * Eccezioni: in "Unisci altri tavoli" il tocco aggiunge o toglie tavoli, e una prenotazione ancora senza tavolo
   * prende il tavolo libero toccato.
   */
  function toccaTavolo(id: Id) {
    if (ignoraClick.current) return;
    setMessaggio(null);
    const occ = occupanti.get(id);
    const dopo = dopoAndatiVia.get(id);
    if (dopo) {
      setTurno(2);
      setUnisci(false);
      setLiberoId(null);
      scorriAllaScelta.current = true;
      setSceltaId(dopo.id);
      return;
    }
    if (scelta && unisci) {
      assegna(scelta, id);
      return;
    }
    if (scelta && scelta.tavoliIds.length === 0 && !occ) {
      assegna(scelta, id);
      return;
    }
    setUnisci(false);
    if (occ && restaDal1(occ)) {
      setSceltaId(null);
      setMessaggio({ tipo: 'info', testo: `${occ.nome} resta qui tutta la sera: per spostarla passa al 1° turno.` });
    } else if (occ) {
      setLiberoId(null);
      scorriAllaScelta.current = sceltaId !== occ.id;
      setSceltaId(occ.id);
    } else if (scelta) setSceltaId(null);
    else if (props.tavoloLibero) setLiberoId(liberoId === id ? null : id);
    else setLiberoId(null);
  }

  /** Tocco fuori dai tavoli: si chiude la selezione. */
  function toccaFuori() {
    if (ignoraClick.current) return;
    setMessaggio(null);
    setUnisci(false);
    setSceltaId(null);
    setLiberoId(null);
  }

  const trascinata = trascina?.mosso ? dati.prenotazioni.find((p) => p.id === trascina.prenotazioneId) : undefined;

  // Funzione e non componente: un componente definito qui dentro verrebbe ricreato a ogni render
  // e il pulsante perderebbe il click dopo il pointerdown.
  function voce(p: Prenotazione) {
    const posto = postoPrenotazione(p, dati, turnoVisto);
    const posti = postiCombinazione(p.tavoliIds, dati.tavoli, dati.unioni, dati.sale);
    const pochi = p.tavoliIds.length > 0 && posti.max < postiRichiesti(p);
    return (
      <li key={p.id}>
        <button
          type="button"
          class={`voce-assegna${p.id === sceltaId ? ' voce-assegna--scelta' : ''}${trascina?.prenotazioneId === p.id && trascina.mosso ? ' voce-assegna--trascinata' : ''}`}
          aria-pressed={p.id === sceltaId}
          onPointerDown={(e) => {
            // Col dito la riga scorre la lista: si trascina dalla maniglia. Col mouse da tutta la riga.
            if (e.pointerType === 'mouse') inizia(p, e, false);
          }}
          onClick={() => toccaPrenotazione(p)}
        >
          <span
            class="voce-assegna__maniglia"
            title="Trascina su un tavolo"
            aria-hidden="true"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse') return; // Ci pensa la riga.
              e.stopPropagation();
              inizia(p, e, false);
            }}
          >
            <svg viewBox="0 0 12 20" width="12" height="20">
              {[4, 10, 16].flatMap((y) => [<circle key={`a${y}`} cx="3" cy={y} r="1.6" />, <circle key={`b${y}`} cx="9" cy={y} r="1.6" />])}
            </svg>
          </span>
          <span class="voce-assegna__ora">{p.ora}</span>
          <span class="voce-assegna__corpo">
            <span class="voce-assegna__nome">{p.nome}</span>
            <span class="sottotitolo">{testoPersone(p)}</span>
          </span>
          <span class={`voce-assegna__tavolo${posto ? '' : ' voce-assegna__tavolo--manca'}`}>
            {posto ?? 'Senza tavolo'}
            {pochi && <span class="avviso-errore"> · posti insufficienti</span>}
          </span>
        </button>
      </li>
    );
  }


  // Con i tavoli uniti i numeri di stasera scalano (regola del titolare): lo si dice, perché non sono quelli di sempre.
  const numeriCambiati = !!sala && tavoliSala.some((t) => {
    const n = decorazioni.numeri.get(t.id);
    return n !== undefined && n !== t.nome;
  });

  const schedeTurno = (classe: string) => (
    <div class={`schede-sale ${classe}`} role="tablist" aria-label="Turno">
      {([1, 2] as const).map((t) => (
        <button
          key={t}
          type="button"
          role="tab"
          class="schede-sale__voce"
          aria-selected={turnoVisto === t}
          onClick={() => {
            setTurno(t);
            setSceltaId(null);
            setLiberoId(null);
          }}
        >
          {t}° turno · {t === 1 ? serata.inizioTurno1 : serata.inizioTurno2}
        </button>
      ))}
    </div>
  );
  return (
    <div class="layout-piantina assegnazione">
      <div class="assegnazione__piantina">
        <SchedeSale
          sale={saleVisibili}
          attiva={sala?.id ?? ''}
          note={props.noteSale}
          onCambia={(id) => {
            setSalaId(id);
            setLiberoId(null);
          }}
        />
        {/* Il turno sta sempre qui, sotto le sale e sopra la piantina, come in "Disponi i tavoli". */}
        {serata.doppioTurno && schedeTurno('turni-piantina')}
        <p class="suggerimento">
          {scelta
            ? unisci
              ? `Tocca i tavoli liberi da unire a ${scelta.nome}; ritocca un suo tavolo per toglierlo.`
              : scelta.tavoliIds.length === 0
                ? `Tocca un tavolo libero per ${scelta.nome}: quelli adatti sono evidenziati.`
                : `Per spostare ${scelta.nome} trascina il suo tavolo su un altro (su uno occupato si scambiano). Tocca fuori per chiudere.`
            : 'Tocca un tavolo per vedere la sua prenotazione. Per spostare o scambiare trascina un tavolo su un altro; chi è senza tavolo si trascina dalla maniglia.'}
          {numeriCambiati && ' I numeri sono quelli di questa serata: cambiano con i tavoli uniti.'}
        </p>
        {sala && tavoliSala.length === 0 ? (
          <p class="segnaposto">La piantina di questa sala non è ancora disegnata.</p>
        ) : (
          sala && (
            <ContenitorePiantina>
              <Piantina
                sala={sala}
                tavoli={tavoliSala}
                unioni={dati.unioni}
                stati={stati}
                note={note}
                dueTurni={dueTurni}
                gruppi={decorazioni.gruppi}
                seggioloni={decorazioni.seggioloni}
                numeri={decorazioni.numeri}
                apparecchiatura={decorazioni.apparecchiatura}
                disabilitati={disabilitati}
                trascinabili={trascinabili}
                onTocca={toccaTavolo}
                onToccaFuori={toccaFuori}
                onGiro={(g) => setGiri((x) => (x[sala.id] === g ? x : { ...x, [sala.id]: g }))}
                onPremi={(id, e) => {
                  const occ = occupanti.get(id);
                  if (occ && !restaDal1(occ)) inizia(occ, e, true);
                }}
                etichetta={`Assegna i tavoli: ${sala.nome}`}
              />
            </ContenitorePiantina>
          )
        )}
        <Legenda
          stati={['libero', 'prenotato', 'arrivato', ...(props.ritardo ? (['ritardo'] as const) : []), ...(scelta && !unisci ? (['proposto'] as const) : []), 'selezionato']}
        />
      </div>

      <aside class="pannello" aria-live="polite">

        {messaggio && (
          <p
            class={messaggio.tipo === 'ok' ? 'avviso-ok' : messaggio.tipo === 'info' ? 'sottotitolo' : 'avviso-errore'}
            role={messaggio.tipo === 'errore' ? 'alert' : 'status'}
          >
            {messaggio.testo}
          </p>
        )}

        {scelta && (
          <div class="scheda scheda-scelta" ref={schedaScelta}>
            <h2>{scelta.nome}</h2>
            <p class="sottotitolo">
              {scelta.ora} · {testoPersone(scelta)}
              {scelta.note ? ` · ${scelta.note}` : ''}
            </p>
            <p>
              {scelta.tavoliIds.length > 0 ? (
                <>
                  Tavolo <strong>{postoPrenotazione(scelta, dati, turnoVisto)}</strong>
                </>
              ) : (
                (postoPrenotazione(scelta, dati, turnoVisto) ?? 'Senza tavolo')
              )}
            </p>
            {props.azioniScelta && <div class="azioni azioni--piccole">{props.azioniScelta(scelta)}</div>}
            {bozzaSedie && scelta.tavoliIds.length > 0 && (
              <SedieDelTavolo
                nomeTavolo={postoPrenotazione(scelta, dati, turnoVisto) ?? ''}
                persone={scelta.persone}
                seggioloni={scelta.seggioloni ?? 0}
                lati={bozzaSedie}
                giro={giri[dati.tavoli.find((t) => t.id === scelta.tavoliIds[0])?.salaId ?? ''] ?? 0}
                onCambia={setBozzaSedie}
                sceltaSalvata={sedieSceltePer(scelta) !== undefined}
                disabled={occupato}
                soloTipo={
                  dati.tavoli.find((t) => t.id === scelta.tavoliIds[0])?.salaId === ID_SALA_TAVOLONI ? SOLO_NELLA_SALA_TAVOLONI : undefined
                }
                onSalva={() => void salvaSedie(scelta, bozzaSedie)}
                onAutomatiche={() => void salvaSedie(scelta, null)}
                onChiudi={() => setBozzaSedie(null)}
              />
            )}
            {!unisci && (
              <>
                <h3 class="titolo-sezione">
                  {scelta.tavoliIds.length > 0 || scelta.salaId ? 'Sposta su un tavolo libero' : 'Tavoli liberi adatti'}
                </h3>
                {adatti.length > 0 ? (
                  <TavoliAdatti
                    dati={dati}
                    proposte={adatti}
                    turno={turnoVisto}
                    scelti={scelta.tavoliIds}
                    disabled={occupato}
                    onScegli={(pr) => assegnaProposta(scelta, pr.tavoliIds, pr.salaId)}
                  />
                ) : (
                  <p class="sottotitolo">Nessun tavolo libero adatto: unisci i tavoli a mano o libera un tavolo.</p>
                )}
              </>
            )}
            <div class="azioni azioni--piccole">
              {scelta.tavoliIds.length > 0 && !bozzaSedie && (
                <button type="button" onClick={() => apriSedie(scelta)}>
                  {sedieSceltePer(scelta) ? 'Sedie scelte a mano' : 'Scegli le sedie'}
                </button>
              )}
              {staccabile && !unisci && (
                <button type="button" disabled={occupato} onClick={() => stacca(scelta, staccabile)}>
                  Stacca {nomeTavoliCambiati(staccabile.cambiati, dati.tavoli, dati.unioni)}
                </button>
              )}
              {scelta.tavoliIds.length > 0 && (
                <button type="button" aria-pressed={unisci} onClick={() => setUnisci(!unisci)}>
                  {unisci ? 'Fine unione' : 'Unisci altri tavoli'}
                </button>
              )}
              {(scelta.tavoliIds.length > 0 || scelta.salaId) && (
                <button type="button" onClick={() => togli(scelta)}>
                  Togli il tavolo
                </button>
              )}
              <button type="button" onClick={() => onModifica(scelta)}>
                Modifica
              </button>
            </div>
          </div>
        )}

        {libero && props.tavoloLibero?.(liberiScelti, nomeTavoli(liberiScelti, dati, turnoVisto))}

        {props.azioniDiMassa !== false && (
        <div class="azioni">
          {tutteDaAssegnare.length > 0 && (
            <button type="button" disabled={occupato} onClick={() => void assegnaAutomaticamente()}>
              Assegna sala principale e saletta ({tutteDaAssegnare.length})
            </button>
          )}
        </div>
        )}

        <SedieFuori apparecchiatura={decorazioni.apparecchiatura} titolo={serata.doppioTurno ? `Sedie fuori · ${turnoVisto}° turno` : 'Sedie fuori'} />

        <section data-lista-da-assegnare>
          <h2 class="titolo-sezione">Senza tavolo · {senzaTavolo.length}</h2>
          {senzaTavolo.length === 0 ? (
            <p class="sottotitolo">
              {perGiu.length > 0 ? 'Sopra tutte le prenotazioni di questo turno hanno un tavolo.' : 'Tutte le prenotazioni di questo turno hanno un tavolo.'}
            </p>
          ) : (
            <ul class="lista-assegna">
              {senzaTavolo.map((p) => (
                voce(p)
              ))}
            </ul>
          )}
        </section>

        {perGiu.length > 0 && (
          <section>
            <h2 class="titolo-sezione">Da sistemare giù · {perGiu.length}</h2>
            <p class="sottotitolo">Gruppi grandi: nella sala tavoloni il tavolo si dà a mano, dopo averla disposta per la serata.</p>
            <ul class="lista-assegna">
              {perGiu.map((p) => (
                voce(p)
              ))}
            </ul>
          </section>
        )}

        {conTavolo.length > 0 && (
          <section>
            <h2 class="titolo-sezione">Con il tavolo · {conTavolo.length}</h2>
            <ul class="lista-assegna">
              {conTavolo.map((p) => (
                voce(p)
              ))}
            </ul>
          </section>
        )}
        {/* "Togli i tavoli…" in fondo e neutri (la conferma resta): non sono la prima cosa da vedere (revisione 2026-12-11). */}
        {props.azioniDiMassa !== false && (sala && daTogliereSala.length > 0 || daTogliere.length > 0) && (
          <div class="azioni azioni--in-fondo">
          {sala && daTogliereSala.length > 0 && (
            <PulsanteConferma
              classe=""
              etichetta={`Togli i tavoli della ${nomeSalaMinuscolo(sala.nome)}`}
              domanda={`Togliere il tavolo a ${
                daTogliereSala.length === 1 ? '1 prenotazione' : `${daTogliereSala.length} prenotazioni`
              } della ${nomeSalaMinuscolo(sala.nome)}? Tornano "senza tavolo". Chi è già arrivato resta al suo tavolo; le altre sale non cambiano.`}
              conferma="Sì, togli i tavoli"
              disabled={occupato}
              onConferma={() => {
                setSceltaId(null);
                setUnisci(false);
                void salvaTutte(
                  daTogliereSala.map((p) => ({ ...p, tavoliIds: [], salaId: undefined })),
                  daTogliereSala.length === 1 ? 'Tolto il tavolo a 1 prenotazione.' : `Tolti i tavoli a ${daTogliereSala.length} prenotazioni.`,
                );
              }}
            />
          )}
          {daTogliere.length > 0 && (
            <PulsanteConferma
              classe=""
              etichetta="Togli tutti i tavoli"
              domanda={`Togliere il tavolo a ${
                daTogliere.length === 1 ? '1 prenotazione' : `${daTogliere.length} prenotazioni`
              } di questa serata? Tornano tutte "senza tavolo". Chi è già arrivato resta al suo tavolo.`}
              conferma="Sì, togli i tavoli"
              disabled={occupato}
              onConferma={() => {
                setSceltaId(null);
                setUnisci(false);
                void salvaTutte(
                  daTogliere.map((p) => ({ ...p, tavoliIds: [], salaId: undefined })),
                  daTogliere.length === 1 ? 'Tolto il tavolo a 1 prenotazione.' : `Tolti i tavoli a ${daTogliere.length} prenotazioni.`,
                );
              }}
            />
          )}
          </div>
        )}
      </aside>

      {trascinata && trascina && (
        <div class="fantasma-trascina" style={{ left: `${trascina.x}px`, top: `${trascina.y}px` }} aria-hidden="true">
          {trascinata.nome} · {postiRichiesti(trascinata)}
        </div>
      )}
    </div>
  );
}

/** "Sala tavoloni" → "sala tavoloni", per metterlo in mezzo a una frase. */
function nomeSalaMinuscolo(nome: string): string {
  return nome.charAt(0).toLowerCase() + nome.slice(1);
}
