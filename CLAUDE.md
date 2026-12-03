# Istruzioni per Claude

- All'inizio di ogni sessione leggi `PROGRESS.md`: stato delle fasi, decisioni prese e cosa manca.
- Alla fine di ogni fase (o argomento) aggiorna `PROGRESS.md`, poi ricorda una volta che si può usare `/clear`.
  Non suggerirlo mentre un problema è ancora aperto.
- Lavora per fasi e chiedi conferma prima di cambiare struttura, stack o logica di assegnazione dei tavoli.
- Interfaccia e testi in italiano.
- Grafica: segui `DESIGN_SYSTEM.md` e aggiornalo quando l'utente dà nuove indicazioni sullo stile.
- Tutto l'accesso ai dati passa da `src/data/repository.ts` (interfaccia `Dati`). Logica pura in `src/logic/` con test Vitest.
- Cambi allo schema dati: aumenta `VERSIONE_SCHEMA` e aggiungi una migrazione; non modificare quelle esistenti.
- Sicurezza: niente `innerHTML`/`dangerouslySetInnerHTML` con dati dell'utente, valida ogni input e ogni backup,
  nessun segreto nel repository (è pubblico), salva solo i dati necessari.
- Dipendenze: il minimo indispensabile. Tieni `package-lock.json` nel repository.
- Prima di consegnare: `npm test`, `npm run typecheck`, `npm run build`.
