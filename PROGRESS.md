# PROGRESS – App prenotazioni pizzeria

Da leggere all'inizio di ogni sessione. Aggiornare alla fine di ogni fase.

## Stato delle fasi

| Fase | Contenuto | Stato |
|---|---|---|
| 1 | Struttura e dati | ✅ completata (2026-12-01) |
| 2 | Tavoli (piantina modificabile) e prenotazioni con suggerimento | ✅ completata (2026-12-01) |
| 3 | Vista serata | ✅ completata (2026-12-01) |
| 4 | Statistiche, calendario e backup | ✅ completata (2026-12-01) |
| 5 | Rifinitura UI | ⏳ |
| 6 | Offline (PWA), pubblicazione su GitHub Pages, revisione di sicurezza | ✅ completata (2026-12-06) |

## Stack

- Vite 8 + TypeScript 7 + Preact 11. CSS scritto a mano con variabili (`src/styles/`).
- Dati: IndexedDB tramite `idb`. Test: Vitest + `fake-indexeddb`.
- `vite-plugin-pwa` (fase 6): manifest, icone e service worker per l'uso offline.
- Comandi: `npm run dev`, `npm test`, `npm run typecheck`, `npm run build`.

## Struttura

```
src/
  data/      tipi.ts (modello), schema.ts (versione schema), migrazioni.ts (+ test), datiIniziali.ts (sale),
             repository.ts (interfaccia Dati + implementazione IndexedDB), persistenza.ts, index.ts (getDati)
  logic/     date.ts (date, orari, turni, data nell'indirizzo), validazione.ts, piantina.ts (geometria, vicinanza),
             assegnazioneTavoli.ts (suggerimento tavoli), serata.ts (contatori, ritardi), backup.ts (formato e
             controllo dei backup), calendario.ts (mesi, periodi), statistiche.ts — tutti con test
  ui/        Icone, Piantina (SVG + trascinamento + zoom + legenda), SchedeSale, ModuloPrenotazione,
             giorno.ts (DatiGiorno, caricaGiorno, nomi degli stati), errori.ts
  pages/     Serata, Prenotazioni, Calendario, Tavoli, Statistiche, Impostazioni
  styles/    variabili.css (temi scuro/chiaro), globale.css, componenti.css, pagine.css
  Indirizzi: #/pagina oppure #/pagina/AAAA-MM-GG (serata e prenotazioni di un giorno).
```

## Fase 1 – cosa è stato fatto

- Progetto Vite + Preact + TS con controlli TypeScript severi.
- Modello dati (`src/data/tipi.ts`): Sala (con elementi fissi della piantina), Tavolo (tavolo fisico con posizione,
  posti massimi/ideali, sedute), Unione (standard/frequente), Prenotazione (con turno), Serata (turni della data),
  Impostazioni.
- Database IndexedDB con versione dello schema salvata sia come versione IndexedDB sia nel record `meta/schema`,
  e migrazioni in ordine (`src/data/migrazioni.ts`). La migrazione 1 crea la struttura e inserisce la sala principale.
- Repository (`src/data/repository.ts`): unico accesso ai dati, valida e normalizza prima di salvare
  (toglie spazi e campi facoltativi vuoti, rimuove `arrivatoAlle` se la prenotazione non è "arrivato").
- Richiesta di storage persistente all'avvio.
- Shell dell'app: navigazione laterale (orizzontale) o in basso (verticale/telefono), tema scuro/chiaro/sistema.
- 31 test (date e turni, validazione, dati iniziali, repository).

## Fase 2 – cosa è stato fatto

- Schema v2 (migrazione 2): sala sotterranea (senza piantina), `Tavolo.unibile` (centrali sì, a muro no),
  `Unione.divisibile` (6, 7 e 10+9 sì; 4 e 5 no), `Serata.salaSottoAperta`, `Impostazioni.sogliaGruppoGrande` (8),
  `Prenotazione.salaId` (sala scelta con tavolo da decidere).
- Schema v3 (migrazione 3): sedie dei tavoli d'angolo corrette (vedi sotto); aggiorna solo i tavoli con le sedute
  provvisorie della v1. Nota: migrazione 1 scrive le costanti di `datiIniziali.ts`, quindi un database nuovo
  nasce già con i valori aggiornati; le migrazioni 2 e 3 aggiungono/cambiano i campi solo se mancano o sono vecchi.
- Logica di assegnazione (`logic/assegnazioneTavoli.ts`), 30 test.
- Pagina Tavoli: piantina SVG con schede per sala, zoom, legenda; tocco = dettagli. Modalità modifica: trascina
  (aggancio a 5 cm, i tavoli uniti e attaccati si spostano insieme, anche le unioni frequenti — 2026-12-06), ruota, nome/posti/unibile, disattiva, elimina (solo se mai usato
  e fuori da unioni), aggiungi tavolo, unisci (frequente o doppio), dividi/elimina unione.
