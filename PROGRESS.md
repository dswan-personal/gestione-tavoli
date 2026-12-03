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
| 6 | Offline (PWA), pubblicazione su GitHub Pages, revisione di sicurezza | ⏳ |

## Stack

- Vite 8 + TypeScript 7 + Preact 11. CSS scritto a mano con variabili (`src/styles/`).
- Dati: IndexedDB tramite `idb`. Test: Vitest + `fake-indexeddb`.
- `vite-plugin-pwa` verrà aggiunto nella fase 6.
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
  (aggancio a 5 cm, un doppio si sposta intero), ruota, nome/posti/unibile, disattiva, elimina (solo se mai usato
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
  Importazione: file ≤ 20 MB, JSON valido, solo campi conosciuti (gli altri scartati), ogni record validato,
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
- 21 sedie nere con braccioli, 15 sedie verdi con braccioli, sedie verdi senza braccioli (numero ancora da sapere).
- 3 seggioloni. Una prenotazione deve poter essere "3+1": 3 persone + 1 seggiolone. **Il seggiolone conta come
  un posto** (confermato): un 3+1 occupa 4 posti, e non si possono usare più di 3 seggioloni nello stesso turno.
- Sedie nere standard (confermato): tavolo 7 → 6, tavolo 8 → 2, tavolo 9 → 2, tavolo 10 → 3, ogni tavolo della
  saletta → 2. Totale 21, quindi tutte le nere. Le verdi sono ai tavoli a muro.
- Quando si uniscono i tavoli si contano anche le sedie usate; nei tavoli grandi si cerca per quanto possibile
  di usare sedie dello stesso colore.
- Il tavolo 8 arriva a 3 persone al massimo (come 9 e 10).

### Saletta (dati dell'utente, 2026-12-03)
- Sala piccola, di forma circolare, subito a sinistra dell'ingresso. L'utente manderà una foto.
- 4 tavoli da 2, un po' più lunghi di quelli della sala principale, tutti con sedie nere.
- Si possono unire solo tra di loro, ma non succede quasi mai.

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
  selezione con contorno terracotta. Verificato nel browser in tema chiaro e scuro.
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

## Prossima sessione: da fare per primo

- Le fasi 2–4 non sono ancora committate: chiedere all'utente se fare il commit.
- Chiedere all'utente:
  1. Come sono disposte le sedute dei doppi 4 e 5. Anche il 4 è accanto a una colonna.
  2. Se vanno bene le scelte fatte in autonomia: ritardo dopo 15 minuti, promemoria del backup dopo 7 giorni,
     periodi delle statistiche, Calendario come voce di menu a sé.
  3. Fase 5: quale approccio di design usare (skill frontend-design?).
  4. Fase 6: se aggiungere `vite-plugin-pwa` e pubblicare su GitHub Pages.
- Cose che l'utente deve ricontrollare nell'app:
  - Le sedie dei tavoli d'angolo 1, 3, 11, 13, 14 e 16 (per l'11 il bar fa da colonna).
  - Le posizioni dei tavoli nella pagina Tavoli. Si spostano trascinandoli.
  - Il suggerimento dei tavoli con qualche prenotazione di prova: coppie, gruppi da 8 o più, sala sotterranea
    aperta e chiusa.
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
