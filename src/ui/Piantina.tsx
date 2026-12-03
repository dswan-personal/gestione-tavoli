// Piantina 2D di una sala, disegnata in SVG. Usata in sola lettura, per scegliere i tavoli
// di una prenotazione e, in modalità modifica, per spostarli trascinandoli.

import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { ColoreSedia, ElementoPianta, Id, Lato, Sala, Tavolo, Unione } from '../data/tipi';
import { aggancia, contorno, ingombro, type Rettangolo } from '../logic/piantina';

export type StatoTavolo = 'libero' | 'occupato' | 'prenotato' | 'arrivato' | 'proposto' | 'selezionato' | 'inattivo';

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
  /** Abilita il trascinamento. */
  modifica?: boolean;
  /** Tavoli che non si possono toccare (es. occupati). */
  disabilitati?: ReadonlySet<Id>;
  onTocca?: (id: Id) => void;
  onSposta?: (spostamenti: Spostamento[]) => void;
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
}

function puntoSvg(svg: SVGSVGElement, e: PointerEvent): { x: number; y: number } {
  const m = svg.getScreenCTM();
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
}

// Schienale visto dall'alto, con lo schienale in alto (lontano dal tavolo).
// Con i braccioli scende lungo i fianchi della seduta; senza braccioli è solo un arco corto.
const R = RAGGIO_SEDIA;
const SCHIENALE_CON_BRACCIOLI = `M ${-R} ${R * 0.75} L ${-R} 1 A ${R} ${R} 0 0 1 ${R} 1 L ${R} ${R * 0.75}`;
const SCHIENALE_SENZA_BRACCIOLI = `M ${-R * 0.82} ${-R * 0.45} A ${R} ${R} 0 0 1 ${R * 0.82} ${-R * 0.45}`;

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
};

