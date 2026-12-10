// Piantina 2D di una sala, disegnata in SVG. Usata in sola lettura, per scegliere i tavoli
// di una prenotazione e, in modalità modifica, per spostarli trascinandoli.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ID_SALA_TAVOLONI } from '../data/datiIniziali';
import type { ColoreSedia, ElementoPianta, Id, Lato, PostoScelto, Sala, Tavolo, Unione } from '../data/tipi';
import { accostaGruppi, aggancia, contorno, ingombro, siToccano, tavoliDaSpostareInsieme, type Rettangolo } from '../logic/piantina';
import { postoLibero, tipoDelPosto, type Apparecchiatura, type TipoSedia } from '../logic/sedie';
import { Icona } from './Icone';

export type StatoTavolo =
  | 'libero'
  | 'occupato'
  | 'prenotato'
  | 'arrivato'
  | 'ritardo'
  | 'proposto'
  | 'selezionato'
  | 'inattivo';

/** Tavoli uniti per una prenotazione (es. 10 + 9 + 8): si disegnano come un tavolo solo. */
export interface GruppoTavoli {
  ids: Id[];
  nome: string;
  /** Testo breve sotto il nome (es. il nome della prenotazione). */
  nota?: string;
}

export interface Spostamento {
  id: Id;
  x: number;
  y: number;
}

interface Props {
  sala: Sala;
  tavoli: Tavolo[];
  unioni: Unione[];
  /** Stato di ogni tavolo (predefinito: libero, o inattivo se disattivato). */
  stati?: ReadonlyMap<Id, StatoTavolo>;
  /** Testo breve sotto il nome (es. il nome della prenotazione). */
  note?: ReadonlyMap<Id, string>;
  /** Mostra i nomi dei singoli tavoli fisici anche nei doppi (es. 6 e 6b). */
  nomiFisici?: boolean;
  /** Tavoli uniti da mostrare come un tavolo solo. */
  gruppi?: ReadonlyArray<GruppoTavoli>;
  /** Seggioloni (bambini) per tavolo: si mostra un'icona sul tavolo o sul gruppo che lo contiene. */
  seggioloni?: ReadonlyMap<Id, number>;
  /**
   * Doppio turno: tavoli che hanno una prenotazione anche nell'altro turno, con la sua descrizione per chi usa
   * il lettore di schermo (es. "2° turno: Bianchi alle 21:30"). Sul tavolo si vede il segno "2 turni".
   */
  dueTurni?: ReadonlyMap<Id, string>;
  /**
   * Numeri dei camerieri per la serata (colonna centrale contata dall'ingresso): sostituiscono il nome fisico.
   * Più tavoli con lo stesso numero si mostrano come un tavolo solo, con il numero una volta.
   */
  numeri?: ReadonlyMap<Id, string>;
  /**
   * Sedie della serata: ai tavoli uniti tante sedie quante persone, le aggiuntive solo se servono.
   * Senza, si disegnano le sedie configurate (le aggiuntive tratteggiate), come nella pagina Tavoli.
   */
  apparecchiatura?: Apparecchiatura;
  /** Abilita il trascinamento. */
  modifica?: boolean;
  /**
   * Linee guida per l'editor: x dei centri delle file (es. le tre file della sala principale). Trascinando un tavolo
   * vicino a una linea, il suo centro ci si aggancia, così i tavoli della stessa fila restano allineati.
   */
  guide?: readonly number[];
  /** Tavoli che non si possono toccare (es. occupati). */
  disabilitati?: ReadonlySet<Id>;
  onTocca?: (id: Id) => void;
  /** Tocco sulla piantina fuori dai tavoli (es. per chiudere la selezione). */
  onToccaFuori?: () => void;
  /** Come è girata la sala sullo schermo, in gradi in senso orario (0, 90 o -90): chi sta accanto la segue. */
  onGiro?: (giro: 0 | 90 | -90) => void;
  onSposta?: (spostamenti: Spostamento[]) => void;
  /** Il tavolo trascinato finirebbe sopra un altro tavolo: lo spostamento non si fa. */
  onSovrapposto?: (nomeAltro: string) => void;
  /** Fuori dalla modifica: il dito o il mouse si appoggia su un tavolo (per trascinare una prenotazione). */
  onPremi?: (id: Id, e: PointerEvent) => void;
  /** Tavoli che si possono trascinare con onPremi. */
  trascinabili?: ReadonlySet<Id>;
  etichetta: string;
}

const MARGINE = 40;
const RAGGIO_SEDIA = 10;

interface Trascinamento {
  /** Tavolo toccato: riceve il tocco se non c'è stato trascinamento. */
  toccato: Id;
  /** Tavoli che si muovono insieme (un doppio si sposta intero). */
  ids: Id[];
  pointerId: number;
  inizio: { x: number; y: number };
  dx: number;
  dy: number;
  mosso: boolean;
  /** Linea guida a cui il tavolo è agganciato in questo momento. */
  guida?: number;
}

