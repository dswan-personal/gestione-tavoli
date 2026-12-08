// Icone del design system "23 Pizzeria" (artefatto "23 Pizzeria — Icone"): tratto 1,75 su griglia da 24,
// angoli arrotondati come il font Outfit. Generato dalle forme SVG dell'artefatto: nessuna libreria esterna.
// Scelte già fatte lì: Serata = forno acceso, Banco pizza = pala, Menu fisso = piatto e posate, sedute dall'alto.
// "f" = forma piena (puntini), le altre sono solo contorno.

export type NomeIcona = 'serata' | 'prenotazioni' | 'calendario' | 'tavoli' | 'statistiche' | 'impostazioni' | 'nuova' | 'modifica' | 'zoomMeno' | 'zoomPiu' | 'intero' | 'indietro' | 'avanti' | 'oggi' | 'cerca' | 'arrivato' | 'attesa' | 'ritardo' | 'assente' | 'persone' | 'seggiolone' | 'compleanno' | 'glutine' | 'bloccato' | 'menufisso' | 'giropizza' | 'turno' | 'sediaBraccioli' | 'sedia' | 'sgabello' | 'tavoloni' | 'ingresso' | 'bagni' | 'cucina' | 'bar' | 'bancoPizza' | 'scale' | 'annulla';

type Forma = ['path' | 'rect' | 'circle' | 'ellipse', Record<string, string>];

