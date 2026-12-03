# Design system – Gestionale tavoli

Regole grafiche dell'app, raccolte dalle indicazioni del titolare. Valgono per ogni pagina nuova e per ogni
modifica alla grafica. I valori precisi stanno in `src/styles/variabili.css`: qui si spiega il perché.

## Principi

- **Moderna ed elegante, come il locale.** La pizzeria ha uno stile curato: l'app deve sembrare uno strumento
  di lavoro sobrio, non un gioco.
- **Pochi colori.** Base neutra e un accento neutro (crema sul tema scuro, quasi nero sul chiaro). Il colore
  si usa solo quando comunica qualcosa (stato di un tavolo, ritardo, errore), mai per decorare.
- **Niente decorazioni inutili:** niente rettangoli colorati di riempimento, bagliori, ombre colorate,
  sfumature, emoji, puntini decorativi.
- **La piantina deve somigliare alla sala vera**, così i camerieri la riconoscono a colpo d'occhio.
- **Si usa di sera, in fretta, su tablet e telefono:** testi leggibili e pulsanti grandi.

## Riferimenti

- **Foto della sala principale** (fonte principale): volte in mattoni, pareti crema, divanetti beige,
  tavoli in rovere, sedie bistrot nere e verde salvia.
- **Social della pizzeria:** sfondo nero, carattere Poppins, accento rosso mattone.
- **Reference Dribbble "EMBER – Restaurant Service Dashboard":** da qui vengono la base scura e calda,
  le etichette piccole in maiuscolo e i tavoli con lo stato indicato dal contorno. Il titolare la trova
  "troppo a gioco": prenderne la struttura, non gli effetti.

## Colori

| Ruolo | Da dove viene | Uso |
| --- | --- | --- |
| Sfondo scuro `#141210` | nero dei social | tema scuro, per la sala la sera |
| Sfondo chiaro `#f4efe8` | crema delle pareti | tema chiaro, di giorno |
| Accento neutro: crema `#ece3d6` (scuro), quasi nero `#1e1a16` (chiaro) | crema delle pareti, bianco e nero dei social | azione principale, selezione, pagina attiva. Uno per schermata. |
| Verde salvia | sedie verdi | tavolo con i clienti arrivati, conferme |
| Rovere / ocra | tavoli in legno | tavolo libero (riempimento), tavolo prenotato (contorno) |
| Rosso smorzato | — | errori, tavolo occupato nella scelta |
| Beige | divanetti | divanetti nella piantina |

- **Il rosso è solo per errori ed eliminazioni.** Il titolare ha bocciato il terracotta come colore principale:
  era troppo simile al rosso degli errori e "Salva" sembrava un'azione pericolosa.
- Gli stati usano un **fondo tenue + contorno colorato**, mai blocchi di colore pieno.
- Testo secondario grigio caldo, mai grigio freddo.
- Ogni colore deve funzionare in tutti e due i temi (scuro e chiaro). Se ne serve uno nuovo, va aggiunto
  in `variabili.css` per entrambi.

## Caratteri

- **Poppins**, lo stesso dei social, salvato nel progetto (`src/assets/fonts`, licenza OFL) così funziona offline.
- Pesi leggeri: 300 per i numeri grandi, 400 per il testo, 500 per i titoli e il testo in evidenza.
  Niente grassetto pesante.
- **Etichette** di sezioni e contatori: piccole, in MAIUSCOLO, con le lettere un po' spaziate.
- Titoli di pagina sobri (400), non troppo grandi.
- Numeri (orari, contatori, tavoli) con cifre a larghezza fissa dove si allineano.

## Componenti

- **Contatori** (pagina Serata): etichetta sopra, numero grande e sottile sotto.
- **Conferme:** mai le finestre del browser (`confirm()`), che alcuni browser bloccano senza mostrarle: si usa
  `PulsanteConferma`, che fa comparire la domanda nella pagina.
- **Pulsanti:** alti almeno 48 px. Un solo pulsante principale (accento neutro) per schermata, gli altri neutri.
- **Schede e liste:** bordi sottili e angoli poco arrotondati (6–10 px). Niente ombre.
- **Avvisi:** contorno e testo colorati su fondo tenue.
- **Testi:** in italiano, brevi e concreti.

## Piantina

- **Misure in centimetri**, il più possibile vicine alla sala vera. Le distanze sono ancora approssimative:
  quando il titolare dà le misure vere, si aggiornano.
- **Tutti i tavoli hanno la stessa misura** (70×70 cm): quelli centrali non devono sembrare più piccoli di
  quelli a muro.
- **Spazio tra i tavoli** come in sala: la piantina non deve sembrare affollata.
- **Divanetti:** lungo i muri, interrotti solo dalle colonne; seduta beige e schienale contro il muro.
  I tavoli a muro stanno un po' sopra il divanetto, come in sala. Nessun cuscino o rettangolo colorato.
- **Colonne:** quelle dei due lati sono alla stessa altezza (per esempio quella del 16 è di fronte a quella del 5)
  e sporgono dal muro fino a circa metà dei tavoli a muro.
- **Forma della sala** come quella vera: la saletta ha le pareti dritte e il fondo ad arco (forma `arco`).
- **Niente piante** né altri oggetti decorativi: il titolare le ha bocciate.
- **Sedie:** sedie bistrot viste dall'alto (seduta tonda e schienale ad arco verso l'esterno), del loro colore
  vero: nere ai tavoli 7, 8, 9, 10 e in saletta, verdi ai tavoli a muro e al 6. Le sedie con i braccioli hanno lo
  schienale che scende lungo i fianchi, quelle senza braccioli solo un arco corto. Le sedie che si aggiungono solo
  quando serve sono tratteggiate.
- **I dati della sala vengono dal titolare** (numero e posizione di sedie, colonne, divanetti): se le foto non
  bastano a capire un dettaglio, chiedere prima di disegnarlo.
- **Tavoli uniti per una prenotazione** (es. 10 + 9 + 8 per 8 persone): si disegnano come un tavolo solo,
  lungo quanto i tavoli uniti, con il nome della combinazione e della prenotazione. Altrimenti la piantina
  non fa capire niente (richiesta del titolare).
- **Seggiolone:** un'icona piccola e neutra (tondino con la seggiola) sull'angolo del tavolo dove c'è il bambino.
- **Stato del tavolo:** si legge dal contorno e da un fondo tenue (vedi Colori). Il tavolo scelto ha il
  contorno spesso del colore d'accento (crema / quasi nero).

## Da evitare

- Colori o oggetti aggiunti "per abbellire" (per esempio i cuscini colorati sui divanetti e le piante, già tolti).
- Effetti da videogioco: bagliori, neon, animazioni vistose.
- Più di un accento per schermata, più di 2–3 colori di stato visibili insieme.
- Testi grigi su grigio poco leggibili, pulsanti piccoli.