/** Punto del puntatore in coordinate della sala (tiene conto della piantina girata in orizzontale). */
function puntoSvg(contenuto: SVGGraphicsElement, e: PointerEvent): { x: number; y: number } {
  const m = contenuto.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

interface Sedia {
  cx: number;
  cy: number;
  lato: Lato;
  colore?: ColoreSedia;
  aggiuntiva: boolean;
  braccioli: boolean;
  /** Al posto della sedia c'è un seggiolone. */
  seggiolone?: boolean;
}

// Sedia vista dall'alto, dal design system: seduta squadrata e schienale ad arco lontano dal tavolo; con i braccioli
// lo schienale scende lungo i fianchi. Disegnata attorno a (0, 0), poi spostata e girata.
const SCHIENALE_CON_BRACCIOLI = 'M -8.2 6 V -2 a 8.2 8.2 0 0 1 16.4 0 v 8';
const SCHIENALE_SENZA_BRACCIOLI = 'M -5.6 -6.6 a 8 8 0 0 1 11.2 0';
/** Seduta: rettangolo arrotondato 12×11. */
const Seduta = () => <rect class="piantina__seduta" x={-6} y={-4} width={12} height={11} rx={3.2} />;

/** Rotazione della sedia: lo schienale guarda lontano dal tavolo. */
const ANGOLO_LATO: Record<Lato, number> = { nord: 0, est: 90, sud: 180, ovest: 270 };

/** Posizioni delle sedie attorno al tavolo, in coordinate locali (prima della rotazione). */
function sedie(t: Tavolo): Sedia[] {
  const out: Sedia[] = [];
  const d = RAGGIO_SEDIA + 7;
  const lungo = (lato: Lato, i: number, n: number) => {
    const f = (i + 1) / (n + 1);
    switch (lato) {
      case 'nord':
        return { cx: t.larghezza * f, cy: -d };
      case 'sud':
        return { cx: t.larghezza * f, cy: t.altezza + d };
      case 'ovest':
        return { cx: -d, cy: t.altezza * f };
      case 'est':
        return { cx: t.larghezza + d, cy: t.altezza * f };
    }
  };
  for (const s of t.sedute) {
    if (s.tipo !== 'sedia') continue; // i divanetti sono già disegnati lungo i muri
    for (let i = 0; i < s.quantita; i++) {
      out.push({ ...lungo(s.lato, i, s.quantita), lato: s.lato, colore: s.colore, aggiuntiva: s.aggiuntiva === true, braccioli: s.senzaBraccioli !== true });
    }
  }
  return out;
}

/** Lato del muro a cui è addossato un elemento (il più vicino al bordo della sala). */
function latoMuro(el: ElementoPianta, sala: Sala): Lato {
  const distanze: [Lato, number][] = [
    ['ovest', el.x],
    ['est', sala.larghezza - (el.x + el.larghezza)],
    ['nord', el.y],
    ['sud', sala.altezza - (el.y + el.altezza)],
  ];
  return distanze.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
}

const PROFONDITA_SCHIENALE = 14;

/** Divanetto visto dall'alto: seduta e schienale contro il muro. */
function Divanetto({ el, sala }: { el: ElementoPianta; sala: Sala }) {
  const muro = latoMuro(el, sala);
  const s = PROFONDITA_SCHIENALE;
  const schienale =
    muro === 'ovest'
      ? { x: el.x, y: el.y, w: s, h: el.altezza }
      : muro === 'est'
        ? { x: el.x + el.larghezza - s, y: el.y, w: s, h: el.altezza }
        : muro === 'nord'
          ? { x: el.x, y: el.y, w: el.larghezza, h: s }
          : { x: el.x, y: el.y + el.altezza - s, w: el.larghezza, h: s };
  return (
    <>
      <rect class="piantina__divano-seduta" x={el.x} y={el.y} width={el.larghezza} height={el.altezza} rx={6} />
      <rect class="piantina__divano-schienale" x={schienale.x} y={schienale.y} width={schienale.w} height={schienale.h} rx={4} />
    </>
  );
}

/** Pianta in vaso vista dall'alto: vaso tondo e foglie di palma a raggiera. */
function Pianta({ el }: { el: ElementoPianta }) {
  const cx = el.x + el.larghezza / 2;
  const cy = el.y + el.altezza / 2;
  const r = Math.min(el.larghezza, el.altezza) / 2;
  const foglie = [0, 51, 103, 154, 206, 257, 309];
  return (
    <>
      <circle class="piantina__vaso" cx={cx} cy={cy} r={r * 0.45} />
      {foglie.map((a) => (
        <ellipse
          key={a}
          class="piantina__foglia"
          cx={cx + r * 0.5}
          cy={cy}
          rx={r * 0.5}
          ry={r * 0.16}
          transform={`rotate(${a} ${cx} ${cy})`}
        />
      ))}
    </>
  );
}

const NOMI_STATO: Record<StatoTavolo, string> = {
  libero: 'libero',
  occupato: 'occupato',
  proposto: 'proposto',
  selezionato: 'selezionato',
  inattivo: 'disattivato',
  prenotato: 'prenotato, in attesa',
  arrivato: 'cliente arrivato',
  ritardo: 'in ritardo',
};

export function Piantina(p: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  /** Dove è cominciato un tocco fuori dai tavoli (per chiudere la selezione). */
  const premutoFuori = useRef<{ x: number; y: number } | null>(null);
  /** Gruppo con tutto il disegno: è lui che si gira quando la piantina va in orizzontale. */
  const contenutoRef = useRef<SVGGElement>(null);
  // Sala lunga e stretta su uno schermo largo (tablet in orizzontale): la piantina si gira, così è più grande.
  const [orizzontale, setOrizzontale] = useState(false);
  const salaVerticale = p.sala.altezza > p.sala.larghezza * 1.1;
  // Girando, l'ingresso va a sinistra. Nella sala principale è in alto (si gira in senso antiorario); nella sala
  // tavoloni l'ingresso sono le scale, in basso: si gira in senso orario, così si vede come da chi scende, con il
  // fondo della sala a destra (2026-12-06).
  const giraOrario = p.sala.id === ID_SALA_TAVOLONI;
  useEffect(() => {
    const area = svgRef.current?.parentElement;
    if (!area || !salaVerticale || typeof ResizeObserver === 'undefined') {
      setOrizzontale(false);
      return;
    }
    const controlla = () => setOrizzontale(area.clientWidth > area.clientHeight * 1.1);
    controlla();
    const osservatore = new ResizeObserver(controlla);
    osservatore.observe(area);
    return () => osservatore.disconnect();
  }, [salaVerticale]);
  const giro: 0 | 90 | -90 = orizzontale ? (giraOrario ? 90 : -90) : 0;
  useEffect(() => p.onGiro?.(giro), [giro, p.sala.id]);
  const [trascina, setTrascina] = useState<Trascinamento | null>(null);

  /** Tavoli di questa sala: le sedie dei gruppi di altre sale non si disegnano qui. */
  const idsSala = new Set(p.tavoli.map((t) => t.id));
  const standardDi = new Map<Id, Unione>();
  for (const u of p.unioni) if (u.tipo === 'standard') for (const id of u.tavoliIds) standardDi.set(id, u);

  const stato = (t: Tavolo): StatoTavolo => p.stati?.get(t.id) ?? (t.attivo ? 'libero' : 'inattivo');
  // Tavoli uniti per una prenotazione: in sala si attaccano, quindi sulla piantina si mostrano attaccati
  // (solo nel disegno: le posizioni salvate non cambiano). Se attaccandoli si finisce su un altro tavolo,
  // restano dove sono.
  const { posizioni: accostamenti, attaccati } = accostaGruppi(p.tavoli, p.gruppi ?? []);
  const gruppi = (p.gruppi ?? []).filter((_g, i) => attaccati.has(i));

  const [appenaSpostati, setAppenaSpostati] = useState<ReadonlyMap<Id, Spostamento> | null>(null);
  // Si azzera quando arrivano posizioni diverse (i dati salvati), non a ogni nuovo render del genitore.
  const firmaPosizioni = p.tavoli.map((t) => `${t.id}:${t.x}:${t.y}:${t.rotazione}`).join('|');
  useEffect(() => setAppenaSpostati(null), [firmaPosizioni]);
  // Se il salvataggio non riesce le posizioni non cambiano: dopo un attimo si torna a quelle salvate.
  useEffect(() => {
    if (!appenaSpostati) return;
    const t = setTimeout(() => setAppenaSpostati(null), 2000);
    return () => clearTimeout(t);
  }, [appenaSpostati]);
  const pos = (t: Tavolo) => {
    if (trascina?.ids.includes(t.id)) return { ...t, x: t.x + trascina.dx, y: t.y + trascina.dy };
    const s = appenaSpostati?.get(t.id) ?? accostamenti.get(t.id);
    return s ? { ...t, x: s.x, y: s.y } : t;
  };

  // Tavoli uniti per una prenotazione: un rettangolo unico che copre i tavoli e lo spazio tra loro,
  // solo se in mezzo non c'è un altro tavolo (altrimenti restano tavoli separati con il loro nome).
  const inGruppo = new Set(gruppi.flatMap((g) => g.ids));
  const nomeDi = (t: Tavolo) => p.numeri?.get(t.id) ?? t.nome;

  // Un doppio si mostra come un tavolo solo, finché le due metà hanno lo stesso stato e la stessa
  // prenotazione (due prenotazioni sulle due metà restano due tavoli).
  const doppiInteri = p.nomiFisici
    ? []
    : p.unioni.filter((u) => {
        if (u.tipo !== 'standard' || u.tavoliIds.some((id) => inGruppo.has(id))) return false;
        const membri = p.tavoli.filter((t) => u.tavoliIds.includes(t.id));
        return (
          membri.length === u.tavoliIds.length &&
          new Set(membri.map(stato)).size === 1 &&
          new Set(membri.map((t) => p.note?.get(t.id) ?? '')).size === 1
        );
      });
  const inDoppioIntero = new Set(doppiInteri.flatMap((u) => u.tavoliIds));

  // Tavoli attaccati con lo stesso numero dei camerieri (es. uniti per la serata): il numero si scrive una volta.
  // Solo se si toccano: due tavoli rinominati con lo stesso numero ma lontani restano due tavoli.
  const perNumero: [string, Tavolo[]][] = [];
  for (const t of p.tavoli) {
    const n = p.numeri?.get(t.id);
    if (!n) continue;
    const r = ingombro(pos(t));
    const vicini = perNumero.filter(([m, membri]) => m === n && membri.some((o) => siToccano(r, ingombro(pos(o)))));
    const uniti: Tavolo[] = [t, ...vicini.flatMap(([, membri]) => membri)];
    for (const v of vicini) perNumero.splice(perNumero.indexOf(v), 1);
    perNumero.push([n, uniti]);
  }
  const unitaNumerate = perNumero.filter(
    ([, membri]) => membri.length > 1 && !membri.every((t) => inDoppioIntero.has(t.id) || inGruppo.has(t.id)),
  );
  const inUnitaNumerata = new Set(unitaNumerate.flatMap(([, membri]) => membri.map((t) => t.id)));

  /** Ingombri degli altri tavoli, dove sono disegnati. */
  const altri = (t: Tavolo) => p.tavoli.filter((o) => o.id !== t.id).map((o) => ingombro(pos(o)));

  // Tavoli più grandi del vero fuori dall'editor (si leggono e si toccano meglio). Ogni gruppo di tavoli che
  // si toccano (doppi, tavoli uniti) cresce attorno al suo centro, così resta attaccato.
  // Ogni gruppo cresce al massimo del 25%, ma solo finché (con le sue sedie) non tocca un gruppo vicino:
  // sulla piantina tavoli e sedie non si sovrappongono mai, qualunque sia la disposizione.
  const centroUnita = new Map<Id, { x: number; y: number }>();
  const scalaDi = new Map<Id, number>();
  if (!p.modifica) {
    const unitaTutte: { ids: Id[]; r: Rettangolo }[] = [];
    const ingombri = p.tavoli.map((t) => ({ t, r: ingombro(pos(t)) }));
    const visti = new Set<Id>();
    for (const { t } of ingombri) {
      if (visti.has(t.id)) continue;
      const unita = [ingombri.find((x) => x.t.id === t.id)!];
      visti.add(t.id);
      for (let i = 0; i < unita.length; i++) {
        for (const altro of ingombri) {
          if (!visti.has(altro.t.id) && toccaBordo(unita[i]!.r, altro.r)) {
            visti.add(altro.t.id);
            unita.push(altro);
          }
        }
      }
      const c = contorno(unita.map((u) => u.r));
      for (const u of unita) centroUnita.set(u.t.id, { x: c.x + c.larghezza / 2, y: c.y + c.altezza / 2 });
      unitaTutte.push({ ids: unita.map((u) => u.t.id), r: c });
    }
    const scale = unitaTutte.map(() => SCALA_TAVOLI);
    for (let i = 0; i < unitaTutte.length; i++) {
      for (let j = i + 1; j < unitaTutte.length; j++) {
        const k = scalaMassima(unitaTutte[i]!.r, unitaTutte[j]!.r);
        scale[i] = Math.min(scale[i]!, k);
        scale[j] = Math.min(scale[j]!, k);
      }
    }
    unitaTutte.forEach((u, i) => u.ids.forEach((id) => scalaDi.set(id, Math.max(1, scale[i]!))));
  }
  const scalaTavolo = (id: Id) => scalaDi.get(id) ?? 1;
  /** Punto della sala spostato come il tavolo `id` ingrandito. */
  const ingrandito = (x: number, y: number, id: Id) => {
    const c = centroUnita.get(id);
    const k = scalaTavolo(id);
    return c ? { x: c.x + k * (x - c.x), y: c.y + k * (y - c.y) } : { x, y };
  };

  // Icone dei seggioloni: sul gruppo, sul doppio intero o sul tavolo che contiene il tavolo indicato.
  const icone = new Map<string, { r: Rettangolo; n: number }>();
  for (const [id, n] of p.seggioloni ?? []) {
    if (n <= 0) continue;
    const g = gruppi.find((x) => x.ids.includes(id));
    const u = doppiInteri.find((x) => x.tavoliIds.includes(id));
    const ids = g?.ids ?? u?.tavoliIds ?? [id];
    const membri = p.tavoli.filter((t) => ids.includes(t.id));
    if (membri.length === 0) continue;
    const chiave = ids.join('|');
    const prima = icone.get(chiave);
    const r = contorno(membri.map((t) => ingombro(pos(t))));
    const a = ingrandito(r.x, r.y, membri[0]!.id);
    const b = ingrandito(r.x + r.larghezza, r.y + r.altezza, membri[0]!.id);
    icone.set(chiave, { r: { x: a.x, y: a.y, larghezza: b.x - a.x, altezza: b.y - a.y }, n: (prima?.n ?? 0) + n });
  }
  const conSeggiolone = new Set([...icone.keys()].flatMap((k) => k.split('|')));

  // Segno "2 turni": una volta sola per tavolo come lo vedono i camerieri (gruppo, doppio intero, tavoli con lo
  // stesso numero o tavolo singolo).
  const segniDueTurni = new Map<string, Rettangolo>();
  for (const id of p.dueTurni?.keys() ?? []) {
    const ids =
      gruppi.find((x) => x.ids.includes(id))?.ids ??
      doppiInteri.find((x) => x.tavoliIds.includes(id))?.tavoliIds ??
      unitaNumerate.find(([, membri]) => membri.some((t) => t.id === id))?.[1].map((t) => t.id) ?? [id];
    const membri = p.tavoli.filter((t) => ids.includes(t.id));
    const chiave = ids.join('|');
    if (membri.length === 0 || segniDueTurni.has(chiave)) continue;
    const r = contorno(membri.map((t) => ingombro(pos(t))));
    const a = ingrandito(r.x, r.y, membri[0]!.id);
    const b = ingrandito(r.x + r.larghezza, r.y + r.altezza, membri[0]!.id);
    segniDueTurni.set(chiave, { x: a.x, y: a.y, larghezza: b.x - a.x, altezza: b.y - a.y });
  }

  // Lo stato del trascinamento sta anche in un ref: gli eventi del puntatore possono arrivare
  // più velocemente dei render.
  const corrente = useRef<Trascinamento | null>(null);
  const aggiorna = (t: Trascinamento | null) => {
    corrente.current = t;
    setTrascina(t);
  };

  // Col dito il browser, se il gesto sembra uno scorrimento, si prende il tocco e annulla il trascinamento
  // (pointercancel): il tavolo tornerebbe al suo posto. `touch-action` sui tavoli (SVG) non basta su tutti i
  // tablet, quindi si blocca lo scorrimento a mano finché il dito che ha preso un tavolo resta giù.
  const ditoSuTavolo = useRef(false);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const blocca = (e: TouchEvent) => {
      if (ditoSuTavolo.current && e.cancelable) e.preventDefault();
    };
    const rilascia = (e: TouchEvent) => {
      if (e.touches.length === 0) ditoSuTavolo.current = false;
    };
    svg.addEventListener('touchmove', blocca, { passive: false });
    svg.addEventListener('touchend', rilascia);
    svg.addEventListener('touchcancel', rilascia);
    return () => {
      svg.removeEventListener('touchmove', blocca);
      svg.removeEventListener('touchend', rilascia);
      svg.removeEventListener('touchcancel', rilascia);
    };
  }, []);

  function premi(e: PointerEvent, t: Tavolo) {
    // Il dito su un tavolo che si può trascinare non deve scorrere la pagina.
    if (e.pointerType !== 'mouse' && (p.modifica || p.trascinabili?.has(t.id))) ditoSuTavolo.current = true;
    if (p.modifica) inizia(e, t);
    else p.onPremi?.(t.id, e);
  }

  function inizia(e: PointerEvent, t: Tavolo) {
    if (!p.modifica || !svgRef.current || e.button > 0) return;
    e.preventDefault();
    // Un doppio, o dei tavoli uniti e attaccati, si spostano interi; così anche i tavoli uniti per una
    // prenotazione ("Disponi i tavoli" della serata).
    const ids = tavoliDaSpostareInsieme(t.id, p.tavoli, p.unioni);
    for (const g of gruppi) {
      if (g.ids.some((id) => ids.includes(id))) for (const id of g.ids) if (!ids.includes(id)) ids.push(id);
    }
    try {
      svgRef.current.setPointerCapture(e.pointerId);
    } catch {
      // Puntatore non catturabile: il trascinamento funziona lo stesso finché resta sulla piantina.
    }
    aggiorna({ toccato: t.id, ids, pointerId: e.pointerId, inizio: puntoSvg(contenutoRef.current ?? svgRef.current, e), dx: 0, dy: 0, mosso: false });
  }

  function muovi(e: PointerEvent) {
    const t = corrente.current;
    if (!t || e.pointerId !== t.pointerId || !svgRef.current) return;
    const q = puntoSvg(contenutoRef.current ?? svgRef.current, e);
    // Lo spostamento resta dentro la sala, uguale per tutti i tavoli trascinati (un doppio non si deforma).
    const mossi = p.tavoli.filter((x) => t.ids.includes(x.id));
    const limita = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
    let dx = aggancia(q.x - t.inizio.x);
    // Aggancio alle linee guida: il centro del tavolo toccato va sulla linea, se ci passa vicino.
    let guida: number | undefined;
    const toccato = p.tavoli.find((x) => x.id === t.toccato);
    if (p.guide && toccato) {
      const r = ingombro(toccato);
      const centro = r.x + r.larghezza / 2 + dx;
      const vicina = p.guide.reduce<number | undefined>(
        (m, g) => (Math.abs(g - centro) <= DISTANZA_AGGANCIO_GUIDA && (m === undefined || Math.abs(g - centro) < Math.abs(m - centro)) ? g : m),
        undefined,
      );
      if (vicina !== undefined) {
        dx = vicina - (r.x + r.larghezza / 2);
        guida = vicina;
      }
    }
    dx = limita(
      dx,
      -Math.min(...mossi.map((x) => x.x)),
      Math.min(...mossi.map((x) => p.sala.larghezza - x.larghezza - x.x)),
    );
    const dy = limita(
      aggancia(q.y - t.inizio.y),
      -Math.min(...mossi.map((x) => x.y)),
      Math.min(...mossi.map((x) => p.sala.altezza - x.altezza - x.y)),
    );
    const mosso = t.mosso || Math.hypot(q.x - t.inizio.x, q.y - t.inizio.y) > 6;
    if (dx !== t.dx || dy !== t.dy || mosso !== t.mosso || guida !== t.guida) aggiorna({ ...t, dx, dy, mosso, guida });
  }

  function termina(e: PointerEvent) {
    const t = corrente.current;
    if (!t || e.pointerId !== t.pointerId) return;
    aggiorna(null);
    if (t.mosso && (t.dx !== 0 || t.dy !== 0)) {
      const sp = p.tavoli.filter((x) => t.ids.includes(x.id)).map((x) => ({ id: x.id, x: x.x + t.dx, y: x.y + t.dy }));
      // Nessun tavolo sopra un altro (attaccati sì, come i doppi).
      const nuovi = p.tavoli.filter((x) => t.ids.includes(x.id)).map((x) => ingombro({ ...x, x: x.x + t.dx, y: x.y + t.dy }));
      const sotto = p.tavoli.find(
        (x) => !t.ids.includes(x.id) && nuovi.some((r) => sovrapposizione(r, ingombro(x)) > SOVRAPPOSIZIONE_AMMESSA),
      );
      if (sotto) {
        p.onSovrapposto?.(sotto.nome);
        return;
      }
      setAppenaSpostati(new Map(sp.map((x) => [x.id, x])));
      p.onSposta?.(sp);
    } else if (!t.mosso) {
      p.onTocca?.(t.toccato);
    }
  }

  function tocca(id: Id) {
    if (p.modifica || p.disabilitati?.has(id)) return;
    p.onTocca?.(id);
  }

  // In orizzontale la sala gira di 90° (vedi `giraOrario`): larghezza e altezza si scambiano.
  const [larghezzaVista, altezzaVista] = orizzontale ? [p.sala.altezza, p.sala.larghezza] : [p.sala.larghezza, p.sala.altezza];
  const vb = `${-MARGINE} ${-MARGINE} ${larghezzaVista + 2 * MARGINE} ${altezzaVista + 2 * MARGINE}`;

  return (
    <svg
      ref={svgRef}
      onPointerDownCapture={(e) => {
        // Il tocco "fuori" vale solo se comincia fuori dai tavoli e non diventa un trascinamento.
        premutoFuori.current =
          e.target instanceof Element && !e.target.closest('[data-tavolo]') ? { x: e.clientX, y: e.clientY } : null;
      }}
      class={`piantina${p.modifica ? ' piantina--modifica' : ' piantina--grande'}${trascina || appenaSpostati ? ' piantina--trascina' : ''}${orizzontale ? ` piantina--orizzontale${giraOrario ? ' piantina--orario' : ''}` : ''}`}
      viewBox={vb}
      data-sala={p.sala.id}
      role="group"
      aria-label={p.etichetta}
      onPointerMove={muovi}
      onPointerUp={termina}
      onPointerCancel={() => aggiorna(null)}
      onClick={(e) => {
        const da = premutoFuori.current;
        premutoFuori.current = null;
        if (!da || Math.hypot(e.clientX - da.x, e.clientY - da.y) > 10) return;
        if (e.target instanceof Element && !e.target.closest('[data-tavolo]')) p.onToccaFuori?.();
      }}
    >
      <g
        ref={contenutoRef}
        transform={
          !orizzontale
            ? undefined
            : giraOrario
              ? `translate(${p.sala.altezza} 0) rotate(90)`
              : `translate(0 ${p.sala.larghezza}) rotate(-90)`
        }
      >
      {p.sala.forma === 'arco' ? (
        <path class="piantina__pavimento" d={pavimentoArco(p.sala.larghezza, p.sala.altezza)} />
      ) : p.sala.forma === 'ovale' ? (
        <ellipse
          class="piantina__pavimento"
          cx={p.sala.larghezza / 2}
          cy={p.sala.altezza / 2}
          rx={p.sala.larghezza / 2}
          ry={p.sala.altezza / 2}
        />
      ) : (
        <rect class="piantina__pavimento" x={0} y={0} width={p.sala.larghezza} height={p.sala.altezza} rx={6} />
      )}

      {p.sala.elementi.map((el) => (
        <g key={el.id} class={`piantina__elemento piantina__elemento--${el.tipo}`}>
          {el.tipo === 'divanetto' ? (
            <Divanetto el={el} sala={p.sala} />
          ) : el.tipo === 'pianta' ? (
            <Pianta el={el} />
          ) : (
            <rect x={el.x} y={el.y} width={el.larghezza} height={el.altezza} rx={el.tipo === 'colonna' ? 4 : 8} />
          )}
          {el.etichetta && (
            <text
              // In orizzontale le scritte si raddrizzano, tranne quelle degli elementi larghi (es. l'ingresso),
              // che diventano verticali come l'elemento.
              class={el.larghezza > el.altezza * 1.5 ? undefined : 'piantina__testo-raddrizza'}
              // Più grandi possibile dentro l'elemento (prima 18, sullo schermo 6–7 px): fino a 32.
              style={{ fontSize: `${dimensioneEtichetta(el)}px` }}
              x={el.x + el.larghezza / 2}
              y={el.y + el.altezza / 2}
              transform={
                el.altezza > el.larghezza * 1.5
                  ? `rotate(-90 ${el.x + el.larghezza / 2} ${el.y + el.altezza / 2})`
                  : undefined
              }
            >
              {el.etichetta}
            </text>
          )}
        </g>
      ))}

      {/* Linee guida delle file (solo nell'editor) */}
      {p.modifica &&
        p.guide?.map((g) => (
          <line
            key={`guida-${g}`}
            class={`piantina__guida${trascina?.guida === g ? ' piantina__guida--attiva' : ''}`}
            x1={g}
            y1={0}
            x2={g}
            y2={p.sala.altezza}
          />
        ))}

      {/* Sedie dei tavoli uniti per una prenotazione: tante quante le persone */}
      {p.apparecchiatura?.sedieGruppi.filter((s) => idsSala.has(s.tavoloId)).map((s, i) => (
        <g
          key={`sg-${i}`}
          class={`piantina__sedia piantina__sedia--${COLORE_TIPO[s.tipo]}${s.libera ? ' piantina__sedia--aggiuntiva' : ''}`}
          transform={(() => {
            const q = ingrandito(s.x, s.y, s.tavoloId);
            return `translate(${q.x} ${q.y}) scale(${scalaTavolo(s.tavoloId)}) rotate(${ANGOLO_LATO[s.lato]})`;
          })()}
          aria-hidden="true"
        >
          <Seduta />
          <path class="piantina__schienale" d={s.tipo === 'verde-senza' ? SCHIENALE_SENZA_BRACCIOLI : SCHIENALE_CON_BRACCIOLI} />
        </g>
      ))}

      {/* Seggioloni dei gruppi, al posto di una sedia */}
      {p.apparecchiatura?.seggioloniGruppi.filter((s) => idsSala.has(s.tavoloId)).map((s, i) => {
        const q = ingrandito(s.x, s.y, s.tavoloId);
        return <SeggiolonePosto key={`sgg-${i}`} x={q.x} y={q.y} scala={scalaTavolo(s.tavoloId)} />;
      })}

      {p.tavoli.map((t0) => {
        const t = pos(t0);
        const st = stato(t0);
        // Coordinate locali del tavolo (la posizione è nella trasformazione del gruppo).
        const cx = t.larghezza / 2;
        const cy = t.altezza / 2;
        const disab = p.disabilitati?.has(t.id) ?? false;
        const nascondiNome = inDoppioIntero.has(t.id) || inGruppo.has(t.id) || inUnitaNumerata.has(t.id);
        const u = standardDi.get(t.id);
        // Per il lettore di schermo: il numero che si vede e, se è diverso, quello di sempre.
        const nomeLeggibile =
          p.numeri?.has(t.id) && nomeDi(t) !== t.nome
            ? `${nomeDi(t)}, di solito ${t.nome}`
            : u && nascondiNome
              ? `${u.nome}, parte ${t.nome}`
              : p.numeri?.has(t.id)
                ? nomeDi(t)
                : t.nome;
        return (
          <g
            key={t.id}
            data-tavolo={t.id}
            class={`piantina__tavolo tavolo--${st}${disab ? ' tavolo--disabilitato' : ''}${p.trascinabili?.has(t.id) ? ' piantina__tavolo--trascinabile' : ''}`}
            role="button"
            tabIndex={disab ? -1 : 0}
            aria-disabled={disab || undefined}
            aria-pressed={st === 'selezionato'}
            aria-label={`Tavolo ${nomeLeggibile}, ${t.postiIdeali === t.postiMax ? t.postiMax : `${t.postiIdeali}–${t.postiMax}`} posti, ${NOMI_STATO[st]}${p.note?.get(t.id) ? `, ${p.note.get(t.id)}` : ''}${conSeggiolone.has(t.id) ? ', con seggiolone' : ''}${p.dueTurni?.get(t.id) ? `, prenotato anche al ${p.dueTurni.get(t.id)}` : ''}`}
            style={{
              transform: (() => {
                const q = ingrandito(t.x, t.y, t.id);
                const k = scalaTavolo(t.id);
                return `translate(${q.x}px, ${q.y}px)${k !== 1 ? ` scale(${k})` : ''}`;
              })(),
            }}
            onPointerDown={(e) => premi(e, t0)}
            onClick={() => tocca(t.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (p.modifica) p.onTocca?.(t.id);
                else tocca(t.id);
              }
            }}
          >
            <g transform={`rotate(${t.rotazione} ${t.larghezza / 2} ${t.altezza / 2})`}>
              {sedieDaDisegnare(t, p.apparecchiatura).filter((s) => !sediaCoperta(t, s, altri(t0))).map((s, i) => s.seggiolone ? (
                <SeggiolonePosto key={i} x={s.cx} y={s.cy} />
              ) : (
                // Sedia bistrot vista dall'alto: seduta tonda e schienale ad arco sul lato lontano dal tavolo.
                <g
                  key={i}
                  class={`piantina__sedia piantina__sedia--${s.colore ?? 'neutra'}${s.aggiuntiva ? ' piantina__sedia--aggiuntiva' : ''}`}
                  transform={`translate(${s.cx} ${s.cy}) rotate(${ANGOLO_LATO[s.lato]})`}
                >
                  <Seduta />
                  <path
                    class="piantina__schienale"
                    d={s.braccioli ? SCHIENALE_CON_BRACCIOLI : SCHIENALE_SENZA_BRACCIOLI}
                  />
                </g>
              ))}
              <rect class="piantina__piano" width={t.larghezza} height={t.altezza} rx={8} />
            </g>
            {!nascondiNome && (
              <g class="piantina__etichetta">
                <text class="piantina__nome" x={cx} y={p.note?.get(t.id) ? cy - 9 : cy}>
                  {nomeDi(t)}
                </text>
                {p.note?.get(t.id) && (
                  <text class="piantina__nota" x={cx} y={cy + 18}>
                    {notaCheSta(p.note.get(t.id)!, t.larghezza)}
                  </text>
                )}
              </g>
            )}
          </g>
        );
      })}

      {/* Nome dei doppi interi, al centro delle due metà */}
      {doppiInteri.map((u) => {
        const membri = p.tavoli.filter((t) => u.tavoliIds.includes(t.id));
        const r = contorno(membri.map((t) => ingombro(pos(t))));
        const nota = membri.map((t) => p.note?.get(t.id)).find(Boolean);
        return (
          <g key={`n-${u.id}`} class={`piantina__etichetta-doppio tavolo--${stato(membri[0]!)}`} aria-hidden="true">
            <text class="piantina__nome" x={r.x + r.larghezza / 2} y={r.y + r.altezza / 2 - (nota ? 6 : 0)}>
              {p.numeri?.get(membri[0]?.id ?? '') ?? u.nome}
            </text>
            {nota && (
              <text class="piantina__nota" x={r.x + r.larghezza / 2} y={r.y + r.altezza / 2 + 16}>
                {nota}
              </text>
            )}
          </g>
        );
      })}

      {/* Numero dei tavoli attaccati (es. uniti per la serata), una volta sola */}
      {unitaNumerate.map(([numero, membri]) => {
        const r = contorno(membri.map((t) => ingombro(pos(t))));
        const nota = membri.map((t) => p.note?.get(t.id)).find(Boolean);
        return (
          <g key={`u-${numero}-${membri[0]!.id}`} class={`piantina__etichetta-doppio tavolo--${stato(membri[0]!)}`} aria-hidden="true">
            <text class="piantina__nome" x={r.x + r.larghezza / 2} y={r.y + r.altezza / 2 - (nota ? 6 : 0)}>
              {numero}
            </text>
            {nota && (
              <text class="piantina__nota" x={r.x + r.larghezza / 2} y={r.y + r.altezza / 2 + 16}>
                {nota}
              </text>
            )}
          </g>
        );
      })}

      {/* Tavoli uniti per una prenotazione: nome della combinazione e della prenotazione sopra i tavoli */}
      {gruppi.map((g) => {
        const membri = p.tavoli.filter((t) => g.ids.includes(t.id));
        const r = contorno(membri.map((t) => ingombro(pos(t))));
        const cx = r.x + r.larghezza / 2;
        const cy = r.y + r.altezza / 2;
        return (
          <g key={`gn-${g.ids.join('|')}`} class={`piantina__unione piantina__unione--nome tavolo--${stato(membri[0]!)}`} aria-hidden="true">
            <text
              class={`piantina__nome${r.larghezza < 120 ? ' piantina__nome--stretto' : ''}`}
              x={cx}
              y={g.nota ? cy - 10 : cy}
            >
              {r.larghezza < 120 ? g.nome.replace(/ /g, '') : g.nome}
            </text>
            {g.nota && (
              <text class="piantina__nota" x={cx} y={cy + 16}>
                {g.nota}
              </text>
            )}
          </g>
        );
      })}

      {/* Tavoli con una prenotazione in tutti e due i turni */}
      {/* Nell'angolo che sullo schermo sta in alto a destra, anche con la sala girata. */}
      {[...segniDueTurni].map(([chiave, r]) => (
        <g
          key={`2t-${chiave}`}
          class="piantina__due-turni"
          transform={`translate(${giro === 90 ? r.x : r.x + r.larghezza} ${giro === -90 ? r.y + r.altezza : r.y})`}
          aria-hidden="true"
        >
          <g class="piantina__testo-raddrizza">
            <rect x={-50} y={-18} width={100} height={36} rx={18} />
            <text x={0} y={1}>
              2 turni
            </text>
          </g>
        </g>
      ))}

      </g>
    </svg>
  );
}


