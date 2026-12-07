# Come tornare a una versione precedente dell'app

Questa guida serve se un aggiornamento ha rotto qualcosa. Si segue da soli, con il browser e l'account GitHub:
non servono Claude né programmi da installare.

## Prima di tutto: sul tablet puoi non aggiornare

Quando c'è una versione nuova, l'app mostra in basso **«Nuova versione disponibile»** con *Aggiorna* e
*Più tardi*. Finché non tocchi *Aggiorna*, il tablet continua a usare la versione che ha, anche senza internet.

Consiglio: prova la versione nuova sul computer (aprendo l'indirizzo dell'app) e aggiorna il tablet solo quando
sei sicuro, **mai prima del servizio**.

La versione in uso è scritta in **Impostazioni → Versione dell'app**, per esempio `2026-12-07 · ff47f3e`:
la data e il **codice** della modifica. Il codice serve qui sotto.

## Tornare indietro, passo per passo

### 1. Trova il codice della versione buona

1. Apri <https://github.com/dswan-personal/gestione-tavoli> ed entra con il tuo account.
2. Sopra l'elenco dei file, tocca **«Commits»** (l'orologio con un numero). Compare l'elenco delle modifiche,
   dalla più recente, ognuna con la sua descrizione in italiano e la data.
3. Trova l'ultima modifica **prima** di quella che ha rotto qualcosa. A destra c'è il suo codice di 7 caratteri
   (per esempio `eba5152`): tocca l'icona di copia accanto.

### 2. Ripubblica quella versione

1. Nel repository apri la scheda **«Actions»**.
2. A sinistra scegli **«Pubblica su GitHub Pages»**.
3. A destra tocca **«Run workflow»**. Lascia il ramo `main`, incolla il codice nel campo **versione** e tocca
   il pulsante verde **«Run workflow»**.
4. Aspetta qualche minuto: quando la riga in cima diventa verde (✓) la versione è pubblicata. Se diventa rossa,
   aprila: il messaggio dice cosa non va (di solito un codice copiato male).

In alternativa: in **Actions → «Pubblica su GitHub Pages»** apri la pubblicazione della versione buona e tocca
**«Re-run all jobs»**. Fa la stessa cosa.

### 3. Aggiorna il tablet

Apri l'app sul tablet (con internet). Dopo poco compare **«Nuova versione disponibile»**: tocca *Aggiorna*.
È la versione di prima, anche se l'avviso la chiama «nuova». In **Impostazioni → Versione dell'app** controlli
che il codice sia quello giusto.

## Se compare «Questi dati vengono da una versione più nuova dell'app»

Succede quando la versione annullata aveva cambiato il formato dei dati. Prima di cambiarlo l'app ne fa sempre
una copia in automatico (tiene le ultime 3). La schermata propone **«Ripristina la copia»**:

- ripristinandola torni ai dati di quel momento;
- **quello che è stato inserito dopo l'aggiornamento si perde** (prenotazioni nuove o modificate): se serve,
  annotalo prima.

Se non c'è una copia utilizzabile, l'app propone di ricominciare con i dati vuoti; poi carichi un file di backup
da **Impostazioni → Backup → Ripristina da un backup**. Per questo conviene fare il backup ogni settimana.

Attenzione: questa protezione c'è solo nelle versioni che hanno la voce **Impostazioni → Versione dell'app**
(aggiunta a dicembre 2026). Una versione più vecchia, se trova dati più nuovi, non si apre: torna a una versione
che ha quella voce.

## Da sapere

- Ripubblicare una versione vecchia **non cancella** le modifiche dal repository: restano nell'elenco dei
  Commits. Se qualcuno carica una modifica nuova su `main`, viene pubblicata l'ultima versione, con il problema
  se non è stato corretto.
- Per tornare all'ultima versione basta **«Run workflow»** con il campo *versione* vuoto.
- I dati stanno solo sul tablet: GitHub contiene il programma, mai le prenotazioni.