export function Piantina(p: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [trascina, setTrascina] = useState<Trascinamento | null>(null);

  const standardDi = new Map<Id, Unione>();
  for (const u of p.unioni) if (u.tipo === 'standard') for (const id of u.tavoliIds) standardDi.set(id, u);

  const stato = (t: Tavolo): StatoTavolo => p.stati?.get(t.id) ?? (t.attivo ? 'libero' : 'inattivo');
  const pos = (t: Tavolo) =>
    trascina?.ids.includes(t.id) ? { ...t, x: t.x + trascina.dx, y: t.y + trascina.dy } : t;

  // Tavoli uniti per una prenotazione: un rettangolo unico che copre i tavoli e lo spazio tra loro,
  // solo se in mezzo non c'è un altro tavolo (altrimenti restano tavoli separati con il loro nome).
  const gruppi = (p.gruppi ?? []).filter((g) => {
    const membri = p.tavoli.filter((t) => g.ids.includes(t.id));
    if (membri.length < 2) return false;
    const r = contorno(membri.map((t) => ingombro(t)));
    return !p.tavoli.some((t) => !g.ids.includes(t.id) && siToccano(ingombro(t), r));
  });
  const inGruppo = new Set(gruppi.flatMap((g) => g.ids));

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
    icone.set(chiave, { r: contorno(membri.map((t) => ingombro(pos(t)))), n: (prima?.n ?? 0) + n });
  }
  const conSeggiolone = new Set([...icone.keys()].flatMap((k) => k.split('|')));

  // Lo stato del trascinamento sta anche in un ref: gli eventi del puntatore possono arrivare
  // più velocemente dei render.
  const corrente = useRef<Trascinamento | null>(null);
  const aggiorna = (t: Trascinamento | null) => {
    corrente.current = t;
    setTrascina(t);
  };

  function inizia(e: PointerEvent, t: Tavolo) {
    if (!p.modifica || !svgRef.current || e.button > 0) return;
    e.preventDefault();
    const u = standardDi.get(t.id);
    const ids = u ? u.tavoliIds.filter((id) => p.tavoli.some((x) => x.id === id)) : [t.id];
    try {
      svgRef.current.setPointerCapture(e.pointerId);
    } catch {
      // Puntatore non catturabile: il trascinamento funziona lo stesso finché resta sulla piantina.
    }
    aggiorna({ toccato: t.id, ids, pointerId: e.pointerId, inizio: puntoSvg(svgRef.current, e), dx: 0, dy: 0, mosso: false });
  }

  function muovi(e: PointerEvent) {
    const t = corrente.current;
    if (!t || e.pointerId !== t.pointerId || !svgRef.current) return;
    const q = puntoSvg(svgRef.current, e);
    // Lo spostamento resta dentro la sala, uguale per tutti i tavoli trascinati (un doppio non si deforma).
    const mossi = p.tavoli.filter((x) => t.ids.includes(x.id));
    const limita = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
    const dx = limita(
      aggancia(q.x - t.inizio.x),
      -Math.min(...mossi.map((x) => x.x)),
      Math.min(...mossi.map((x) => p.sala.larghezza - x.larghezza - x.x)),
    );
    const dy = limita(
      aggancia(q.y - t.inizio.y),
      -Math.min(...mossi.map((x) => x.y)),
      Math.min(...mossi.map((x) => p.sala.altezza - x.altezza - x.y)),
    );
    const mosso = t.mosso || Math.hypot(q.x - t.inizio.x, q.y - t.inizio.y) > 6;
    if (dx !== t.dx || dy !== t.dy || mosso !== t.mosso) aggiorna({ ...t, dx, dy, mosso });
  }

  function termina(e: PointerEvent) {
    const t = corrente.current;
    if (!t || e.pointerId !== t.pointerId) return;
    aggiorna(null);
    if (t.mosso && (t.dx !== 0 || t.dy !== 0)) {
      p.onSposta?.(
        p.tavoli.filter((x) => t.ids.includes(x.id)).map((x) => ({ id: x.id, x: x.x + t.dx, y: x.y + t.dy })),
      );
    } else if (!t.mosso) {
      p.onTocca?.(t.toccato);
    }
  }

  function tocca(id: Id) {
    if (p.modifica || p.disabilitati?.has(id)) return;
    p.onTocca?.(id);
  }

  const vb = `${-MARGINE} ${-MARGINE} ${p.sala.larghezza + 2 * MARGINE} ${p.sala.altezza + 2 * MARGINE}`;

  return (
    <svg
      ref={svgRef}
      class={`piantina${p.modifica ? ' piantina--modifica' : ''}`}
      viewBox={vb}
      role="group"
      aria-label={p.etichetta}
      onPointerMove={muovi}
      onPointerUp={termina}
      onPointerCancel={() => aggiorna(null)}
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

      {/* Contorno dei doppi interi */}
      {doppiInteri.map((u) => {
        const r = contorno(p.tavoli.filter((t) => u.tavoliIds.includes(t.id)).map((t) => ingombro(pos(t))));
        return (
          <rect
            key={u.id}
            class="piantina__doppio"
            x={r.x - 4}
            y={r.y - 4}
            width={r.larghezza + 8}
            height={r.altezza + 8}
            rx={10}
          />
        );
      })}

      {p.tavoli.map((t0) => {
        const t = pos(t0);
        const st = stato(t0);
        const cx = t.x + t.larghezza / 2;
        const cy = t.y + t.altezza / 2;
        const disab = p.disabilitati?.has(t.id) ?? false;
        const nascondiNome = inDoppioIntero.has(t.id) || inGruppo.has(t.id);
        const u = standardDi.get(t.id);
        const nomeLeggibile = u && nascondiNome ? `${u.nome} (${t.nome})` : t.nome;
        return (
          <g
            key={t.id}
            data-tavolo={t.id}
            class={`piantina__tavolo tavolo--${st}${disab ? ' tavolo--disabilitato' : ''}${p.trascinabili?.has(t.id) ? ' piantina__tavolo--trascinabile' : ''}`}
            role="button"
            tabIndex={disab ? -1 : 0}
            aria-disabled={disab || undefined}
            aria-pressed={st === 'selezionato'}
            aria-label={`Tavolo ${nomeLeggibile}, ${t.postiIdeali === t.postiMax ? t.postiMax : `${t.postiIdeali}–${t.postiMax}`} posti, ${NOMI_STATO[st]}${p.note?.get(t.id) ? `, ${p.note.get(t.id)}` : ''}${conSeggiolone.has(t.id) ? ', con seggiolone' : ''}`}
            onPointerDown={(e) => (p.modifica ? inizia(e, t0) : p.onPremi?.(t.id, e))}
            onClick={() => tocca(t.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (p.modifica) p.onTocca?.(t.id);
                else tocca(t.id);
              }
            }}
          >
            <g transform={`translate(${t.x} ${t.y}) rotate(${t.rotazione} ${t.larghezza / 2} ${t.altezza / 2})`}>
              {sedie(t).map((s, i) => (
                // Sedia bistrot vista dall'alto: seduta tonda e schienale ad arco sul lato lontano dal tavolo.
                <g
                  key={i}
                  class={`piantina__sedia piantina__sedia--${s.colore ?? 'neutra'}${s.aggiuntiva ? ' piantina__sedia--aggiuntiva' : ''}`}
                  transform={`translate(${s.cx} ${s.cy}) rotate(${ANGOLO_LATO[s.lato]})`}
                >
                  <circle class="piantina__seduta" r={RAGGIO_SEDIA - 3.5} cy={1.5} />
                  <path
                    class="piantina__schienale"
                    d={s.braccioli ? SCHIENALE_CON_BRACCIOLI : SCHIENALE_SENZA_BRACCIOLI}
                  />
                </g>
              ))}
              <rect class="piantina__piano" width={t.larghezza} height={t.altezza} rx={8} />
            </g>
            {!nascondiNome && (
              <text class="piantina__nome" x={cx} y={p.note?.get(t.id) ? cy - 6 : cy}>
                {t.nome}
              </text>
            )}
            {!nascondiNome && p.note?.get(t.id) && (
              <text class="piantina__nota" x={cx} y={cy + 16}>
                {p.note.get(t.id)}
              </text>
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
          <g key={`n-${u.id}`} class="piantina__etichetta-doppio" aria-hidden="true">
            <text class="piantina__nome" x={r.x + r.larghezza / 2} y={r.y + r.altezza / 2 - (nota ? 6 : 0)}>
              {u.nome}
            </text>
            {nota && (
              <text class="piantina__nota" x={r.x + r.larghezza / 2} y={r.y + r.altezza / 2 + 16}>
                {nota}
              </text>
            )}
          </g>
        );
      })}

      {/* Tavoli uniti: un tavolo solo, con il nome della combinazione e della prenotazione */}
      {gruppi.map((g) => {
        const membri = p.tavoli.filter((t) => g.ids.includes(t.id));
        const r = contorno(membri.map((t) => ingombro(pos(t))));
        const cx = r.x + r.larghezza / 2;
        const cy = r.y + r.altezza / 2;
        return (
          <g key={`g-${g.ids.join('|')}`} class={`piantina__unione tavolo--${stato(membri[0]!)}`} aria-hidden="true">
            <rect class="piantina__piano" x={r.x} y={r.y} width={r.larghezza} height={r.altezza} rx={8} />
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

      {/* Seggioloni: icona nell'angolo in alto a destra del tavolo */}
      {[...icone].map(([chiave, { r, n }]) => (
        <IconaSeggiolone key={`s-${chiave}`} x={r.x + r.larghezza - LATO_ICONA + 6} y={r.y - 6} n={n} />
      ))}
    </svg>
  );
}

const LATO_ICONA = 34;

/** Pavimento con le pareti dritte e il lato in alto a semicerchio. */
function pavimentoArco(l: number, h: number): string {
  const r = l / 2;
  return `M 0 ${h} L 0 ${r} A ${r} ${r} 0 0 1 ${l} ${r} L ${l} ${h} Z`;
}

/** Due rettangoli si sovrappongono (anche di poco). */
function siToccano(a: Rettangolo, b: Rettangolo): boolean {
  return a.x < b.x + b.larghezza && b.x < a.x + a.larghezza && a.y < b.y + b.altezza && b.y < a.y + a.altezza;
}

/** Seggiolone visto di lato, dentro un tondino: indica che al tavolo c'è un bambino. */
function IconaSeggiolone({ x, y, n }: { x: number; y: number; n: number }) {
  const m = LATO_ICONA / 2;
  return (
    <g class="piantina__seggiolone" transform={`translate(${x} ${y})`} aria-hidden="true">
      <circle cx={m} cy={m} r={m} />
      <path transform="scale(1.31)" d="M9 6 V14 H18 M14 10.5 H20 M10 14 L7.5 21 M17 14 L19.5 21 M8.6 18 H18.4" />
      {n > 1 && (
        <text x={LATO_ICONA + 3} y={m}>
          {n}
        </text>
      )}
    </g>
  );
}

const VOCI_LEGENDA: { stato: StatoTavolo; testo: string }[] = [
  { stato: 'libero', testo: 'Libero' },
  { stato: 'occupato', testo: 'Occupato' },
  { stato: 'prenotato', testo: 'Prenotato' },
  { stato: 'arrivato', testo: 'Arrivati' },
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

/** Riquadro scorrevole con i comandi di zoom attorno a una piantina. */
export function ContenitorePiantina({ children }: { children: ComponentChildren }) {
  const [zoom, setZoom] = useState(1);
  return (
    <div class="contenitore-piantina">
      <div class="contenitore-piantina__zoom">
        <button type="button" aria-label="Riduci" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>
          −
        </button>
        <button type="button" aria-label="Ingrandisci" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))}>
          +
        </button>
      </div>
      <div class="contenitore-piantina__area" style={{ '--zoom': String(zoom) }} data-zoom={zoom > 1 ? 'si' : 'no'}>
        {children}
      </div>
    </div>
  );
}