/** Entro questa distanza (cm) dal centro del tavolo, la linea guida lo aggancia. */
const DISTANZA_AGGANCIO_GUIDA = 45;

/** Fuori dall'editor i tavoli si disegnano un po' più grandi del vero: sono la cosa da leggere e toccare. */
const SCALA_TAVOLI = 1.25;

/** Tavoli attaccati possono toccarsi: si accetta al massimo questa sovrapposizione (cm). */
const SOVRAPPOSIZIONE_AMMESSA = 2;

/** Di quanto si sovrappongono due rettangoli (il lato più corto dell'intersezione, 0 se non si toccano). */
function sovrapposizione(a: Rettangolo, b: Rettangolo): number {
  const ox = Math.min(a.x + a.larghezza, b.x + b.larghezza) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.altezza, b.y + b.altezza) - Math.max(a.y, b.y);
  return ox > 0 && oy > 0 ? Math.min(ox, oy) : 0;
}

/** Quanto spazio occupano le sedie attorno a un tavolo (distanza dal bordo, raggio e bordo dello schienale). */
const SPORGENZA_SEDIE = RAGGIO_SEDIA + 7 + RAGGIO_SEDIA + 3;
/** Spazio libero che resta almeno tra le sedie di due gruppi vicini (cm, prima dell'ingrandimento). */
const SPAZIO_TRA_SEDIE = 12;

