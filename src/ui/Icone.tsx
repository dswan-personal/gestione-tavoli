// Icone disegnate a mano in SVG (nessuna libreria esterna, funzionano offline).

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.8,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true,
} as const;

export const IconaSerata = () => (
  <svg {...base}>
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
  </svg>
);

export const IconaPrenotazioni = () => (
  <svg {...base}>
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
    <path d="M8 3v4M16 3v4M3.5 10h17M8 14h3M8 17h6" />
  </svg>
);

export const IconaTavoli = () => (
  <svg {...base}>
    <rect x="7" y="7" width="10" height="10" rx="1.5" />
    <path d="M10 4h4M10 20h4M4 10v4M20 10v4" />
  </svg>
);

export const IconaStatistiche = () => (
  <svg {...base}>
    <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />
  </svg>
);

export const IconaImpostazioni = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M21.5 12h-3M5.5 12h-3M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1M18.7 18.7l-2.1-2.1M7.4 7.4 5.3 5.3" />
  </svg>
);

export const IconaCalendario = () => (
  <svg {...base}>
    <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
    <path d="M8 3v4M16 3v4M3.5 10h17" />
    <path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01" stroke-width="2.6" />
  </svg>
);