export const FORME_ICONE: Record<NomeIcona, Forma[]> = {
  "serata": [
    [
      "path",
      {
        "d": "M3 19.5h18M5 19.5v-5.3a7 7 0 0 1 14 0v5.3"
      }
    ],
    [
      "path",
      {
        "d": "M12 19.5c-2.6 0-3.9-1.9-3.4-4 .3-1.3 1.2-2 1.6-3.1.6 1 .6 1.8 1.2 2.1.2-2 1-3.6 2.4-4.8-.2 2 1.9 3.1 1.9 5.6a3.6 3.6 0 0 1-3.7 4.2Z"
      }
    ]
  ],
  "prenotazioni": [
    [
      "rect",
      {
        "x": "4.5",
        "y": "3",
        "width": "15",
        "height": "18",
        "rx": "2.2"
      }
    ],
    [
      "path",
      {
        "d": "M8 7.5h8M8 12.2h8M8 16.8h5"
      }
    ]
  ],
  "calendario": [
    [
      "rect",
      {
        "x": "3.5",
        "y": "5",
        "width": "17",
        "height": "15.5",
        "rx": "2.2"
      }
    ],
    [
      "path",
      {
        "d": "M3.5 10h17M8 3v4M16 3v4"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "8",
        "cy": "13.8",
        "r": "1"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "12",
        "cy": "13.8",
        "r": "1"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "16",
        "cy": "13.8",
        "r": "1"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "8",
        "cy": "17.3",
        "r": "1"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "12",
        "cy": "17.3",
        "r": "1"
      }
    ]
  ],
  "tavoli": [
    [
      "rect",
      {
        "x": "7",
        "y": "7",
        "width": "10",
        "height": "10",
        "rx": "2"
      }
    ],
    [
      "path",
      {
        "d": "M10 3.6h4M10 20.4h4M3.6 10v4M20.4 10v4"
      }
    ]
  ],
  "statistiche": [
    [
      "path",
      {
        "d": "M3.5 20.5h17"
      }
    ],
    [
      "rect",
      {
        "x": "5",
        "y": "12",
        "width": "3",
        "height": "5.5",
        "rx": "1"
      }
    ],
    [
      "rect",
      {
        "x": "10.5",
        "y": "5",
        "width": "3",
        "height": "12.5",
        "rx": "1"
      }
    ],
    [
      "rect",
      {
        "x": "16",
        "y": "9",
        "width": "3",
        "height": "8.5",
        "rx": "1"
      }
    ]
  ],
  "impostazioni": [
    [
      "path",
      {
        "d": "M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20"
      }
    ],
    [
      "circle",
      {
        "cx": "15",
        "cy": "7",
        "r": "2.3"
      }
    ],
    [
      "circle",
      {
        "cx": "9",
        "cy": "17",
        "r": "2.3"
      }
    ]
  ],
  "nuova": [
    [
      "rect",
      {
        "x": "3.5",
        "y": "3",
        "width": "13",
        "height": "18",
        "rx": "2.2"
      }
    ],
    [
      "path",
      {
        "d": "M7 7.5h6M7 11.5h4M19 14v6.5M15.75 17.25h6.5"
      }
    ]
  ],
  "modifica": [
    [
      "path",
      {
        "d": "M3.5 20.5h7"
      }
    ],
    [
      "path",
      {
        "d": "M5 19l.8-3.6L15.4 5.8a2.1 2.1 0 0 1 3 3L8.6 18.2 5 19Z"
      }
    ],
    [
      "path",
      {
        "d": "M13.6 7.6l2.9 2.9"
      }
    ]
  ],
  "zoomMeno": [
    [
      "circle",
      {
        "cx": "10.5",
        "cy": "10.5",
        "r": "6.5"
      }
    ],
    [
      "path",
      {
        "d": "M15.3 15.3l5 5M7.6 10.5h5.8"
      }
    ]
  ],
  "zoomPiu": [
    [
      "circle",
      {
        "cx": "10.5",
        "cy": "10.5",
        "r": "6.5"
      }
    ],
    [
      "path",
      {
        "d": "M15.3 15.3l5 5M7.6 10.5h5.8M10.5 7.6v5.8"
      }
    ]
  ],
  "intero": [
    [
      "path",
      {
        "d": "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"
      }
    ]
  ],
  "indietro": [
    [
      "path",
      {
        "d": "M14.5 5.5 8 12l6.5 6.5"
      }
    ]
  ],
  "avanti": [
    [
      "path",
      {
        "d": "M9.5 5.5 16 12l-6.5 6.5"
      }
    ]
  ],
  "oggi": [
    [
      "rect",
      {
        "x": "3.5",
        "y": "5",
        "width": "17",
        "height": "15.5",
        "rx": "2.2"
      }
    ],
    [
      "path",
      {
        "d": "M3.5 10h17M8 3v4M16 3v4"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "12",
        "cy": "15.2",
        "r": "2.3"
      }
    ]
  ],
  "cerca": [
    [
      "circle",
      {
        "cx": "10.5",
        "cy": "10.5",
        "r": "6.5"
      }
    ],
    [
      "path",
      {
        "d": "M15.3 15.3l5 5"
      }
    ]
  ],
  "arrivato": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "8.5"
      }
    ],
    [
      "path",
      {
        "d": "M8.2 12.4l2.6 2.6 5-5.4"
      }
    ]
  ],
  "attesa": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "8.5"
      }
    ],
    [
      "path",
      {
        "d": "M12 7.5V12l3 2"
      }
    ]
  ],
  "ritardo": [
    [
      "path",
      {
        "d": "M18.4 12.9A7.5 7.5 0 1 1 11 5.5"
      }
    ],
    [
      "path",
      {
        "d": "M11 9v3.8l2.6 1.6M18.5 3.5v4.2"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "18.5",
        "cy": "10.2",
        "r": "1.05"
      }
    ]
  ],
  "assente": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "8.5"
      }
    ],
    [
      "path",
      {
        "d": "M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6"
      }
    ]
  ],
  "persone": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "7.8",
        "r": "3.6"
      }
    ],
    [
      "path",
      {
        "d": "M5 20.3a7 7 0 0 1 14 0"
      }
    ]
  ],
  "seggiolone": [
    [
      "path",
      {
        "d": "M7.5 3.5h9M8 3.5l1 8h6l1-8M6.5 11.5h11M9.3 11.5 7.5 20.5M14.7 11.5l1.8 9M8.4 16.5h7.2"
      }
    ]
  ],
  "compleanno": [
    [
      "path",
      {
        "d": "M3.5 20.5h17M5 20.5v-7h14v7M5 16.6c2.3 1.4 4.7 1.4 7 0s4.7-1.4 7 0M12 13.5V9.5"
      }
    ],
    [
      "path",
      {
        "d": "M12 3.8c1 1.2 1 2.3 0 3.1-1-.8-1-1.9 0-3.1Z"
      }
    ]
  ],
  "glutine": [
    [
      "path",
      {
        "d": "M12 21V4.2M12 8.6 9.2 6.2M12 8.6l2.8-2.4M12 12.4 9.2 10M12 12.4l2.8-2.4M12 16.2l-2.8-2.4M12 16.2l2.8-2.4"
      }
    ],
    [
      "path",
      {
        "d": "M4.2 4.2l15.6 15.6"
      }
    ]
  ],
  "bloccato": [
    [
      "circle",
      {
        "cx": "9.5",
        "cy": "7.6",
        "r": "3.4"
      }
    ],
    [
      "path",
      {
        "d": "M3.2 19.8a6.4 6.4 0 0 1 9.6-5.5"
      }
    ],
    [
      "circle",
      {
        "cx": "17",
        "cy": "17",
        "r": "4.3"
      }
    ],
    [
      "path",
      {
        "d": "M14 20l6-6"
      }
    ]
  ],
  "menufisso": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "5.6"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "3"
      }
    ],
    [
      "path",
      {
        "d": "M3 4.5v3.2a1.4 1.4 0 0 0 2.8 0V4.5M4.4 4.5v15M21 19.5v-15c-1.4.5-2.2 2.2-2.2 4.4v2.6H21"
      }
    ]
  ],
  "giropizza": [
    [
      "path",
      {
        "d": "M19.4 12a7.4 7.4 0 1 1-2.2-5.25"
      }
    ],
    [
      "path",
      {
        "d": "M19.6 3.4v3.6H16"
      }
    ],
    [
      "path",
      {
        "d": "M12 15.8 9.3 9.9a6.6 6.6 0 0 1 5.4 0L12 15.8Z"
      }
    ],
    [
      "path",
      {
        "d": "M9.9 11.2a5 5 0 0 1 4.2 0"
      }
    ]
  ],
  "turno": [
    [
      "path",
      {
        "d": "M4.2 10A8 8 0 0 1 18 6.2M18.3 3v3.5h-3.5M19.8 14A8 8 0 0 1 6 17.8M5.7 21v-3.5h3.5"
      }
    ]
  ],
  "sediaBraccioli": [
    [
      "rect",
      {
        "x": "7",
        "y": "9",
        "width": "10",
        "height": "9.5",
        "rx": "2.8"
      }
    ],
    [
      "path",
      {
        "d": "M4.5 18.5V10a7.5 7.5 0 0 1 15 0v8.5"
      }
    ]
  ],
  "sedia": [
    [
      "rect",
      {
        "x": "7",
        "y": "9",
        "width": "10",
        "height": "9.5",
        "rx": "2.8"
      }
    ],
    [
      "path",
      {
        "d": "M6.5 5.8a8 8 0 0 1 11 0"
      }
    ]
  ],
  "sgabello": [
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "7"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "12",
        "r": "3"
      }
    ]
  ],
  "tavoloni": [
    [
      "rect",
      {
        "x": "3",
        "y": "9",
        "width": "18",
        "height": "6",
        "rx": "1.6"
      }
    ],
    [
      "path",
      {
        "d": "M5.8 5.6h2.8M10.6 5.6h2.8M15.4 5.6h2.8M5.8 18.4h2.8M10.6 18.4h2.8M15.4 18.4h2.8"
      }
    ]
  ],
  "ingresso": [
    [
      "path",
      {
        "d": "M14 4h3.8A2.2 2.2 0 0 1 20 6.2v11.6a2.2 2.2 0 0 1-2.2 2.2H14M3.5 12h10.5M10.2 8.2 14 12l-3.8 3.8"
      }
    ]
  ],
  "bagni": [
    [
      "circle",
      {
        "cx": "6.8",
        "cy": "4.6",
        "r": "1.7"
      }
    ],
    [
      "path",
      {
        "d": "M4.6 8.4h4.4v5.8H8V20H5.6v-5.8h-1Z"
      }
    ],
    [
      "path",
      {
        "d": "M12 3v18"
      }
    ],
    [
      "circle",
      {
        "cx": "17.2",
        "cy": "4.6",
        "r": "1.7"
      }
    ],
    [
      "path",
      {
        "d": "M17.2 8.4 14.3 15.2h5.8ZM16.1 15.2V20M18.3 15.2V20"
      }
    ]
  ],
  "cucina": [
    [
      "path",
      {
        "d": "M7 14.4v5.6h10v-5.6"
      }
    ],
    [
      "path",
      {
        "d": "M7 14.4a3.4 3.4 0 0 1-.6-6.7 4.2 4.2 0 0 1 5.6-3.3 4.2 4.2 0 0 1 5.6 3.3 3.4 3.4 0 0 1-.6 6.7Z"
      }
    ],
    [
      "path",
      {
        "d": "M7 17.2h10"
      }
    ]
  ],
  "bar": [
    [
      "path",
      {
        "d": "M7 3.5h10l-.9 5.3a4.1 4.1 0 0 1-8.2 0L7 3.5ZM7.4 6.5h9.2M12 12.9v7.6M8.6 20.5h6.8"
      }
    ]
  ],
  "bancoPizza": [
    [
      "path",
      {
        "d": "M12 15.5v5.5"
      }
    ],
    [
      "rect",
      {
        "x": "4.5",
        "y": "3",
        "width": "15",
        "height": "12.5",
        "rx": "3.2"
      }
    ],
    [
      "circle",
      {
        "cx": "12",
        "cy": "9.25",
        "r": "3.6"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "11",
        "cy": "8.4",
        "r": ".8"
      }
    ],
    [
      "circle",
      {
        "class": "f",
        "cx": "13.2",
        "cy": "10.2",
        "r": ".8"
      }
    ]
  ],
  "scale": [
    [
      "path",
      {
        "d": "M3.5 20h4.3v-4h4.2v-4h4.2V8h4.3"
      }
    ]
  ],
  "annulla": [
    [
      "path",
      {
        "d": "M9 14.5 4.5 10 9 5.5"
      }
    ],
    [
      "path",
      {
        "d": "M4.5 10h10a5 5 0 0 1 0 10H11"
      }
    ]
  ]
};