/**
 * Ingrandimento massimo di due gruppi di tavoli (ognuno attorno al suo centro) perché, sedie comprese, non si
 * sovrappongano: basta che restino separati in orizzontale o in verticale.
 */
function scalaMassima(a: Rettangolo, b: Rettangolo): number {
  const dx = Math.abs(a.x + a.larghezza / 2 - (b.x + b.larghezza / 2));
  const dy = Math.abs(a.y + a.altezza / 2 - (b.y + b.altezza / 2));
  const mx = (a.larghezza + b.larghezza) / 2 + 2 * SPORGENZA_SEDIE + SPAZIO_TRA_SEDIE;
  const my = (a.altezza + b.altezza) / 2 + 2 * SPORGENZA_SEDIE + SPAZIO_TRA_SEDIE;
  return Math.max(dx / mx, dy / my);
}

/** Due ingombri si toccano o si sovrappongono (tolleranza di 2 cm). */
function toccaBordo(a: Rettangolo, b: Rettangolo): boolean {
  return a.x <= b.x + b.larghezza + 2 && b.x <= a.x + a.larghezza + 2 && a.y <= b.y + b.altezza + 2 && b.y <= a.y + a.altezza + 2;
}

/**
 * Sedie di un tavolo nella serata: nessuna se è unito ad altri (le disegna il gruppo), le aggiuntive solo quelle
 * in uso (e piene, perché ci sono davvero). Senza apparecchiatura: quelle configurate.
 */
