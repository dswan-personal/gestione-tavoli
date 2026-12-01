# PROGRESS – App prenotazioni pizzeria

Da leggere all'inizio di ogni sessione. Aggiornare alla fine di ogni fase.

## Stato delle fasi

| Fase | Contenuto | Stato |
|---|---|---|
| 1 | Struttura e dati | ✅ completata (2026-12-01) |
| 2 | Tavoli (piantina modificabile) e prenotazioni con suggerimento | ⏳ da fare |
| 3 | Vista serata | ⏳ |
| 4 | Statistiche, calendario e backup | ⏳ |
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
  data/      tipi.ts (modello), schema.ts (versione schema), migrazioni.ts, datiIniziali.ts (sala principale),
             repository.ts (interfaccia Dati + implementazione IndexedDB), persistenza.ts, index.ts (getDati)
  logic/     date.ts (date, orari, turni), validazione.ts (+ test)
  ui/        Icone.tsx
  pages/     Serata, Tavoli (elenco provvisorio), Segnaposto per le altre sezioni
  styles/    variabili.css (temi scuro/chiaro), globale.css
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
- Le sedute per lato in `datiIniziali.ts` sono provvisorie: i tipi di sedie verranno definiti più avanti.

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

### Altro
- `base: './'` in Vite: da verificare nella fase 6 con il service worker e GitHub Pages.
- Git configurato con nome "Davide Swan". Il repository sarà pubblico.

## Cosa manca / in sospeso

- Piantine della sala festa e della sala sotterranea (il modello supporta già più sale).
- Tipi di sedie diverse: l'utente li fornirà più avanti.
- Fase 2: piantina modificabile (trascina, ruota, unisci/dividi), gestione tavoli e unioni, inserimento prenotazioni,
  logica di assegnazione in `logic/assegnazioneTavoli.ts` con test.
- Prima della fase 5: valutare la skill frontend-design (consigliata) e, se l'utente vuole, verificare "impeccable".