- Pagina Prenotazioni: data con giorno prima/dopo, doppio turno e orari della serata, sala sotterranea aperta,
  lista per turno; modulo con suggerimento (prima proposta scelta in automatico finché l'utente non sceglie),
  scelta sulla piantina (occupati non toccabili, un doppio libero si prende intero, ritoccando si toglie una metà),
  "assegna più tardi", controllo dei conflitti nello stesso turno, stato ed eliminazione in modifica.
- 61 test in totale.

### Regole del suggerimento (confermate dall'utente il 2026-12-01)
- Tavoli liberi = nessuna prenotazione "in attesa"/"arrivato" nello stesso turno su quel tavolo.
- Ordine: prima chi basta con i posti ideali (i massimi solo se non c'è altro) → meno posti sprecati →
  meno posti massimi in eccesso → non dividere un doppio intatto → unione frequente, doppio, singolo, unione libera →
  tavoli a muro prima dei centrali → ordine dei camerieri. Massimo 5 proposte.
- Tavoli a muro: mai divisi (4, 5), mai uniti in automatico (solo a mano dalla piantina).
- Tavoli centrali: si uniscono in automatico se vicini (≤ 75 cm) e in fila; si dividono (6, 7) solo come ripiego.
  Posti delle unioni libere: 2 per tavolo + 2 capotavola, +2 stringendo da 3 tavoli in su.
- Gruppi grandi (≥ soglia, 8): se la sala sotterranea è aperta vanno prima lì (finché non ha la piantina:
  "tavolo da decidere"); se è chiusa (di solito in settimana) si uniscono i centrali. I gruppi piccoli vanno
  di sotto solo se di sopra non c'è posto.
- Nomi: un doppio intero si chiama col suo numero; una metà con lo stesso nome del doppio diventa "6 (metà)".

## Fase 3 – cosa è stato fatto

- Pagina Serata (home): giorno con ‹ › e "Oggi", scelta del turno (in automatico quello in corso), contatori
  (persone attese, persone arrivate, tavoli da arrivare, tavoli liberi su totali come li contano i camerieri),
  liste "Da arrivare" (con ritardo oltre 15 minuti), "Arrivati", "Non presentati" con pulsanti Arrivati /
  Non presentati / Annulla / Modifica, telefono cliccabile.
- Piantina con stati prenotato (giallo) e arrivato (verde) e nome sul tavolo; sala sotterranea visibile solo se aperta.
  Tocco su un tavolo: scheda della prenotazione, oppure tavolo libero con "Clienti senza prenotazione"
  (stato arrivato, ora attuale) e "Prenota questo tavolo". Un doppio libero si evidenzia intero.
- Il repository imposta da solo `arrivatoAlle` quando lo stato diventa "arrivato".
- Avvisi: prenotazioni senza tavolo; backup mancante o più vecchio di 7 giorni (link alle impostazioni).

## Fase 4 – cosa è stato fatto

- Calendario (nuova voce di navigazione): mese da lunedì, persone e prenotazioni per giorno, segni "2 turni" e
  "sotto", oggi evidenziato; un tocco apre le prenotazioni di quel giorno.
- Statistiche: periodi Questo mese / Mese scorso / Ultimi 30 giorni / Quest'anno. Prenotazioni, persone, media,
  % non presentati (su arrivati + non presentati), cancellate escluse; barre per giorno della settimana,
  grandezza dei gruppi, orari (mezz'ore), serate più piene, tavoli più usati. Barre in HTML/CSS, nessuna libreria.
- Impostazioni: tema (applicato subito), turni predefiniti, soglia dei gruppi grandi, backup.
- Backup: file JSON `tavoli-backup-AAAA-MM-GG.json` con `app`, `versioneSchema`, `esportatoIl`, `dati`.
  Importazione: file ≤ 100 MB (alzato da 20 il 2026-12-06: ~5 MB l'anno, quindi ~20 anni), JSON valido, solo campi conosciuti (gli altri scartati), ogni record validato,
  sedute ed elementi della piantina compresi, niente duplicati, riferimenti coerenti, al massimo 10 errori mostrati.
  Riepilogo e conferma prima di sostituire; scrittura in un'unica transazione (se fallisce non cambia nulla);
  il repository ricontrolla tutto prima di scrivere. Dopo il ripristino l'app si ricarica.
- Si accetta solo un backup con la versione di schema attuale. **Quando si aumenta `VERSIONE_SCHEMA`, aggiungere in
  `controllaBackup` l'aggiornamento dei backup della versione precedente.**
- 84 test in totale.

## Decisioni prese

### Sala principale (dalla piantina disegnata a mano)
- Ingresso in alto, bar in alto a sinistra, passaggio verso la sala festa in alto a destra, banco pizza in fondo
  al centro, bagni in basso a sinistra, scale verso la sala sotterranea in basso a destra.
- Divanetti lungo entrambi i muri laterali, interrotti solo dalle colonne.
- Tutti i tavoli fisici sono uguali (70×70 cm, misura indicativa). Coordinate in cm approssimati, modificabili.
- Ordine dei camerieri, fila per fila dall'ingresso: destra 1→5, centro 10→6, sinistra 11→16.
- **Colonna centrale numerata dall'ingresso, ogni sera** (precisazione dell'utente, 2026-12-03): ogni tavolo che i
  camerieri vedono (singolo, doppio, tavoli attaccati o uniti per una prenotazione del turno) prende il numero
  successivo dal 10 in giù. Con 10 + 9 + 8 uniti quel tavolo è il "10", il 7 diventa il "9" e il 6 l'"8".
  Si mostra questo numero (mai "10 + 9 + 8") in liste, schede e piantina della serata; la pagina Tavoli mostra i
  nomi fisici. Logica: `numeriDelleFile` (src/logic/numerazione.ts), fila in `FILA_CENTRALE`.
- Tavoli doppi (due tavoli fisici, un solo numero): 4, 5, 6, 7 → unioni "standard". La seconda metà si chiama
  "4b", "5b", ecc. (si vede solo se il tavolo viene diviso; rinominabile). 6 e 7 si dividono raramente.
- 9 unito al 10 è un'unione "frequente", proposta per prima.

### Posti (massimi / ideali)
- 1, 3, 11, 13, 14, 16 (contro il muro, agli angoli o accanto a una colonna): 2 sedie + divanetto = 3 / 2.
- 2, 12, 15 (contro il muro, in mezzo): 1 sedia + divanetto = 2 / 2.
- 8, 9, 10 (centrali singoli): 3 / 3.
- 6, 7 e 10+9: 6 / 6 (spesso occupati da 4–5 persone).
- 4: 5 / 4 (la quinta sedia non c'è sempre). 5: 5 / 5 (la sedia c'è sempre).
- Unioni libere: 2 tavoli = 6; 3 tavoli = 8 di base (con i capotavola), fino a 10 stringendo.
  Regola indicativa: 2 posti per tavolo + 2 capotavola; per 3+ tavoli il massimo è +2. Da implementare nella fase 2.
- Il suggerimento userà prima i posti ideali e i massimi solo se non c'è un'alternativa comoda.
- Tavoli d'angolo (1, 3, 11, 13, 14, 16): divanetto sul lato del muro, niente sul lato della colonna (per l'11 il bar),
  una sedia su ciascuno degli altri due lati (indicazione dell'utente, 2026-12-01).
- Le sedute dei doppi a muro 4 e 5 sono ancora provvisorie (due sedie sul lato opposto al muro): da confermare.
  I tipi di sedie verranno definiti più avanti.

### Turni
- Turno unico per impostazione predefinita. Alcune serate hanno il doppio turno, e solo alcuni tavoli lo fanno.
- Orari modificabili: predefiniti nelle impostazioni (20:00 e 21:30), personalizzabili per ogni serata.
- Ogni prenotazione ha un turno (1 o 2), ricavato dall'orario. Un tavolo è occupato solo nel turno della sua prenotazione.
- Gli orari dopo mezzanotte contano come fine serata.

### UI (dalle reference Dribbble)
- Dalla prima reference: calendario mensile come pagina a sé (non la home) e contatori in alto
  (persone attese/arrivate, tavoli da arrivare, tavoli liberi).
- Dalla seconda: piantina 2D con tavoli e sedute disegnati, schede per le sale, colori per stato con legenda,
  tocco su un tavolo per i dettagli, modalità modifica con trascinamento/rotazione/unione, zoom.
- Stile proprio: tema scuro per la sala, tema chiaro, accento caldo, pulsanti ≥ 48px.

### Sedie e seggioloni (dati dell'utente, 2026-12-03)
- **Sedie in tutto il locale (dati dell'utente, ripetuti il 2026-12-03, da tenere sempre):** 21 nere con braccioli,
  15 verdi con braccioli, 48 verdi senza braccioli, di cui di solito 12–13 sopra (sala principale e saletta) e le
  altre nella sala tavoloni. Le sedie non spariscono: quando si uniscono i tavoli, quelle che non servono restano
  "fuori" e vanno contate.
- Correzione (schema v17): al 15 la sedia ha i braccioli; al 16 una con e una senza (quella di lato, verso la
  colonna). Senza braccioli di lato: 1, 3, 11, 13, 14, 16.
- 3 seggioloni. Una prenotazione deve poter essere "3+1": 3 persone + 1 seggiolone. **Il seggiolone conta come
  un posto** (confermato): un 3+1 occupa 4 posti, e non si possono usare più di 3 seggioloni nello stesso turno.
- Sedie nere standard (confermato): tavolo 7 → 6, tavolo 8 → 2, tavolo 9 → 2, tavolo 10 → 3, ogni tavolo della
  saletta → 2. Totale 21, quindi tutte le nere. Le verdi sono ai tavoli a muro.
- Quando si uniscono i tavoli si contano anche le sedie usate; nei tavoli grandi si cerca per quanto possibile
  di usare sedie dello stesso colore.
- Il tavolo 8 arriva a 3 persone al massimo (come 9 e 10).

### Saletta (dati dell'utente, 2026-12-03)
- Sala piccola subito a sinistra dell'ingresso. Forma (schizzo dell'utente): pareti dritte e il fondo ad arco,
  ingresso in basso, una colonna in basso a destra sotto il 18. Tavoli: 20 in fondo sotto l'arco, 19 a destra in
  alto, 18 a destra in basso, 21 a sinistra in basso girato. Schema v14: `forma: 'arco'`, tavoli spostati come
  nello schizzo solo se erano ancora nelle posizioni della v11.
- Tavoli 18, 19, 20, 21 (dalla foto: il 21 davanti a sinistra contro il muro, il 20 in fondo a sinistra, il 19 in
  mezzo, il 18 a destra davanti al camino), da 2, un po' più lunghi di quelli della sala principale (90×70 cm). Le due sedie nere con braccioli stanno
  sui **lati corti**, una di fronte all'altra (a sinistra e a destra del tavolo): correzione dell'utente.
  Posizioni sistemate dall'utente nell'app e copiate nei dati iniziali. In tutto 21 sedie nere con braccioli (test).
- Si possono unire solo tra di loro e solo come ultima spiaggia: nessuna unione automatica (`unibile: false`,
  nessuna unione salvata); si uniscono a mano con "Unisci altri tavoli". Gli sgabellini di 18, 19, 20 non sono
  disegnati (l'utente ha detto che si può).
- Schema v8: `Sala.forma` ('rettangolo' | 'ovale'); la migrazione 8 aggiunge la saletta (ordine 2, la sala
  sotterranea passa a 3) e i suoi tavoli (id `t-saletta-18`…). Schema v9 (sbagliato, corretto dalla v10): tavoli
  70×90 con le sedie sui lati lunghi. Schema v10: piano girato a 90×70 attorno al centro, sedie sui lati corti. Schema v11: il 21 è girato di 90°
  (sedie sopra e sotto), deciso dall'utente: va bene così. Ordine delle sale nelle proposte: sala principale,
  poi saletta, poi sala sotterranea (se aperta; i gruppi grandi lì per primi).
- L'utente aveva creato a mano i tavoli 17 e 18 nella sala sotterranea (prove): ora c'è un doppione del nome 18.

### Sala tavoloni (ex sala sotterranea; dati e foto dell'utente, 2026-12-03)
- Da ora si chiama **Sala tavoloni** (id interno sempre `sala-sotterranea`, campo `salaSottoAperta` invariato).
- 6 tavoli, numerati **41–46** dal 41 vicino alle scale, fila per fila dal basso, ogni fila da sinistra a destra
  (deciso dall'utente): in basso 41, 42; in mezzo il piccolo 43; in alto 44, il piccolo 45, 46. Grandi da 8
  (200×90), piccoli da 6 (130×90). Posti ideali = massimi (scelta dell'utente).
- Scale nell'angolo in basso a sinistra; due colonne sui muri all'altezza del 43, come nella sala principale.
  Posizioni e rotazioni dei tavoli sistemate dall'utente nell'app e copiate nei dati iniziali.
- Sedie verdi senza braccioli. **In tutto il locale le verdi senza braccioli sono 48**: qui i capotavola sono
  "aggiuntivi" (tratteggiati), così le sedie fisse sono 43 e non superano quelle vere (test).
- **Unioni libere** (`Sala.unioniLibere`, scelta dell'utente: "le decide l'app ogni sera"): tutti i tavoli della
  sala si uniscono tra loro, anche se non sono vicini o in fila. Posti = somma − 2 per ogni giunzione
  (8 + 6 = 12, 8 + 8 = 14). A parità di posti, i tavoli più vicini. Si corregge a mano con "Unisci altri tavoli".
- Schema v12: la migrazione rinomina la sala (solo se si chiamava ancora "Sala sotterranea"), attiva le unioni
  libere, la disegna se era vuota, aggiunge i tavoli 41–46 e rinomina le scale della sala principale.
  Schema v13: scale spostate, colonne aggiunte, tavoli rinumerati in base alla posizione (solo se avevano ancora
  i numeri della v12). Nel database dell'utente gli id interni non corrispondono più ai numeri (es. `t-tavoloni-43`
  è il 41): non importa, si usa il nome.

### Piantina standard (richiesta dell'utente, 2026-12-03)
- Pagina Tavoli, in "Modifica piantina" senza tavoli selezionati: "Ripristina la piantina standard" (con conferma
  nella pagina) per ogni sala che ne ha una (`PIANTINE_STANDARD`: principale, saletta, tavoloni). Rimette sala,
  tavoli e unioni come nei dati iniziali; i tavoli aggiunti si eliminano, o si disattivano se già usati in una
  prenotazione (`Dati.ripristinaPiantina`).

### Clienti andati via (richiesta dell'utente, 2026-12-03)
- Nuovo stato `andato_via` ("Andati via") e campo `andatoViaAlle` (schema v15, nessun dato da convertire).
  Nella Serata la scheda di chi è arrivato ha "Andati via": il tavolo torna libero subito (piantina e "Assegna
  tavoli"). "Annulla" li rimette tra gli arrivati solo se nel frattempo il tavolo non è stato dato ad altri.
  Chi è andato via conta come venuto (contatore "persone arrivate", statistiche, tavolo dell'ultima volta).

### Serata su tablet (richiesta dell'utente, 2026-12-03)
- Schede compatte: una riga con orario, nome e tavolo (e "+N′" se in ritardo). Al tocco si aprono (persone,
  note, telefono, pulsanti), una alla volta, e il loro tavolo si evidenzia sulla piantina.
- La Serata è alta quanto lo schermo (tablet orizzontale e verticale, verificato a 1180×820 e 820×1180): contatori
  in una riga sottile, lista che scorre da sola, piantina sempre intera. Due colonne fino a 700 px di larghezza.
- Da sistemare: all'avvio il tema si applica una frazione di secondo dopo e si vede un lampo (es. la voce attiva
  della barra laterale chiara per un attimo). Si risolve applicando il tema già in `index.html`.

### Sale disposte per una sola serata (richiesta dell'utente, 2026-12-03)
- Pagina Stasera, pulsante "Modifica sale": piantina a tutto schermo con due modi, "Disponi i tavoli" (spostare,
  girare, aggiungere, togliere, unire, dividire) e "Assegna le prenotazioni" (la stessa vista Tavoli delle
  Prenotazioni). Le modifiche valgono **solo per quella serata** (scelta dell'utente).
- Dati: `Serata.disposizioni[salaId] = { tavoli, unioni }` (schema v16). I tavoli copiati tengono lo stesso id,
  così le prenotazioni restano al loro posto. `caricaGiorno` usa `piantinaSerata` (src/logic/disposizione.ts):
  Stasera, Prenotazioni, "Assegna tavoli" e modulo vedono la piantina della serata.
- "Torna alla piantina di sempre" (`salvaDisposizioneSerata(data, sala, null)`): chi era su un tavolo che non
  esiste più torna senza tavolo, e l'app dice chi. Non si può togliere un tavolo usato da una prenotazione attiva.
- Le schede delle sale mostrano "· solo stasera" quando la sala è disposta per quella serata.
- Lo stesso editor (src/ui/EditorPiantina.tsx) serve la pagina Tavoli (modifiche per sempre) e la serata.
- Da sapere: le statistiche per tavolo non conoscono i tavoli aggiunti solo per una serata.

### Unire i tavoli li accosta (richiesta dell'utente, 2026-12-03)
- "Unisci" nell'editor (pagina Tavoli e "Modifica sale") accosta da soli i tavoli scelti (`accostaTavoli`):
  in colonna o in riga secondo come sono messi, il tavolo più vicino al centro resta fermo. Posizioni e unione si
  salvano insieme (`OperazioniPiantina.unisci`).
- I tavoli scivolano al loro posto (transizione CSS sulla posizione, spenta mentre si trascinano e con
  "riduci movimento").
- Niente tratteggi né cornici (l'utente non li vuole): i tavoli uniti si attaccano davvero.
- Tavoli uniti per una prenotazione (es. 10 + 9 + 8 di Greco): sulla piantina della serata si disegnano attaccati
  (solo nel disegno, `accostaTavoli`; le posizioni salvate non cambiano), con il numero dei camerieri e il nome.
- Dove un tavolo ne tocca un altro non si disegna la sedia (in sala lì non c'è posto).

### Sedie della serata (scelte dell'utente, 2026-12-03)
- Tavoli uniti per una prenotazione: tante sedie quante persone (3 per lato e i capotavola per Greco in 8 su
  10 + 9 + 8). Le sedie dei tavoli che avanzano restano "fuori"; quelle che mancano si prendono da fuori,
  preferendo lo stesso tipo (logica in src/logic/sedie.ts, `apparecchia`).
- Sedie aggiuntive (terza dell'8 e del 9, capotavola dei tavoloni): nella serata compaiono solo se servono, piene,
  prese da quelle fuori. Nella pagina Tavoli restano tratteggiate (configurazione).
- Conteggio separato: sopra (`SEDIE_DEL_LOCALE.sopra`: 21 nere, 15 verdi, 13 verdi senza braccioli) e sala
  tavoloni (35 verdi senza braccioli). Senza prenotazioni restano fuori 2 verdi senza braccioli sopra e 3 sotto.
- "Sedie fuori" in Modifica sale (per turno) e nella vista Tavoli; avviso (non blocca) se mancano sedie, anche in
  Stasera.

### Piantina più grande (richiesta dell'utente, 2026-12-03)
- Pulsante ⤢ accanto a − e + su ogni piantina: la apre a schermo intero (tocco o mouse); "Chiudi" o Esc.
- Le sale lunghe e strette (sala principale, sala tavoloni) si girano da sole in orizzontale quando lo spazio è
  più largo che alto (tablet in orizzontale): ingresso della sala principale a sinistra, fila 1–5 in alto, 11–16 in
  basso. Scritte e icone restano dritte; il trascinamento usa le coordinate della sala (funziona anche girata).
  Sul telefono in verticale resta verticale.
- Fuori dall'editor i tavoli si disegnano il 25% più grandi del vero (`SCALA_TAVOLI`), con sedie e numeri: ogni
  gruppo di tavoli che si toccano cresce attorno al suo centro e resta attaccato. Numeri dei tavoli più grandi.
  L'ingrandimento è adattivo (`scalaMassima`): ogni gruppo cresce fino al 25% ma solo finché, sedie comprese e con
  12 cm di margine, non tocca un gruppo vicino. Regola dell'utente: **sulla piantina niente si sovrappone mai**.
- Editor: un tavolo non si può lasciare sopra un altro (attaccato sì): torna indietro con un avviso.
- Le disposizioni di una serata copiate prima della v18 tengono le vecchie posizioni (es. il 3 dicembre):
  "Torna alla piantina di sempre" le riallinea.
  Nell'editor (Tavoli, Disponi i tavoli) restano a grandezza vera.

### Colonna centrale distanziata e linee guida (richiesta dell'utente, 2026-12-03)
- Tavoli centrali a 130 cm l'uno dall'altro (y: 10 235, 9 435, 8 635, 7 835/905, 6 1105/1175): con i tavoli
  ingranditi le sedie di testa non si toccano e il 6 non arriva al banco pizza (schema v18 e v19, solo i tavoli
  non spostati a mano). `DISTANZA_UNIONE` portata a 150 cm perché i centrali restino unibili in automatico.
- Editor: tre linee guida della sala principale (`GUIDE_TAVOLI`: centri x 75, 500, 925 = file 11–16, centrale,
  1–5). Trascinando, il centro del tavolo si aggancia alla linea entro 45 cm; la linea agganciata si accende.

### Stile del locale (dalle foto, per la fase 5)
- Volte in mattoni a vista color terracotta, pareti crema/grigio chiaro, carta da parati con foglie di palma
  verde scuro in finestre ad arco con telaio nero.
- Divanetti in tessuto beige intrecciato con cuscini ocra, ottanio e ruggine. Tavoli in rovere chiaro con
  base nera. Sedie bistrot nere e verde salvia. Bicchieri ottanio. Banco pizza in piastrelle verde scuro
  con piano in legno, forno a cupola bianco. Lampade ad anello bianche.
- Social: sfondo nero, sans geometrica tipo Poppins, accento rosso mattone.
- Reference EMBER (Dribbble): base scura e calda, un solo accento, titoli con le grazie, etichette piccole in
  maiuscolo, tavoli con bordi sottili e stato indicato dal contorno. L'utente la trova "troppo a gioco":
  tenerla più sobria ed elegante.

### Altro
- `base: './'` in Vite: da verificare nella fase 6 con il service worker e GitHub Pages.
- Git configurato con nome "Davide Swan". Il repository sarà pubblico.

## Fase 5 – Grafica (in corso, 2026-12-03)

- Le regole di stile sono in `DESIGN_SYSTEM.md` (richiesto dall'utente): seguirlo e aggiornarlo.

- Fatto: palette presa dal locale (vedi "Stile del locale"), Poppins salvato nel progetto
  (`src/assets/fonts`, licenza OFL, solo il sottoinsieme latino, 4 pesi), pesi più leggeri, etichette in maiuscolo
  spaziato, contatori con l'etichetta sopra e numeri sottili, tavoli con stato indicato soprattutto dal contorno,
  selezione con contorno spesso (accento neutro: crema sul tema scuro, quasi nero sul chiaro; il terracotta è stato bocciato perché simile al rosso degli errori). Conferme nella pagina con PulsanteConferma invece di confirm(). Verificato nel browser in tema chiaro e scuro.
- Schema v4 (fatto, 2026-12-03):
  - `Seduta.colore` ('nera' | 'verde') e `Seduta.aggiuntiva` (sedia che si aggiunge solo se serve: la terza
    dell'8 e del 9). La migrazione 4 colora solo i tavoli con le sedute iniziali.
  - Le migrazioni ora girano una dopo l'altra (`applica` può restituire una promessa): prima la 3 e la 4
    leggevano e riscrivevano gli stessi tavoli in parallelo.
  - `Prenotazione.seggioloni` e `Impostazioni.seggioloni` (3). Posti richiesti = persone + seggioloni.
    Il modulo blocca il salvataggio se nel turno non restano seggioloni. La Serata mostra quanti sono in uso.
  - Nelle unioni il suggerimento preferisce, a parità di posti, sedie dello stesso colore.
- Piantina: sedie bistrot (seduta tonda + schienale ad arco) nere o verdi, tratteggiate se aggiuntive;
  tavoli color rovere.
- Schema v5 e v6 (fatto, 2026-12-03): sala principale ridisegnata 1000×1450 cm con più spazio tra i tavoli,
  colonne dei due lati alla stessa altezza (colonna anche accanto al 5, di fronte a quella del 16), tavoli
  centrali distanziati di 100 cm (`DISTANZA_UNIONE` portata a 120 cm per le unioni automatiche),
  divanetti profondi 55 cm addossati ai muri tra le colonne (i tavoli a muro li toccano), piante in vaso
  accanto alle 4 colonne (nuovo elemento `pianta`), una sola sedia per tavolo fisico al 4 e al 5.
  La migrazione 5 ridisegna la sala solo se è ancora quella iniziale e sposta solo i tavoli rimasti nella
  posizione iniziale. Divanetti disegnati con seduta e schienale sul muro, senza cuscini colorati (tolti su richiesta).
  Misure ancora a occhio: le distanze vere vanno confermate dall'utente.
- Schema v7 (fatto, 2026-12-03): sedie verdi senza braccioli (`Seduta.senzaBraccioli`) di lato ai tavoli d'angolo
  1, 3, 11, 13, 14, al 15, sui lati lunghi del 6 (i capotavola del 6 hanno i braccioli) e sul lato corto del 5
  (sempre presente: il 5 è da 5, usabile da 4). Verdi con braccioli: 15 in tutto. Piante tolte (non piacevano),
  colonne profonde 75 cm (arrivano a metà dei tavoli a muro), tavoli a muro 15 cm sopra il divanetto.
- Da fare: saletta (aspetta la foto: forma, posizione dei 4 tavoli, nomi), misure vere dei tavoli
  (dalle foto sembrano rettangolari), sedie verdi senza braccioli (numero da sapere, ma ora si sa dove stanno), rifinitura delle
  altre pagine (statistiche, barra di navigazione sul telefono).

## Clienti noti e assegnazione dei tavoli dalla piantina (fatto, 2026-12-03)

Decisioni dell'utente:
- **Clienti già noti:** scrivendo il nome (da 2 lettere) il modulo propone i clienti delle prenotazioni passate
  (stesso nome + stesso telefono = stesso cliente). Scegliendone uno si ricopiano persone, seggioloni, orario,
  telefono e note dell'ultima volta, tutti modificabili. Nessun archivio clienti: si legge dalle prenotazioni
  (`src/logic/clienti.ts`, `Dati.getTuttePrenotazioni`).
- **Il modulo non sceglie più il tavolo.** La prenotazione nasce "senza tavolo"; il modulo avvisa se con le
  prenotazioni del turno potrebbe non esserci un tavolo adatto. Se la prenotazione ha già un tavolo (es. clienti
  senza prenotazione dalla Serata) lo mostra, con "Togli il tavolo".
- **Pagina Prenotazioni, vista "Tavoli":** piantina + lista del turno (senza tavolo / con il tavolo).
  - "Assegna tavoli" (`assegnaTutte`): solo le prenotazioni senza tavolo, prima i gruppi più grandi poi per
    orario, con le stesse regole del suggerimento. Il cliente abituale riprende il tavolo dell'ultima volta se è
    libero, basta e non spreca più di 2 posti.
  - Trascinare una prenotazione su un tavolo, oppure toccarla e poi toccare il tavolo. Un doppio libero si
    prende intero. Trascinare un tavolo assegnato su un altro: lo sposta (su uno occupato le due prenotazioni si
    scambiano). Trascinarlo sulla lista "Senza tavolo" lo toglie. "Unisci altri tavoli" aggiunge tavoli a mano.
- Conferme e finestre del browser (`confirm()`) tolte ovunque: `PulsanteConferma` (il browser dell'app le
  bloccava, e il 18 non si poteva eliminare). Eliminando un tavolo si eliminano anche le sue unioni frequenti.
- Colore principale neutro (crema / quasi nero) al posto del terracotta.
- Correzioni dell'utente (2026-12-03):
  - **Prima i tavoli da 6, poi le unioni:** l'ordine a parità di posti ora è tavolo doppio → singolo → unione
    frequente → unione libera (prima era l'unione frequente 10 + 9 per prima).
  - **Tavoli uniti** per una prenotazione disegnati come un tavolo solo, con nome e prenotazione.
  - **Icona del seggiolone** sul tavolo. Tutto anche nella pagina Serata.
  - Due prenotazioni sulle due metà di un doppio restano due tavoli distinti sulla piantina.
  - **"Togli tutti i tavoli"** con conferma nella pagina: toglie il tavolo a tutte le prenotazioni "in attesa"
    della serata (chi è già arrivato resta seduto).
- Da verificare con l'utente su tablet: il trascinamento col dito.

## Design system "23 Pizzeria" applicato (2026-12-05)

- Fonte: artefatti Claude Design del titolare ("23 Pizzeria", "Nuove proposte", "Icone"); riassunto e regole in
  `DESIGN_SYSTEM.md`. Scelte dell'utente: font Outfit + Inter (scaricati da Google Fonts, sottoinsieme latino,
  in `src/assets/fonts`, Poppins tolto); **terracotta di nuovo colore delle azioni** (segui il design system),
  corallo per ritardi/errori sempre con icona; animazione d'apertura B a ogni avvio, saltabile; tag subito.
- Fatto: token in `variabili.css` (scuro predefinito per le installazioni nuove); icone del set
  (`iconeDati.ts`, componente `Icona`) nel menu, nei pulsanti (zoom, schermo intero, giorni) e negli stati;
  voce attiva del menu con il segno dell'evidenziatore; schede della Serata (arrivati salvia con spunta, in
  ritardo corallo con orologio); piantina: tavoli di rovere/salvia/corallo, nuovo stato `ritardo`, sedie viste
  dall'alto del design system, colore di ogni sala su scheda e bordo; animazione d'apertura (`Apertura.tsx`,
  marchio in `logo.ts`); icona B in `public/icona.svg`; titolo "23 Pizzeria · Sala".
- Tema: ricordato anche nel browser (`ui/tema.ts`) e applicato già in `index.html`; tolto da `main.tsx` il tema
  "sistema" forzato a ogni avvio (era la causa del lampo di colore all'apertura).
- **Tag delle prenotazioni** (schema v20): menu fisso, giro pizza, senza glutine, compleanno, da non riprendere
  (`Prenotazione.tag`, `motivoBlocco` max 120 caratteri, solo con quel tag). Chip nel modulo; icone accanto al nome
  nelle liste; avviso corallo quando il telefono di una nuova prenotazione è stato segnato in un'altra
  (`segnalazioneTelefono`, almeno 6 cifre, +39 ignorato). Il seggiolone resta il contatore, non un tag.
- Il pannello del browser di prova è ripartito con il database vuoto (dati di prova del 5 dicembre persi lì:
  non dipende dall'app). Prenotazioni di prova usate per la verifica: cancellate.

## Prossima sessione: da fare per primo

- **Commit:** l'ultimo è b2686f2 (ramo `fasi-2-5`). Dopo ci sono molte modifiche non committate (schema fino
  alla v20): andati via, Serata compatta, Modifica sale per una serata, unire che accosta i tavoli, numeri della
  colonna centrale, sedie della serata, piantina in orizzontale e a schermo intero, tavoli ingranditi senza
  sovrapposizioni, colonna centrale distanziata, linee guida, sala tavoloni 41–46, saletta ad arco, design
  system 23 Pizzeria, tag. Chiedere se fare il commit. GitHub: "ne riparliamo alla fine".
- Chiedere all'utente:
  1. Se vanno bene i tavoli piccoli della sala tavoloni (43 e 45) e la disposizione.
  2. Se vanno bene le scelte fatte in autonomia: ritardo dopo 15 minuti, promemoria del backup dopo 7 giorni,
     periodi delle statistiche, Calendario come voce di menu a sé.
  3. Le sedie "da aggiungere" nella pagina Tavoli sono ancora tratteggiate: se toglierle anche lì.
  4. Fase 6: se aggiungere `vite-plugin-pwa` e pubblicare su GitHub Pages.
- Cose che l'utente deve ricontrollare nell'app:
  - Il trascinamento col dito su un tablet vero (assegnazione dei tavoli ed editor).
  - "Assegna tavoli" con la sala tavoloni aperta e chiusa, gruppi grandi, clienti abituali.
  - La pagina Serata durante una serata vera.

## Cosa manca / in sospeso

- Piantine della sala festa e della sala sotterranea (il modello supporta già più sale).
- Tipi di sedie diverse: l'utente li fornirà più avanti.
- Sedute dei doppi 4 e 5 (accanto alla colonna anche il 4): da confermare con l'utente.
- Posizioni dei tavoli approssimative: con le sedie per lato alcune finiscono tra due tavoli vicini; si sistemano
  trascinandoli dalla pagina Tavoli.
- Prima della fase 5: valutare la skill frontend-design (consigliata) e, se l'utente vuole, verificare "impeccable".
  Da rifinire nella fase 5: grafici delle statistiche, barra di navigazione con 6 voci sul telefono, piantina
  del modulo prenotazione sul telefono.
- Decisioni prese in autonomia nelle fasi 3–4 (da confermare con l'utente): ritardo dopo 15 minuti, promemoria
  backup dopo 7 giorni, periodi delle statistiche, Calendario come voce di menu a sé.
- Fase 6: aggiungere `vite-plugin-pwa` (nuova dipendenza: chiedere conferma) e pubblicare su GitHub Pages.
- **Dati di prova (2026-12-05):** nel browser di prova ci sono 48 prenotazioni finte, tutte senza tavolo: 23 sabato
  5/12 (89 persone, sala tavoloni aperta: tutte trovano posto), 10 il 6/12, 8 l'11/12 e 6 già andate via il 28/11 (due clienti tornano il 5/12, per provare
  i clienti noti). Hanno id fissi: si possono cancellare tutte insieme quando non servono più.

## Serata layout A (2026-12-05)

- Scelto dal titolare tra tre proposte: due colonne "Da arrivare" / "Arrivati" a tutta pagina con righe sempre
  aperte (orario, nome, tavolo grandi, tasti di stato e Modifica); "Non presentati" e "Andati via" chiusi in
  fondo. Piantina a schermo intero ("Piantina" o tocco sul numero del tavolo) con il dettaglio a destra.
- "Assegna tavoli (N)" anche in cima alla Serata e alla lista Prenotazioni (`ui/assegnaAutomatica.ts`, usata
  anche dalla piantina di assegnazione).
- Backup: tolto il riquadro dalla Serata; dialogo all'apertura se l'ultimo backup ha più di 7 giorni
  (`ui/PromemoriaBackup.tsx`).
- Nota: provando di notte (es. alle 4) le prenotazioni della sera risultano "in ritardo", perché le ore dopo
  mezzanotte contano come fine della serata precedente (`minutiSerata`). Durante il servizio vero è corretto.
- Regole di lavoro nuove: Opus delega i compiti semplici a sub-agenti economici; i commit li fa Claude da solo
  quando serve (mai il push senza chiedere).

## Correzioni sala tavoloni e sedie (2026-12-05)

- Bug: le sedie dei tavoli uniti comparivano in tutte le sale (es. quelle di 10+9+8 nella sala tavoloni). Ora
  ogni piantina disegna solo le sedie dei suoi tavoli.
- Sala tavoloni: un tavolo occupato ha tante sedie quante persone (2 per lato con 4 persone, capotavola solo
  oltre 6); le sedie che avanzano vanno "fuori" e si contano (avviso e Modifica sale).
- Sala tavoloni: mai meno di 4 persone a un tavolo (`MIN_PERSONE_TAVOLONI`): i gruppi più piccoli restano sopra.
- Sala tavoloni: non si gira più in orizzontale, così resta come la vede chi scende le scale.
- Deciso il 2026-12-06: niente "T", vedi "Sala tavoloni: unioni nello stesso verso".

## Assegnazione: i gruppi grandi giù per primi (2026-12-05, confermato dal titolare)

- Con la sala tavoloni aperta i gruppi da 5 in su (impostazione "gruppi grandi", portata da 8 a 5 con la
  migrazione 21, se non cambiata a mano) provano prima giù, dal più grande: sopra restano liberi tavoli per chi
  arriva senza prenotare. I gruppi da 4 scendono solo se sopra non c'è posto; sotto i 4 mai.
- I posti massimi (stringersi, es. 5 al tavolo 4) solo se non c'è altro in nessuna sala: nella chiave di
  confronto "posti massimi" viene prima della sala.
- Prova con il sabato di prova: giù Bianchi 10, Caruso 8, Gallo 7, Barbieri 6, Ferrara 6; sopra nessuno stretto.
- Deciso dal titolare (2026-12-05): il 10 si tiene libero. Nelle unioni il 10 entra solo se le altre non bastano
  (`TAVOLI_DA_TENERE_LIBERI` in `datiIniziali.ts`): per 4 persone 9 + 8, il 10 + 9 solo come ripiego. Il 10 da
  solo si usa normalmente (sabato: De Santis 2 + 1 al 10, Lombardi 4 al 9 + 8).

## Sedie una per persona, seggioloni e ordine delle sale (2026-12-05, regole del titolare)

- A ogni tavolo senza divanetto (centrali, doppi, saletta, sala tavoloni) tante sedie quante persone: quando le
  sedie del tavolo non tornano, il tavolo si disegna come gruppo (`apparecchia` in `logic/sedie.ts`) e quelle in
  più si contano tra le sedie che avanzano. Solo ai tavoli a muro con il divanetto ci possono essere meno sedie.
- Bug Caruso (8 persone, 6 sedie disegnate): le sedie ora si disegnano sempre tutte; se nella zona non bastano si
  prendono dall'altra (su/giù) e solo dopo l'avviso dice quante mancano.
- Seggiolone: prende il posto di una sedia (capotavola nei gruppi, l'ultima sedia ai tavoli singoli o doppi) e
  sulla piantina c'è la sua icona lì, non più nell'angolo del tavolo. La sedia che lascia va tra quelle che avanzano.
- Assegnazione: con il seggiolone, nella sala principale prima i tavoli centrali; a parità di posti chi ha il
  seggiolone viene sistemato prima. Ordine delle sale: gruppi grandi giù (sala tavoloni aperta), poi sala
  principale, poi saletta.
- Contatore "Sedie che avanzano" (sopra e sala tavoloni) accanto alla piantina della Serata (`ContatoreSedie`).
- Prova del sabato: De Santis 2 + 1 all'8 (centrale); Pellegrini 2 + 1 a muro perché i centrali erano già tutti
  presi da gruppi più grandi. Sala tavoloni 37 sedie, 2 portate giù da sopra.

## Numeri della sala tavoloni corretti (2026-12-05, dal titolare)

- La migrazione 13 aveva numerato dalle scale verso il fondo: sbagliato. Numeri giusti: 41 in fondo a sinistra
  (guardando dalle scale), 42 e 43 verso destra, 44 il piccolo in mezzo, 45 vicino alle scale a destra, 46 a
  sinistra. I piccoli da 6 sono il 42 e il 44.
- Migrazione 22 (schema 22): cambia numero e id insieme (vecchio 44→41, 45→42, 46→43, 43→44, 42→45, 41→46) e
  aggiorna prenotazioni, unioni e disposizioni della serata, così restano sullo stesso tavolo vero. Solo se i tavoli
  hanno ancora i numeri 41–46. La migrazione 12 usa la fotografia `TAVOLI_TAVOLONI_V21` (comportamento invariato).
- Nel messaggio del titolare "il 45 è il 44" compariva due volte: il secondo era il 43 (l'unico rimasto).

## Conteggio delle sedie che avanzano (2026-12-05, segnalato dal titolare)

- Bug: al tavolo 1 il seggiolone prendeva il posto della verde senza braccioli, ma tra quelle che avanzano finiva
  una verde con braccioli (si contava "il tipo più presente" del tavolo). Lo stesso rischio per le aggiuntive: se
  fuori mancava il tipo giusto se ne prendeva un altro, ma si disegnava quello configurato.
- Ora `apparecchia` decide sedia per sedia, nell'ordine della piantina, cosa c'è a ogni posto (`sedieAlTavolo`): il
  tipo preso davvero o il seggiolone. La piantina disegna esattamente quello, quindi disegno e conteggio tornano.
- Controllo sul sabato di prova: sopra disegnate 19 nere su 21, 13 verdi con braccioli su 15, 10 senza su 13
  (2 portate giù): avanzano 2 nere, 2 verdi con braccioli, 1 senza braccioli.

## Sala tavoloni: unioni nello stesso verso (2026-12-06, deciso dal titolare)

- Si uniscono in automatico solo tavoli nello stesso verso (`modoUnione` in `logic/piantina.ts`):
  - per lungo, uno dopo l'altro: posti = somma − 2 per giunzione (due grandi 14, grande + piccolo 12);
  - a quadrato, affiancati sul lato lungo: restano i lati lunghi esterni e tutti i capotavola (due grandi 10,
    confermato dal titolare).
- Il 44 (girato di traverso) non si unisce in automatico con gli altri; a mano resta possibile.
- Sedie dei tavoli a quadrato: sui lati lunghi quelle di un tavolo, a ogni capo una per tavolo (`postiAttorno`).
- Prova di domenica 6 (stesse 23 prenotazioni di prova): Bianchi 10 al 45 + 46 a quadrato, Caruso 41, Ferrara 42,
  Gallo 43, Barbieri 44; giù 37 sedie. Le prenotazioni di prova erano sparite perché il browser dell'app si era
  svuotato: rimesse su domenica 6.

## Sala tavoloni: numeri che scalano e piantina in orizzontale (2026-12-06, dal titolare)

- Tavoli uniti giù: il tavolo prende il numero più basso e quelli dopo scalano (42 + 43 = "42", il 44 diventa "43",
  il 45 "44", il 46 "45"; 45 + 46 = "45"). `FILA_TAVOLONI` in `FILE_NUMERATE`; `numeriDelleFile` ora riconosce
  anche tavoli uniti non vicini nella fila (es. 43 + 45 per lungo).
- La sala tavoloni torna a girarsi in orizzontale, ma in senso orario: scale in alto a sinistra, fondo a destra
  (classe `piantina--orario` per raddrizzare le scritte). Il blocco del 2026-12-05 nasceva dai numeri sbagliati.
- Anche nella pagina Tavoli e nell'editor (unione fatta per sempre, tavoli attaccati) i numeri scalano: unendo 41 e 42
  quel tavolo è il "41" e gli altri scendono di uno. Nell'editor i doppi della colonna centrale (7 + 7b) mostrano
  il numero dei camerieri; il nome fisico resta nel pannello del tavolo. Trascinando un tavolo unito e attaccato
  si sposta tutto il gruppo (`tavoliDaSpostareInsieme`).

## Importazione dalla foto dell'agenda (2026-12-06, richiesta del titolare)

- Flusso: foto della pagina dell'agenda → Gemini (gratuito) con il prompt di `PROMPT_AGENDA.md` → Gemini trascrive in
  tabella ed elenca i dubbi → chi ha fatto la foto corregge e scrive CONFERMO → Gemini dà un blocco JSON → si incolla
  in Prenotazioni → **Importa dall'agenda** (anche da file .json/.txt).
- Formato: `{ formato: "agenda-prenotazioni", versione: 1, data, prenotazioni: [{ ora, nome, persone, seggioloni,
  telefono, note, tag, dubbio? }] }`. Il prompt è l'unica copia: l'app lo importa (`?raw`) per "Copia il prompt", e
  un test controlla che l'esempio del prompt sia accettato. Se si cambia il formato: aumentare `versione` in entrambi.
- Logica pura `src/logic/importaAgenda.ts` (+ test): testo non fidato, solo campi conosciuti; sistema con avviso
  "20.30", "8:30" (→ 20:30), "3+1" (3 persone + 1 seggiolone), tag scritti in modi diversi; telefono non valido e
  "da non riprendere" scartati con avviso; righe senza nome/ora/persone non importabili. Doppioni (stesso nome lo
  stesso giorno) segnalati; nell'anteprima tutte le righe valide partono selezionate, doppioni compresi
  (richiesta del titolare, 2026-12-06): si tolgono a mano quelle da non inserire; numeri "da non riprendere" segnalati.
- Data: se quella scritta sulla pagina è diversa dal giorno aperto, si sceglie quale usare (nessuna predefinita).
- Correzione a mano nell'anteprima (richiesta del titolare, 2026-12-06): matita su ogni riga → nome, orario, persone,
  seggioloni, telefono, note e tag. La riga viene ricontrollata come se venisse dal testo (`correggiRiga`), anche i
  doppioni; il dubbio dell'AI si considera risolto; se diventa valida si seleziona. Etichetta "Corretta a mano".
  Così si sistemano anche le righe non importabili (es. orario mancante).
- Anteprima con una casella per riga; inserimento in un'unica transazione (`creaPrenotazioni` nel repository);
  "Assegna subito i tavoli in automatico" (attiva di serie) usa l'assegnazione automatica esistente.
- Nessun cambio di schema. Nota privacy: con Gemini gratuito la foto (nomi e telefoni) va a Google.

## Fase 6 – Installazione, offline, pubblicazione e sicurezza (2026-12-06)

- Repository pubblico: https://github.com/dswan-personal/gestione-tavoli (remoto `origin`). Indirizzo dell'app:
  https://dswan-personal.github.io/gestione-tavoli/ . I dati restano solo nel browser di ogni dispositivo.
- PWA (`vite.config.ts`): manifest "23 Pizzeria · Sala" (scuro, standalone, `start_url`/`scope` relativi), icone in
  `public/icone/` (192, 512, maskable 512, apple-touch 180: versione scura dell'icona B, generate con Edge senza
  finestra), service worker Workbox con tutto in cache (offline verificato a server spento).
  Dal 2026-12-07 l'aggiornamento è su richiesta (vedi "Aggiornamenti a scelta e ritorno indietro").
- Pubblicazione: `.github/workflows/pubblica.yml` a ogni push su `main` → test, tipi, build, GitHub Pages.
  Pages attivato dal titolare (Source "GitHub Actions"); prima pubblicazione riuscita il 2026-12-06 e verificata
  (app, service worker, manifest e icone all'indirizzo pubblico).
- Rami: `fasi-2-5` unito in `main` (avanzamento rapido). **Da ora si lavora su `main`**: ogni push pubblica l'app.
- Sicurezza: Content Security Policy nel meta (solo in build, plugin `sicurezzaContenuti` in `vite.config.ts`, con
  l'impronta dello script del tema; se si cambia quello script l'impronta si ricalcola da sola), `referrer`
  no-referrer, nessun `innerHTML`/`eval`, nessuna chiamata di rete, nessun segreto nel repository, `tel:` solo con
  numeri validati, link esterno (Gemini) con `noopener noreferrer`. `npm audit`: 0 vulnerabilità nelle dipendenze
  dell'app; 4 "moderate" solo negli strumenti di build (glob/minimatch dentro workbox-build), non pubblicate.
- Installazione: Android/Chrome menu ⋮ → Installa app; iPad/Safari Condividi → Aggiungi alla schermata Home
  (necessario su iPad perché Safari non cancelli i dati dopo 7 giorni senza uso).
- Anteprima locale della versione pubblicata: configurazione "anteprima" (`npm run preview`, porta 4173).

## Migliorie dopo la prova sul tablet (2026-12-06, richieste del titolare)

- **Lista delle prenotazioni che scorre col dito** (piantina di assegnazione: Prenotazioni › Tavoli, Modifica sale ›
  Assegna, piantina della Serata): la riga ha `touch-action: pan-y`, quindi il dito scorre la lista. Si trascina solo
  dalla maniglia a sei puntini a sinistra della riga (col mouse da tutta la riga, come prima). Il tocco sulla riga
  la sceglie.
- **Tavoli adatti in evidenza:** scelta una prenotazione, i tavoli liberi adatti sono "Proposti" sulla piantina e
  compaiono come pulsanti ("Tavoli liberi adatti" / "Sposta su un tavolo libero", fino a 6) nella scheda in cima al
  pannello: un tocco e il tavolo è dato. Stesse regole di "Assegna tavoli" (`tavoliAdatti` in
  `ui/assegnaAutomatica.ts`, pulsanti in `ui/TavoliAdatti.tsx`).
- **Tavolo facoltativo nel modulo:** creando (o modificando senza tavolo) una prenotazione si può toccare uno dei
  tavoli liberi adatti, oppure lasciarla senza tavolo. Cambia la decisione del 2026-12-03 ("il modulo non sceglie
  più il tavolo"): ora la scelta è dell'utente.
- **Piantina della Serata = piantina di assegnazione:** il pulsante "Piantina" della Serata apre la stessa vista
  di assegnazione (lista "Senza tavolo", trascinare un tavolo assegnato su un altro per spostarlo o scambiarlo,
  "Assegna tavoli"), con in più: tavoli in ritardo, "Arrivati"/"Non presentati" nella scheda scelta, e su un tavolo
  libero "Clienti senza prenotazione" / "Prenota questo tavolo". Nelle schede della Serata anche "Da assegnare" si
  tocca: apre la piantina con quella prenotazione già scelta e i tavoli adatti evidenziati.
- Verificato nel browser a 1180×820 e 820×1180 con 14 prenotazioni di prova (poi cancellate): scelta dai pulsanti,
  spostamento trascinando dalla piantina della Serata, tavolo libero, modulo con il tavolo, tre sale.
- Da provare sul tablet vero: scorrimento della lista e trascinamento dalla maniglia.

## Telefono (2026-12-06, richiesta del titolare)

- Causa principale: la barra in basso con 6 voci era larga 522 px e il telefono rimpiccioliva tutta la pagina.
  Nuovo `src/styles/telefono.css` (fino a 600 px, caricato per ultimo in `main.tsx`): barra con voci uguali,
  margini 12 px, intestazioni con pulsanti a riempire la riga, data delle Prenotazioni su una riga (‹ data ›),
  campi a due a due (modulo, Impostazioni), periodi delle Statistiche e turni in griglia da due, schede della
  Serata compatte (nome intero, "Da assegnare" piccolo, tre pulsanti su una riga), contatori su due colonne.
- Correzioni generali: `.layout-piantina` sotto 1000 px con `minmax(0, 1fr)` (piantina e pannello uscivano a destra);
  griglia delle statistiche con `minmax(min(320px, 100%), 1fr)`.
- Piantina di assegnazione su schermi stretti: scegliendo una prenotazione dalla lista la pagina scorre alla sua
  scheda con i tavoli adatti.
- Verificato a 375×812 su tutte le pagine (nessuna più larga dello schermo), modulo e piantina della Serata; a
  820×1180 nessuna pagina sfora. Regole riassunte in DESIGN_SYSTEM.md, sezione "Telefono".

## Tavoli "ancorati" sul tablet (2026-12-07, segnalato dal titolare)

- Sintomo: in Modifica sale › Disponi i tavoli, col dito il tavolo si muoveva di poco e tornava al suo posto.
- Causa: il browser del tablet prendeva il gesto per uno scorrimento della pagina e annullava il trascinamento
  (`pointercancel` → il tavolo torna indietro). `touch-action: none` sui tavoli non basta: sono elementi SVG e
  alcuni browser (Safari soprattutto) non lo rispettano lì.
- Correzione in `ui/Piantina.tsx`: se il dito si appoggia su un tavolo trascinabile (editor, o tavolo assegnato
  nella piantina di assegnazione), un ascoltatore `touchmove` non passivo blocca lo scorrimento finché il dito resta
  giù. Partendo fuori dai tavoli la pagina e la piantina ingrandita scorrono come prima. Vale per pagina Tavoli,
  Modifica sale e trascinamento delle prenotazioni da un tavolo all'altro.
- Verificato nel browser: col tocco simulato lo scorrimento si blocca solo partendo da un tavolo; col mouse il
  tavolo si sposta e resta. Da riprovare sul tablet vero dopo il push.

## Sedie ai tavoli a muro e turni nella piantina (2026-12-07, segnalati dal titolare)

- **Una persona, un posto anche ai tavoli a muro.** Prima ai tavoli con il divanetto le sedie restavano quelle del
  tavolo ("ci si stringe"): 6 persone al 4 avevano 2 sedie + 2 posti sul divanetto. Ora (`apparecchia`), se le
  persone sono più di sedie + divanetto + aggiuntive, il tavolo diventa un gruppo e si aggiungono sedie fino a un
  posto per persona (es. 6 al 4: 4 sedie; 3 al 4 da solo: 2 sedie). Se ci stanno, restano le sedie del tavolo.
- **Mai sedie sul divanetto:** nei gruppi le sedie evitano i lati con il divanetto (`latiDivanetto`,
  `latoSullaPiantina` tiene conto della rotazione; `postiAttorno` ha l'opzione `escludi`). Prima 1+2 e 14+15 uniti
  avevano 2 sedie contro il muro. Test in `sedie.test.ts`.
- **Turni nella piantina della Serata:** passando al 1° turno le schede dei turni sparivano. Causa: il pannello
  a tutto schermo ha altezza fissa e, con più contenuto, la fila delle schede (che scorre di lato) si schiacciava
  ad altezza zero. Ora `.pannello > *` non si restringe: scorre il pannello.
- Verificato nel browser con prenotazioni da 6 su doppi, unioni, tavoli a muro e doppio turno (poi cancellate).
- Da vedere col titolare: unendo mezzi doppi diversi (es. 7b + 6) la piantina mostra due numeri "8".

## Sedie dei tavoli uniti: colonne e tipi (2026-12-07, regole del titolare)

- Lo schema iniziale delle sedie di ogni tavolo è giusto e non cambia: queste regole valgono **quando si uniscono
  i tavoli** (gruppi in `apparecchia`).
- **Niente sedie sopra colonne, muri, banconi, piante o altri tavoli** (`ostacoli` per sala, passati da
  `decorazioniPiantina`; `postiAttorno` con `libero`): il lato bloccato perde la sedia, che va su un altro lato
  (prima la testa libera, poi stringendosi sul corridoio). Es. 14 + 15 per 6: niente sedia dalla parte della
  colonna; spostando i tavoli verso il centro la sedia in testa torna (detto dal titolare).
- **Meno tipi di sedia possibile** (`tipiPerGruppo`): prima un tipo solo, poi due, tre solo se proprio serve;
  tra le scelte che bastano quella che usa più sedie già al tavolo. Es. 10 + 9 + 8 per 8: 7 nere e 1 verde senza
  braccioli (nere libere fuori non ce ne sono).
- Deciso dal titolare: **si tengono le sedie già ai tavoli.** Se bastano (meno persone), si tengono quelle con
  meno tipi; se non bastano si usano tutte e le mancanti si prendono fuori con meno tipi nuovi possibile (prima
  i tipi già al tavolo). Es. 1 + 2 per 5: le 2 verdi e la verde senza braccioli che ci sono.

## Sedie libere al tavolo e sedie prese dagli altri tavoli (2026-12-07, segnalati dal titolare)

- **Con meno persone le sedie restano al tavolo.** Prima un tavolo con meno persone delle sedie diventava un
  gruppo e le sedie in più sparivano. Ora restano lì, **tratteggiate** (`'libera'` in `sedieAlTavolo`), e si
  contano tra quelle fuori. Prima si liberano i capotavola: le sedie senza sedie di fronte, poi quelle dei lati
  con meno sedie. Es. 6 + 6b per 4: libere le 2 verdi con braccioli in testa. Il gruppo resta solo quando le
  persone sono più dei posti (e nella sala tavoloni).
- **Le sedie in più si prendono prima dello stesso tipo, anche da un altro tavolo.** Prima il tipo delle sedie da
  aggiungere ai tavoli uniti si decideva prima di sapere quali sedie avanzavano agli altri tavoli. Così 8 + 9 per 6
  prendeva 2 verdi senza braccioli anche con 2 nere libere. Ora le preferenze si calcolano alla fine. Si prendono
  prima quelle che non sono a nessun tavolo, poi quelle libere agli altri tavoli, prima nella stessa sala. Una
  sedia presa da un altro tavolo lì non si disegna più (`'spostata'`). Test in `sedie.test.ts`.

## Sedie scelte a mano dalla piantina (2026-12-07, richiesta del titolare)

- Scelto dal titolare: **tipo e lato di ogni sedia**, e la scelta **resta legata alla prenotazione**.
- Nella scheda della prenotazione scelta (piantina della Serata, Modifica sale, Prenotazioni): "Scegli le sedie".
  Si apre lo schema del tavolo con i quattro lati, **come si vedono sullo schermo**: se la piantina è girata,
  anche lo schema lo è (`onGiro` di `Piantina`, `latiSulloSchermo` / `latiNellaSala`). Si parte dalle sedie di
  adesso (`latiAttuali`). Un tocco su una sedia la sceglie: se ne cambia il tipo (nera, verde con braccioli, verde
  senza, seggiolone), la si toglie o la si sposta con "Sposta qui". "+" aggiunge una sedia su un lato. Sotto lo
  schema c'è il conto (sedie e seggioloni per le persone, in rosso se non torna). La piantina e "Sedie fuori" si
  aggiornano subito. Poi "Salva le sedie", "Torna automatiche" o "Annulla".
- Dati: `Prenotazione.sedie` (`SedieScelte`, **schema 23**, migrazione senza conversioni). La scelta salva anche
  tavoli, persone e seggioloni: se cambiano, la scelta non vale più e si toglie al salvataggio
  (`sedieSceltePer`, `normalizzaPrenotazione`). Controllata in `erroriPrenotazione` e pulita nei backup.
- Logica (`apparecchia`): con le sedie scelte, il tavolo ha esattamente quelle, lato per lato, attorno al blocco.
  Quelle del tavolo che non servono vanno fuori. Quelle che mancano si prendono dello stesso tipo: prima fuori,
  poi libere agli altri tavoli (prima nella stessa sala). Se non ci sono, l'avviso dice quante mancano.

## Sedie scelte a mano: "Usata / Non usata" (2026-12-07, richiesta del titolare)

- Nell'editor, ogni sedia scelta ha l'interruttore **Usata / Non usata**. Una sedia non usata resta al tavolo
  **tratteggiata**: non conta per le persone e si conta tra le libere. Così si capisce che è una sedia in più (es.
  6 + 6b per 4 con i capotavola rimessi).
- Deciso dal titolare: una sedia non usata **può andare a un altro tavolo** che ne ha bisogno (lì allora
  sparisce), mai alla stessa prenotazione. Il **"+"**, quando le persone hanno già tutte una sedia, aggiunge una
  sedia già "non usata".
- L'editor parte dalle sedie di adesso, comprese le libere automatiche, che compaiono come non usate.
- Dati: nuovi posti `nera-libera`, `verde-libera`, `verde-senza-libera` (**schema 24**, migrazione senza
  conversioni). Logica: `tipoDelPosto`, `postoLibero`, `conUso`; `SediaDisegnata.libera`.

## Aggiornamenti a scelta e ritorno indietro (2026-12-07, richiesta del titolare)

- **Aggiornamento su richiesta:** `registerType: 'prompt'` (niente `skipWaiting` automatico). La versione nuova si
  scarica da sola e resta in attesa; in basso compare "Nuova versione disponibile" con *Aggiorna* / *Più tardi*
  (`ui/AvvisoAggiornamento.tsx`, logica in `ui/aggiornamento.ts`: controllo ogni ora e quando l'app torna visibile).
  Impostazioni → "Versione dell'app" mostra data e codice della build (`__DATA_VERSIONE__`/`__CODICE_VERSIONE__`
  da git in `vite.config.ts`) e "Aggiorna adesso" se c'è una versione pronta.
- **Copia di sicurezza automatica** (`data/copieSicurezza.ts`): prima di convertire i dati a uno schema più nuovo,
  `apriDatabase` copia tutti i record così come sono nel database `gestionale-tavoli-copie` (chiave = versione
  dello schema, tenute le ultime 3).
- **Dati più nuovi dell'app** (si è tornati a una versione precedente): `ErroreDatiPiuNuovi`; l'app mostra
  `ui/DatiPiuNuovi.tsx` al posto delle pagine e propone di ripristinare la copia più recente che sa leggere
  (ricrea il database alla versione della copia, poi le migrazioni di sempre). Senza copia: ricominciare vuoti e
  caricare un backup. Vale solo per le versioni da questa in poi.
- `blocking` del database: se un'altra scheda deve cambiare lo schema, la pagina chiude il database e si ricarica
  (prima restava bloccata; trovato provando).
- **Pubblicare una versione precedente senza Claude:** `pubblica.yml` → "Run workflow" con il campo `versione`
  (codice della modifica, controllato: solo esadecimale e già su `main`). Guida per il titolare:
  `COME_TORNARE_INDIETRO.md`.
- Verificato nell'anteprima: avviso, aggiornamento al tocco, schermata dei dati più nuovi, ripristino della copia.
  Nuovi test in `data/copieSicurezza.test.ts`.

## Impostazioni allineate (2026-12-07, dal titolare)

- Campi delle serate in `.griglia-campi` (due colonne uguali, allineati in basso); "Gruppo grande da" con la
  spiegazione sotto. Campi orario senza l'aspetto di Safari (`appearance: none`, testo a sinistra). Regola
  dell'allineamento nel design system. Da guardare su iPhone/iPad veri.

## Tutta la sera e "Disponi i tavoli" come la serata (2026-12-07, deciso dal titolare)

- **Tutta la sera** (`Prenotazione.tuttaSera`, **schema 25**, migrazione senza conversioni): solo al 1° turno, la
  prenotazione tiene i suoi tavoli anche al 2°. Interruttore nel modulo (con doppio turno e orario del 1° turno),
  **acceso da solo per i gruppi grandi** (soglia delle Impostazioni), si può spegnere; anche l'importazione
  dall'agenda lo mette ai gruppi grandi del 1° turno. Si toglie salvando se il turno non è il 1°.
- Logica: `turniDi` / `nelTurno` in `logic/assegnazioneTavoli.ts`; `tavoliOccupati`, `conflitti`,
  `seggioloniUsati` e `suggerisciTavoli` accettano anche più turni. Al 2° turno i tavoli di chi resta sono occupati,
  uniti e con il nome; **non compare nella lista del 2° turno e le persone non si contano due volte** (scelto dal
  titolare). Dal 2° turno quei tavoli non si spostano né si scambiano ("si sposta dal 1° turno").
- **"Disponi i tavoli" come la piantina della serata:** prima l'editor mostrava i tavoli separati, dove sono salvati,
  mentre la serata li disegnava attaccati per le prenotazioni. Ora `EditorPiantina` riceve i gruppi del turno
  scelto (scelta 1°/2° turno in Modifica sale) e li mostra attaccati (`accostaGruppi` in `logic/piantina.ts`, la
  stessa funzione della `Piantina`). Trascinando un tavolo del gruppo **si sposta tutto il gruppo** (scelto dal
  titolare) e le posizioni si salvano attaccate, solo per la serata: le due viste restano uguali.
- Verificato nel browser (20 dicembre, dati di prova poi tolti): gruppo 45 + 46 unito in tutti e due i turni,
  spostato insieme e uguale in "Assegna"; al 2° turno non si può dare a un altro; proposte del modulo senza i tavoli
  presi al 2° turno; 9 + 8 e saletta 18 + 19 disegnati come prima. 230 test.

## Ruotare i tavoli uniti e "Fine" (2026-12-07, dal titolare)

- **"Ruota" gira tutto il blocco** dei tavoli uniti (doppi, unioni attaccate, tavoli uniti per una prenotazione):
  `ruotaBlocco` in `logic/piantina.ts` gira di 90° in senso orario attorno al centro del blocco, i tavoli restano
  attaccati, il blocco resta nella sala; un tavolo solo gira sul posto come prima. Il pulsante dice
  "Ruota i N tavoli uniti". Se girati finirebbero sopra un altro tavolo, l'editor lo dice e non gira.
- **"Fine" (ed Esc) in Modifica sale chiudono prima la selezione del tavolo**, poi la piantina: la selezione
  dell'editor ora la tiene `SaleSerata` (`selezionati` / `onSelezionati` di `EditorPiantina`).
- Verificato nel browser: 45 + 46 uniti per una prenotazione e il doppio 7 + 7b girano insieme e restano
  attaccati; "Fine" una volta toglie la selezione, la seconda chiude. 234 test.


## Tocco sui tavoli nella piantina della serata (2026-12-08, dal titolare)

- **Toccare un tavolo mostra solo la sua prenotazione**: toccarne un altro mostra l'altra, **senza mai scambiarle**
  (prima un secondo tocco su un tavolo occupato scambiava le prenotazioni).
- **Toccare fuori dai tavoli, o su un tavolo libero, toglie la selezione** (`onToccaFuori` di `Piantina`, solo
  fuori da Modifica sale).
- **Lo scambio si fa solo trascinando** un tavolo sull'altro. Restano i tocchi che assegnano: "Unisci altri
  tavoli" e chi è senza tavolo che tocca un tavolo libero.
- Verificato nel browser (serata del 20 dicembre, prenotazioni di prova poi eliminate). 234 test.

## Sala tavoloni: 43 piccolo, 44 grande; numeri rinominabili (2026-12-08, dal titolare)

- **Nuova piantina standard della sala tavoloni** (schema 26): il tavolo piccolo sta in fondo a destra e quello
  grande in mezzo, fra le colonne. I numeri seguono il posto (scelta del titolare): il **43 ora è piccolo (6)**, il
  **44 grande (8)**. La migrazione 26 lo fa solo se i due tavoli erano ancora al posto di prima; le serate già
  disposte a parte restano come sono. Conseguenza: per 14 persone i due grandi nello stesso verso sono 41 + 46.
- **I numeri delle file (colonna centrale 10–6 e sala tavoloni 41–46) partono dal nome del tavolo**: rinominare
  un tavolo cambia davvero il suo numero. Se sposti il 41 al posto del 43, rinomini il 41 in "43" e il 43 in
  "41". Dalla serata (Modifica sale) vale solo per quella sera; dalla pagina Tavoli per sempre. Resta la regola
  dei tavoli uniti: il gruppo prende il numero del primo e quelli dopo scalano (`numeriDelleFile`); un nome che
  non comincia con un numero esce dalla fila e si mostra com'è.
- Due tavoli con lo stesso numero ma lontani (a metà di uno scambio di nomi) restano due etichette: la piantina
  scrive il numero una volta sola solo per tavoli che si toccano.
- Verificato nel browser: piantine delle 3 sale, scambio dei nomi 41/43 sul 22 dicembre (poi rimessa la piantina
  di sempre). 240 test.

## Numero fisso e unioni rinominabili (2026-12-08, dal titolare)

- Problema: con 42 + 43 uniti, un tavolo rinominato "44" scalava a "43" (regola dei tavoli uniti), e il nome
  di un'unione era ignorato nelle file numerate.
- **Numero fisso** (`Tavolo.nomeAMano`, **schema 27**, migrazione senza conversioni): nelle file numerate un nome
  scritto a mano resta quello e non fa scalare gli altri. Nell'editor, per i tavoli delle file, c'è la spunta
  "Numero fisso"; cambiando il nome si accende da sola. Spenta, il nome torna base del numero automatico.
- **Rinominare un'unione** di tavoli attaccati in una fila (scheda "Unione" in Modifica sale, o il nome scelto
  in "Unisci") dà quel numero, fisso, a tutti i suoi tavoli: tavoli e unione si salvano insieme (`unisci`, che
  ora aggiorna anche un'unione esistente). Se poi l'unione si elimina, i tavoli tengono quel nome: si rinominano.
- Verificato nel browser sul 23 dicembre: 42 + 43 uniti e rinominati "41", il 41 rinominato "44" resta 44, gli
  altri tornano 44, 45, 46 (poi rimessa la piantina di sempre). 243 test.

## "Annulla l'ultima modifica" nell'editor delle sale (2026-12-08, dal titolare)

- Pulsante in cima al pannello dell'editor (Modifica sale della serata e pagina Tavoli), anche con Ctrl+Z fuori
  dai campi. Si annulla un passo alla volta, fino a 30 per sala: spostamenti, rotazioni, nomi, posti, tavoli
  aggiunti o tolti, unioni.
- Come funziona: prima di ogni salvataggio riuscito l'editor fotografa tavoli e unioni della sala (`FotoSala`);
  "Annulla" chiama `ripristina`. In serata si rimette la disposizione di prima (o si toglie, se la sala era come
  sempre); per sempre si riscrivono tavoli e unioni cambiati. La cronologia vive finché l'app resta aperta e si
  azzera con "Torna alla piantina di sempre" / "Ripristina la piantina standard".
- Non copre le prenotazioni (spostamenti e scambi nella piantina della serata).
- Verificato nel browser: in serata spostamento + nome annullati uno per volta (la sala torna "come sempre");
  nella pagina Tavoli un'unione annullata lascia i dati identici a prima. 243 test.

## Tavolo composto: un tocco lo seleziona tutto (2026-12-08, dal titolare)

- Nell'editor delle sale toccare un tavolo unito ad altri (doppio, unione attaccata, tavoli uniti per una
  prenotazione: gli stessi che si spostano insieme, `bloccoDi`) seleziona tutto il blocco; ritoccarlo lo toglie.
  Toccando un altro tavolo o blocco si aggiunge alla selezione, per unirli come prima.
- La scheda del blocco è quella del tavolo composto: "Tavolo N" con un numero solo (quello dei camerieri nelle
  file, altrimenti il nome dell'unione o del primo tavolo), quanti tavoli e posti, "Ruota i N tavoli uniti",
  pulsanti "Modifica un tavolo solo" e sotto nome, posti e Dividi/Elimina dell'unione.
- Una nuova unione propone come nome un numero solo (il primo tavolo nell'ordine dei camerieri), non "42 + 43";
  lasciandolo così la numerazione resta automatica. Le unioni salvate prima con nomi come "10 + 9" restano.
- Verificato nel browser: 42 + 43 nella sala tavoloni (nome proposto "42", un tocco seleziona entrambi, scheda
  "Tavolo 42") e il doppio 7 + 7b della sala principale ("Tavolo 7"); prova annullata. 243 test.
- Aggiornato lo stesso giorno: la prima scheda del tavolo composto (`ModificaComposto`) fa tutto quello che fa la
  scheda di un tavolo solo, per tutto il blocco: Numero (nelle file diventa il numero fisso di tutti i tavoli,
  altrimenti il nome dell'unione), Numero fisso, posti ideali e massimi (dell'unione), unibile, divisibile,
  Salva, Ruota, Disattiva/Riattiva, Separa/Dividi, Togli per stasera/Elimina (`eliminaTavoli`, tutti insieme) e
  "Modifica un tavolo solo". Tavoli e unione si salvano in un colpo solo. "Annulla" registra anche i salvataggi
  fermati a metà. Verificato nel browser: 42 + 43 rinominato "41" con 10 posti (gli altri restano 44, 45, 46),
  tolto per stasera e rimesso con Annulla; doppio 7 + 7b.

## Tocco fuori dai tavoli anche in modifica (2026-12-08, dal titolare)

- Nell'editor delle sale (Modifica sale e pagina Tavoli) toccare la piantina fuori dai tavoli toglie la selezione,
  come già nella piantina della serata. Vale solo se il tocco comincia fuori dai tavoli e non diventa un
  trascinamento (`premutoFuori` in `Piantina`). Verificato nel browser. 243 test.

## Assegnazione divisa: sopra in automatico, sala tavoloni a mano (2026-12-08, dal titolare)

La sala tavoloni va prima disposta per la serata, poi si danno i tavoli: per questo l'assegnazione automatica
non la usa mai (né il tasto, né l'importazione dall'agenda, né il controllo nel modulo).
- Tasto "Assegna sala principale e saletta (N)" in Serata, Prenotazioni e Piantina.
- Con la sala giù aperta, i gruppi dalla soglia "gruppo grande" in su (minimo 4) non vengono toccati: finiscono
  nella lista "Da sistemare giù" e il tavolo si dà a mano trascinandoli sulla piantina. Con la sala giù chiusa
  si cercano sopra come prima.
- Logica: `daSistemareGiu` in `src/logic/assegnazioneTavoli.ts`; `assegnaTutte` restituisce anche `perGiu`.
- Prova a locale pieno (dati finti al 26/12): 20 prenotazioni piccole (56 persone) sopra, 19 sistemate, 1 resta
  senza tavolo perché sopra è pieno; 5 gruppi (41 persone) nella lista "Da sistemare giù".

## Tavolo unito intero, sedie verdi giù, "Togli i tavoli di questa sala" (2026-12-08, dal titolare)

- Trascinando (o toccando) una prenotazione su un tavolo unito si prende tutto il blocco, se è libero: doppi e
  unioni con i tavoli attaccati (`tavoliDaSpostareInsieme`). Così le sedie si dispongono attorno a tutto il
  tavolo unito, non su metà.
- Sala tavoloni: solo sedie verdi senza braccioli (`SOLO_NELLA_SALA_TAVOLONI` in `src/logic/sedie.ts`). Se
  mancano si portano giù da sopra solo quelle; anche le sedie scelte a mano giù sono di quel tipo, e la scheda
  delle sedie offre solo quello (più il seggiolone).
- Accanto a "Togli tutti i tavoli" c'è "Togli i tavoli della <sala che si vede>": solo quella sala, chi è già
  arrivato resta al suo tavolo.

## Tavoli uniti contati come uno, ricerca della prenotazione (2026-12-08, dal titolare)

- Contatore "tavoli liberi" della Serata: i tavoli uniti contano come uno (doppi, unioni frequenti con i tavoli
  attaccati, tavoli dati insieme alla stessa prenotazione). Es. 20 tavoli, 10 + 9 uniti per un gruppo → 19.
  Un doppio con le metà a prenotazioni diverse conta ancora due. Logica: `unitaTavoli` in `src/logic/serata.ts`.
- Ricerca nella Serata: campo "Cerca una prenotazione per nome o telefono" sopra le colonne; filtra le righe (che
  mostrano il tavolo), senza maiuscole né accenti; il telefono dalle 3 cifre in su; con il doppio turno guarda
  tutti e due i turni. Logica: `corrispondeRicerca` in `src/logic/serata.ts`.

## Clienti senza prenotazione e senza nome (2026-12-08, dal titolare)

- Il nome nel modulo è facoltativo: se resta vuoto la prenotazione si salva come "Senza nome" (`SENZA_NOME`,
  `nomeOSenzaNome` in `src/logic/clienti.ts`). Lo schema non cambia: nel database il nome c'è sempre.
- "Senza nome" non diventa un cliente noto (niente suggerimenti, niente conteggio delle volte).
- Sul tavolo nella piantina si scrive "S.N." (`nomeSulTavolo`), anche sui tavoli uniti.
- Nella Serata di oggi c'è il tasto "Senza prenotazione": apre il modulo già con stato "Arrivato" e l'ora di
  adesso. Resta anche "Clienti senza prenotazione" toccando un tavolo libero nella piantina.

## Tavoli con due prenotazioni nel doppio turno (2026-12-10, dal titolare)

- Con il doppio turno, nella piantina della serata un tavolo occupato nel turno visto che ha anche una prenotazione
  (diversa) nell'altro turno ha il segno "2 turni": una pillola neutra nell'angolo in alto a destra (sullo schermo,
  anche con la sala girata), una volta sola per tavolo unito, doppio o con lo stesso numero.
- Chi resta tutta la sera è una prenotazione sola: niente segno. Il lettore di schermo dice anche chi c'è
  nell'altro turno ("prenotato anche al 2° turno: Bianchi alle 21:30").
- Logica: `prenotazioniAltroTurno` in `src/logic/serata.ts` (con test); disegno: prop `dueTurni` di `Piantina`.
- Piantina del 1° turno: quando chi era sul tavolo è "andato via", sul tavolo si vede già la prenotazione del
  2° turno (da arrivare o arrivata, con il suo nome e colore). Toccandolo si passa al 2° turno con quella
  prenotazione aperta; dal 1° turno non si trascina. Se nel frattempo si siede un altro cliente del 1° turno, si
  vede lui. Solo "andato via": con "non presentati" il tavolo resta libero per il 1° turno.
  Logica: `secondoTurnoDopoAndatiVia` in `src/logic/serata.ts` (con test).

## Tavolo più piccolo o più grande quando cambiano le persone (2026-12-10, confermato dal titolare)

- Modificando una prenotazione che ha già il tavolo (stessi tavoli, persone o seggioloni cambiati, in attesa o
  arrivata), prima di salvare il modulo chiede:
  - **in meno:** "Stacco il tavolo 8? Restano 6 posti." se quello che resta basta con i posti ideali;
  - **in più e i posti ideali non bastano:** "Aggiungo il tavolo 8, libero e attaccato?"; se non c'è un tavolo
    libero adatto: "Salva e apri la piantina" (si apre con la prenotazione scelta, in Serata e in Prenotazioni).
  - Sempre anche "No, lascia il tavolo così".
- Si stacca sempre un pezzo in fondo alla fila (gli altri restano uniti), il meno possibile; a parità resta il
  tavolo più in alto nell'ordine (es. il 10). I doppi (4, 5, 6, 7) e il 10 + 9 non si dividono mai.
- Si aggiungono al massimo due pezzi liberi (anche nell'altro turno per chi resta tutta la sera), centrali e in
  fila; i tavoli a muro mai. Sala tavoloni: un tavolo libero qualsiasi dello stesso verso, prima il più vicino.
- Sulla piantina, nella scheda della prenotazione, tasto "Stacca il tavolo 8" quando ci starebbero comodi con un
  tavolo in meno.
- Logica: `src/logic/ridimensiona.ts` (`proponiRimpicciolimento`, `proponiIngrandimento`, `nomeTavoliCambiati`), con test.

## Tempo a tavola nelle statistiche (2026-12-10, dal titolare)

- Statistiche: contatore "a tavola in media" e grafico "Tempo a tavola per tavolo (media)", dal più lungo, con tra
  parentesi su quante prenotazioni è calcolato. Tavoli uniti contati come combinazione ("10 + 9"), come in
  "Tavoli più usati".
- Si misura da "Arrivati" (`arrivatoAlle`) ad "Andati via" (`andatoViaAlle`): solo le prenotazioni segnate
  "andati via". Tempi sotto 10 minuti o sopra 5 ore non si contano (tasti sbagliati, "Andati via" il giorno dopo).
- Seconda card "Tempo a tavola per numero di persone (media)": "2 persone 1 h 18 min (2)", dai gruppi più piccoli.
- Logica: `minutiATavola`, `testoDurata`, `durataMedia`/`duratePerTavolo`/`duratePerPersone` in
  `src/logic/statistiche.ts`, con test.

## Passa i dati tra tablet e telefono con i QR animati (2026-12-10, deciso dal titolare)

- Impostazioni → "Passa i dati": i due dispositivi (un Android e un iPhone) si inquadrano a vicenda con una serie
  di codici QR, **senza wifi né internet**, e passa **solo quello che manca, in tutti e due i sensi**
  (anche le prenotazioni prese dal telefono).
- **In un verso solo** (dal titolare: "il telefono prende i dati dal tablet"): su chi ha i dati «Manda», sull'altro
  «Ricevi» e si inquadra; nient'altro. Si sceglie «Da oggi in poi» (predefinito; fino alle 6 conta la serata di
  ieri) o «Tutte». Chi riceve aggiunge quelle che mancano e prende le modifiche più recenti (`datiDal`).
- **In tutti e due i sensi:** A «Scambia» mostra il riassunto → B «Ricevi» e mostra i dati che ad A mancano →
  A li riceve e mostra quelli che mancano a B → B li riceve: "Fatto". Alla fine: "Ricevuto: 3 prenotazioni
  nuove, 1 aggiornata, 1 eliminata".
- Riassunto: un'impronta per mese (hash di id e ora di modifica di prenotazioni, serate, eliminazioni); si
  mandano tutti i dati dei mesi con l'impronta diversa. Unione: vince la modifica più recente; una prenotazione
  eliminata sparisce anche dall'altra parte (se non è stata cambiata dopo); le date di modifica restano quelle
  originali.
- **Passano:** prenotazioni, serate (turni e sale della sera), eliminazioni. **Non passano:** piantina di sempre,
  unioni, impostazioni: ognuno tiene le sue.
- **Schema 28:** archivio `eliminazioni` (prenotazioni eliminate e serate rimesse come prima) e
  `Serata.modificataIl` (facoltativo). I backup della versione 27 si importano ancora (senza eliminazioni).
- Codici: JSON compresso (deflate) in Base45, fotogrammi `GT:<id>:<n>:<totale>:…` da 560 caratteri, 5 al
  secondo, in giro finché l'altro li ha tutti. Fotocamera: lettore del browser su Android, jsQR su iPhone.
  Dipendenze nuove: `qrcode-generator`, `jsqr`. Dati ricevuti controllati come un backup.
- Servono le due app alla stessa versione (altrimenti lo dice) e il permesso della fotocamera.
- Logica: `src/logic/sincronia.ts` e `src/logic/qrAnimato.ts`, con test; interfaccia `src/ui/PassaDati.tsx`,
  `src/ui/QrAnimato.tsx`. Provato nel browser (codice letto con jsQR, 18 prenotazioni in 4 codici); la
  fotocamera vera va provata sui due telefoni.

## Revisione con impeccable e prime 5 correzioni (2026-12-10, dal titolare)

- Skill impeccable scaricata da GitHub (`pbakaus/impeccable`) e installata in `~/.claude/skills/impeccable` solo
  con le istruzioni (SKILL.md e reference): il suo programma (scarica ed esegue un eseguibile) non è installato.
- Revisione dell'app: 26/40 (Nielsen), 22 punti trovati. Corretti i 5 più gravi:
  1. Contatore della Serata "a tavola" (`personeATavola`: solo chi è arrivato e non è andato via) al posto di
     "arrivate", che contava anche gli andati via.
  2. Tasti di stato alti 48 px, "Non presentati" in fondo alla riga, barra "Annulla" per 8 secondi dopo ogni
     cambio di stato (rimette la prenotazione com'era); "Annulla" sulle righe diventa "Rimetti in attesa" /
     "Sono ancora qui".
  3. Prenotazioni: spegnere il doppio turno con prenotazioni al 2° turno chiede conferma (dice quante e chi).
  4. Modulo: il giorno sotto il titolo; in modifica (prenotazione in attesa) "Sposta a un altro giorno": il
     tavolo si toglie, il turno si ricalcola con i turni di quel giorno, torna in attesa.
  5. Terracotta solo sull'azione principale (vedi DESIGN_SYSTEM.md).
- Da fare (dalla revisione, non ancora deciso): Serata sul telefono (metà schermo di intestazione, colonne a
  schede), barra in basso coperta dalla piantina nella pagina Tavoli sul telefono, orari e data tagliati in
  Prenotazioni sul telefono, nomi minuscoli sui tavoli della piantina, densità delle righe su tablet, nomi dei
  tasti diversi dai titoli delle viste, salvataggio automatico o con "Salva" non uniforme, promemoria del backup
  durante il servizio, "Proposto" e "Scelto" quasi uguali, piccoli testi (es. "20 tavoli fisici").

## Revisione impeccable: tutti gli altri punti (2026-12-10, dal titolare)

- Corretti tutti i punti rimasti della prima revisione (vedi DESIGN_SYSTEM.md, «Seconda revisione impeccable»):
  telefono (menu coperto, campi tagliati, Serata a schede, turno e zoom della piantina), piantina (Proposto
  tratteggiato, nomi più grandi, avviso «numeri di stasera», niente proposta del tavolo attuale), Serata tablet
  (righe più basse, colonne 2:1, «tutta la sera» nel 2° turno), nomi dei tasti, salvataggio automatico delle
  impostazioni delle serate, promemoria del backup fuori dal servizio (`inServizio` in `logic/backup.ts`, con test),
  Passa i dati (tre scelte, Indietro, Fine in alto), statistiche (5 numeri, giorni vuoti nascosti, «Tavolo N»),
  calendario, testi, regole CSS doppie tolte. Modulo: Telefono subito dopo il Nome.
- Seconda revisione: 30/40 (prima 26/40); contrasto, nomi accessibili e campi tagliati a zero. Corretta la
  regressione trovata (tavolo di chi resta tutta la sera diverso tra riga e piantina nel 2° turno:
  `postoPrenotazione` ora riceve il turno visto) e i ritocchi piccoli.
- I punti rimasti sono stati fatti dopo, su richiesta del titolare (vedi sotto).
## Serata sul telefono più compatta (2026-12-10, scelta del titolare)

- Tasti su una riga (frecce, Oggi, Piantina, «Altro» con Senza prenotazione e Disponi i tavoli), «+» per la
  nuova prenotazione accanto alla ricerca, contatori su una riga: la prima prenotazione parte a 369 px su 812
  (prima 459). Sul tablet nulla cambia.

## Ultimi punti della revisione (2026-12-10, «fai tutte le modifiche» del titolare)

- Piantina della Serata senza «Assegna sala principale e saletta» / «Togli i tavoli…» (prop `azioniDiMassa`):
  si usano da Prenotazioni → Tavoli, prima del servizio. «Assegna…» compare solo se c'è qualcosa da assegnare.
- «Disponi i tavoli» serve solo a disporre: tolta la modalità «Assegna le prenotazioni» (doppione della
  Piantina). Nella vista di assegnazione il turno sta sempre sotto le schede delle sale, a ogni larghezza.
- Serate future: niente tasti di stato (Arrivati, Non presentati…), solo «Modifica».
- Prenotazioni riprende il giorno guardato poco fa in Serata o Prenotazioni (`logic/dataVista.ts`, solo in
  memoria, vale 3 ore). La Serata parte sempre da stasera.
- Pagina Tavoli: piantina a tutta larghezza (la sala lunga si gira in orizzontale), dettagli del tavolo sotto.
- Telefono: menu in basso a 12 px con «Prenot.» e «Impost.»; contatore «liberi» senza totale; Seggioloni largo
  come Persone; legenda dell'editor senza «Libero»; «Tema» con titolo come le altre schede.

## Disponi i tavoli: lista delle prenotazioni con assegnazione (2026-12-10, richiesta del titolare)

- In cima al pannello di «Disponi i tavoli» (`ui/PrenotazioniDaDisporre.tsx`): le prenotazioni del turno,
  «Senza tavolo» (i gruppi grandi prima) e «In <sala>». Si tocca una prenotazione, si selezionano nella piantina
  il tavolo o i tavoli da unire (i doppi si prendono interi), «Assegna» le dà quei tavoli; «Togli il tavolo».
  Mostra posti e «stretti»/«posti insufficienti»; non assegna tavoli già occupati nel turno. Chi resta tutta la
  sera, nel 2° turno, non si tocca (si sistema dal 1°). Scelta del titolare: vedere e assegnare lì.

## Terza revisione impeccable (2026-12-11) e correzioni («correggi tutto» del titolare)

- Revisione: 29/40 (seconda 30/40), perso un punto per i numeri diversi in «Disponi i tavoli». Misure: pagine
  pulite (contrasto, testi tagliati, bersagli, nomi accessibili), problemi solo sulle piantine.
- «Disponi i tavoli»: la piantina usa i numeri del turno (`numeriTurno`, gli stessi della lista e della
  Piantina); i tavoli presi nel turno si vedono «prenotati» (legno) e i liberi neutri; i tavoli della
  prenotazione scelta sono tratteggiati; con posti che non bastano «Assegna lo stesso» neutro con conferma;
  «Annulla l'ultima modifica» resta in cima al pannello; nomi scuri sul legno (prima crema, contrasto 2).
  Sul telefono il riquadro per assegnare sta fisso in basso.
- Liste «Senza tavolo / Con il tavolo» con gli stessi titoli, testi e avviso «posti insufficienti» ovunque.
- Prenotazioni → Tavoli: «Togli i tavoli…» in fondo al pannello e neutri (con la conferma).
- Schede delle sale che scorrono di lato senza accavallarsi; «Oggi» dopo le frecce anche in Calendario e
  Prenotazioni sul telefono; «questa sera» al posto di «stasera» (vale anche per le serate future).
- Modulo: il tasto del turno corrispondente all'orario è evidenziato. Statistiche: «non presentati · N
  prenotazioni» solo se ce ne sono.
- Telefono: fuori da oggi il tasto «Disponi» diretto al posto di «Altro» (che ha la freccia); sulle serate
  future «Modifica» accanto alle persone; in Prenotazioni impostazioni della serata chiuse in una riga e
  «Importa» lì dentro (prima prenotazione a 415 px, prima circa 650).
- Piantina: sui tavoli pronti per il 2° turno l'orario prima del nome; scritte degli ambienti grandi quanto
  ci stanno (18–32); descrizioni per il lettore di schermo «Tavolo 9, di solito 8».
- Restano: numeri dei tavoli piccoli nella piantina di «Disponi» sul telefono, bersagli dei tavoli < 44 px
  sulle piantine (dipendono dallo zoom), selettore del turno `button` nella Serata e `tab` nella Piantina.
- Calendario (2026-12-11, richiesta del titolare): caselle tutte della stessa misura (altezza fissa 108 px sul
  tablet, 64 sul telefono; prima 88/95/117 secondo il contenuto). «20 pers.» su una riga; sul telefono solo il
  numero.
- «Disponi i tavoli» (2026-12-11, richiesta del titolare): toccando un tavolo non si vedono più «Numero fisso»,
  «Unibile in automatico» e «Il suggerimento può usarne una parte»: sono regole della piantina di sempre e si
  cambiano dalla pagina Tavoli. Nella serata restano numero, posti, Ruota e Togli.
- Tavoli uniti, lato corto o lato lungo (2026-12-11, richiesta del titolare): nel pannello dei tavoli uniti
  (pagina Tavoli e «Disponi i tavoli») il tasto «Attacca dal lato lungo» / «Attacca dal lato corto» li
  riattacca dall'altro lato senza staccarli (`riattacca` in `logic/piantina.ts`, con test). Regola del
  titolare: o tutti dal lato lungo o tutti dal lato corto, mai mezzo e mezzo; se sono in versi diversi si
  offrono tutti e due e i tavoli si girano come quello di mezzo. Anche «Unisci» gira i tavoli in versi diversi.
  I posti delle sale con unioni libere (tavoloni) si ricalcolano da soli; quelli delle unioni salvate no.