function sedieDaDisegnare(t: Tavolo, a: Apparecchiatura | undefined): Sedia[] {
  const tutte = sedie(t);
  if (!a) return tutte;
  if (a.tavoliInGruppo.has(t.id)) return [];
  let usate = a.aggiuntiveUsate.get(t.id) ?? 0;
  const out = tutte.flatMap((s) => {
    if (!s.aggiuntiva) return [s];
    if (usate <= 0) return [];
    usate--;
    return [{ ...s, aggiuntiva: false }];
  });
  // Ai tavoli occupati il tipo di ogni sedia (o il seggiolone al suo posto) lo decide l'apparecchiatura: così
  // quello che si vede è quello che si conta.
  const posti = a.sedieAlTavolo.get(t.id);
  if (!posti) return out;
  // Sedie che non servono: restano al tavolo tratteggiate; quelle portate a un altro tavolo non si vedono.
  return out.flatMap((s, i) => {
    const q = posti[i];
    if (q === 'spostata') return [];
    if (q === 'libera') return [{ ...s, aggiuntiva: true }];
    if (q === 'seggiolone') return { ...s, seggiolone: true };
    if (q === 'nera' || q === 'verde' || q === 'verde-senza') return { ...s, colore: COLORE_TIPO[q], braccioli: q !== 'verde-senza' };
    return s;
  });
}

const COLORE_TIPO: Record<TipoSedia, ColoreSedia> = { nera: 'nera', verde: 'verde', 'verde-senza': 'verde' };

/** La sedia cadrebbe sopra un altro tavolo (tavoli attaccati): non si disegna. */
function sediaCoperta(t: Tavolo, s: Sedia, altri: Rettangolo[]): boolean {
  // Posizione della sedia sulla piantina: ruotata attorno al centro del tavolo.
  const a = (t.rotazione * Math.PI) / 180;
  const dx = s.cx - t.larghezza / 2;
  const dy = s.cy - t.altezza / 2;
  const x = t.x + t.larghezza / 2 + dx * Math.cos(a) - dy * Math.sin(a);
  const y = t.y + t.altezza / 2 + dx * Math.sin(a) + dy * Math.cos(a);
  return altri.some((r) => x > r.x && x < r.x + r.larghezza && y > r.y && y < r.y + r.altezza);
}

/** Pavimento con le pareti dritte e il lato in alto a semicerchio. */
function pavimentoArco(l: number, h: number): string {
  const r = l / 2;
  return `M 0 ${h} L 0 ${r} A ${r} ${r} 0 0 1 ${l} ${r} L ${l} ${h} Z`;
}

/** Seggiolone al posto di una sedia: l'icona del set dentro un tondino, sempre dritta. */
/** Una sedia (o il seggiolone) vista dall'alto, come sulla piantina: per l'editor delle sedie di un tavolo. */
export function DisegnoPosto({ posto, lato }: { posto: PostoScelto; lato: Lato }) {
  const tipo = tipoDelPosto(posto);
  return (
    <svg class="disegno-posto" viewBox="-14 -14 28 28" width="28" height="28" aria-hidden="true">
      {tipo === 'seggiolone' ? (
        <SeggiolonePosto x={0} y={0} scala={0.95} />
      ) : (
        <g
          class={`piantina__sedia piantina__sedia--${tipo === 'nera' ? 'nera' : 'verde'}${postoLibero(posto) ? ' piantina__sedia--aggiuntiva' : ''}`}
          transform={`rotate(${ANGOLO_LATO[lato]})`}
        >
          <Seduta />
          <path class="piantina__schienale" d={tipo === 'verde-senza' ? SCHIENALE_SENZA_BRACCIOLI : SCHIENALE_CON_BRACCIOLI} />
        </g>
      )}
    </svg>
  );
}

function SeggiolonePosto({ x, y, scala = 1 }: { x: number; y: number; scala?: number }) {
  return (
    <g class="piantina__seggiolone" transform={`translate(${x} ${y})${scala !== 1 ? ` scale(${scala})` : ''}`} aria-hidden="true">
      <g class="piantina__seggiolone-icona">
        <circle r={RAGGIO_SEGGIOLONE} />
        <path transform="translate(-8.4 -8.4) scale(0.7)" d="M7.5 3.5h9M8 3.5l1 8h6l1-8M6.5 11.5h11M9.3 11.5 7.5 20.5M14.7 11.5l1.8 9M8.4 16.5h7.2" />
      </g>
    </g>
  );
}

const RAGGIO_SEGGIOLONE = 11;

const VOCI_LEGENDA: { stato: StatoTavolo; testo: string }[] = [
  { stato: 'libero', testo: 'Libero' },
  { stato: 'occupato', testo: 'Occupato' },
  { stato: 'prenotato', testo: 'Prenotato' },
  { stato: 'arrivato', testo: 'Arrivati' },
  { stato: 'ritardo', testo: 'In ritardo' },
  { stato: 'proposto', testo: 'Proposto' },
  { stato: 'selezionato', testo: 'Scelto' },
  { stato: 'inattivo', testo: 'Disattivato' },
];

export function Legenda({ stati }: { stati: StatoTavolo[] }) {
  return (
    <ul class="legenda" aria-label="Legenda">
      {VOCI_LEGENDA.filter((v) => stati.includes(v.stato)).map((v) => (
        <li key={v.stato}>
          <span class={`legenda__colore tavolo--${v.stato}`} aria-hidden="true" />
          {v.testo}
        </li>
      ))}
    </ul>
  );
}

/**
 * Riquadro scorrevole con i comandi di zoom attorno a una piantina, e il pulsante per vederla a schermo intero
 * (si legge meglio; si chiude con "Chiudi" o con Esc).
 */
export function ContenitorePiantina({ children }: { children: ComponentChildren }) {
  const [zoom, setZoom] = useState(1);
  const [schermoIntero, setSchermoIntero] = useState(false);

  useEffect(() => {
    if (!schermoIntero) return;
    const tasto = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
        e.stopImmediatePropagation();
        setSchermoIntero(false);
      }
    };
    // In cattura: chiude prima questa vista, non quella sotto (es. "Modifica sale").
    window.addEventListener('keydown', tasto, true);
    return () => window.removeEventListener('keydown', tasto, true);
  }, [schermoIntero]);

  const comandi = (
    <div class="contenitore-piantina__zoom">
      <button type="button" aria-label="Riduci" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>
        <Icona nome="zoomMeno" />
      </button>
      <button type="button" aria-label="Ingrandisci" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))}>
        <Icona nome="zoomPiu" />
      </button>
      {schermoIntero ? (
        <button type="button" onClick={() => setSchermoIntero(false)}>
          Chiudi
        </button>
      ) : (
        <button type="button" aria-label="Piantina a schermo intero" title="Schermo intero" onClick={() => setSchermoIntero(true)}>
          <Icona nome="intero" />
        </button>
      )}
    </div>
  );

  return (
    <div
      class={`contenitore-piantina${schermoIntero ? ' contenitore-piantina--schermo-intero' : ''}`}
      role={schermoIntero ? 'dialog' : undefined}
      aria-modal={schermoIntero || undefined}
      aria-label={schermoIntero ? 'Piantina a schermo intero' : undefined}
    >
      {comandi}
      <div class="contenitore-piantina__area" style={{ '--zoom': String(zoom) }} data-zoom={zoom > 1 ? 'si' : 'no'}>
        {children}
      </div>
    </div>
  );
}

/**
 * Il nome sul tavolo singolo non deve uscire dal piano: con il carattere della piantina della serata (~23 unità)
 * ogni lettera occupa circa 12 unità. Sui tavoli stretti resta l'inizio del nome (il nome intero è nella scheda).
 */
function notaCheSta(nota: string, larghezza: number): string {
  const massimo = Math.max(3, Math.floor((larghezza - 8) / 12));
  return nota.length > massimo ? nota.slice(0, massimo) : nota;
}

/** Dimensione della scritta di un elemento (bar, ingresso…): quanto ci sta lungo il lato lungo, tra 18 e 32. */
function dimensioneEtichetta(el: { larghezza: number; altezza: number; etichetta?: string }): number {
  const verticale = el.altezza > el.larghezza * 1.5;
  const lungo = verticale ? el.altezza : el.larghezza;
  const corto = verticale ? el.larghezza : el.altezza;
  const lettere = Math.max(1, el.etichetta?.length ?? 1);
  return Math.round(Math.max(18, Math.min(32, (lungo - 12) / (lettere * 0.6), corto * 0.7)));
}
