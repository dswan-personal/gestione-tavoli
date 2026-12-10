# Design system – 23 Pizzeria

Regole grafiche dell'app. Valgono per ogni pagina nuova e per ogni modifica alla grafica.

**Fonte:** il design system "23 Pizzeria" creato dal titolare con Claude Design (artefatti "23 Pizzeria",
"23 Pizzeria — Nuove proposte", "23 Pizzeria — Icone", dicembre 2026). I valori precisi stanno in
`src/styles/variabili.css` (token tradotti nei nomi dell'app), le icone in `src/ui/iconeDati.ts`, il marchio in
`src/ui/logo.ts`. Qui si spiega il perché, insieme alle regole della piantina date a voce dal titolare.

## Principi

- **Si legge al volo.** In servizio lo schermo si guarda per un secondo: numeri dei tavoli grandi, stati chiari,
  poco testo.
- **Il tema scuro è quello principale** ("Serata"): la sera la sala è in penombra. Il chiaro ("Giorno") serve per
  preparare le serate. Le installazioni nuove partono in scuro.
- **Il colore ha un significato.** Terracotta = azione e selezione. Salvia = arrivato. Corallo = in ritardo o
  problema. Rovere = tavoli e attesa. Mai come decorazione.
- **Mai solo colore.** Ogni stato ha anche un'icona e un'etichetta: terracotta e corallo hanno toni vicini.
- **Dita, non mouse.** Tutto ciò che si tocca è alto almeno 48 px.
- **La piantina somiglia alla sala vera**, così i camerieri la riconoscono a colpo d'occhio.
- **Niente decorazioni:** niente bagliori, ombre colorate, emoji, oggetti "per abbellire".

## Colori

| Ruolo | Scuro / Chiaro | Da dove viene | Uso |
| --- | --- | --- | --- |
| Sfondo, superfici | `#141716` · `#1C201F` · `#252A28` / `#F5F1EA` · `#FFFFFF` · `#ECE6DC` | pavimento antracite, intonaco avorio | sfondo, card, campi |
| Testo | `#F3EEE7`, secondario `#A9A49C` / `#1D201F`, `#5C5852` | — | testo principale e secondario |
| Terracotta | `#D9774E` / `#AE4F2B` | mattone delle volte | azione principale (una per schermata), selezione, focus |
| Salvia | `#A7C29D` / `#4E6F48` | sedie e pareti verdi | ARRIVATO: riga su salvia tenue, spunta |
| Corallo | `#EC7A66` / `#B83A28` | rosso del poster | IN RITARDO, conflitti, errori: sempre con icona |
| Rovere | `#C9A272` / `#8A6534` | legno dei tavoli | piano dei tavoli, attesa, avvisi leggeri |
| Bosco | `#2E5246` | piastrelle del bancone | identità (icona chiara) |
| Petrolio | `#5FA3AB` / `#1F6670` | carta da parati | colore della saletta |

- **Sale:** principale = terracotta, sala tavoloni = salvia, saletta = petrolio. Colorano la scheda della sala
  e il bordo della piantina.
- La voce attiva del menu ha il **segno dell'evidenziatore** (salvia scuro `#5E7D58` / salvia `#A7C29D`)
  sotto l'etichetta, come nell'animazione d'apertura.
- Ogni colore funziona in tutti e due i temi: se ne serve uno nuovo, va in `variabili.css` per entrambi.

## Caratteri

- **Outfit** per titoli, nomi delle sale, numeri dei tavoli, orari delle liste. **Inter** per il testo
  dell'interfaccia. Salvati nel progetto (`src/assets/fonts`, licenza OFL), funzionano offline.
- Scala: display 40, h1 28 (600), h2 22 (500), numero del tavolo 32 (600) · testo 16, piccolo 14, etichetta 13.
- Orari e coperti con cifre tabulari, così le colonne restano allineate.

## Spazi e forme

- Griglia da 4 px. Raggi: 6 (chip, campi), 10 (bottoni, righe, tavoli), 16 (card e pannelli), pillola (chip
  dei tag, con parsimonia).
- Anello di focus terracotta, 2 px con 2 px di distacco.
- **Elementi dello stesso livello allineati** (indicazione del titolare): campi affiancati della stessa
  importanza hanno la stessa larghezza e stanno alla stessa altezza, anche se un'etichetta va a capo
  (`.griglia-campi`: colonne uguali, campi allineati in basso). Etichette brevi; le spiegazioni vanno nel testo
  sotto. Nessun campo deve risultare sproporzionato sul telefono: gli orari hanno la stessa forma degli altri
  campi anche su Safari.

## Icone

- Set unico disegnato per l'app: tratto 1,75 su griglia 24, angoli arrotondati come Outfit
  (`src/ui/iconeDati.ts`, componente `Icona`). Serata = forno acceso, Banco pizza = pala, Menu fisso = piatto e
  posate, sedute viste dall'alto.
- Le icone di stato usano i colori del sistema: salvia per arrivato, corallo per il ritardo.
- Annulla = freccia che torna indietro a uncino (aggiunta 2026-12-08 con lo stesso tratto), nel pulsante
  "Annulla l'ultima modifica" in cima al pannello dell'editor delle sale: sempre visibile, spento se non c'è niente da annullare.

## Apertura e icona dell'app

- **Animazione d'apertura B "L'evidenziatore"** (circa 3 secondi, a ogni apertura): su una pagina d'agenda il
  segno salvia passa e scopre il marchio "2Ɛ", poi la spunta. Chiara o scura come il tema. Un tocco la salta;
  con "riduci movimento" del dispositivo non parte.
- **Icona B:** segno salvia dietro il marchio, chiara su avorio o scura su antracite (`public/icona.svg`, segue il
  dispositivo).
- Il marchio viene dalle forme dell'artefatto (`src/ui/logo.ts`): non ridisegnarlo a mano.

## Componenti

- **Serata, layout A (scelto dal titolare):** due colonne a tutta pagina, "Da arrivare" e "Arrivati", che
  scorrono ognuna per conto suo; "Non presentati" e "Andati via" chiusi in fondo alle colonne. La piantina
  non sta più accanto (troppo piccola per leggerla): si apre a schermo intero con "Piantina" o toccando il
  numero del tavolo di una riga, con a destra il dettaglio del tavolo scelto. Si chiude con "Fine" o Esc.
- **Righe della serata sempre aperte:** orario, nome (con le icone dei tag) e numero del tavolo grandi; sotto
  persone, note e telefono; poi i tasti (Arrivati / Non presentati, poi Andati via; Modifica sempre).
  In attesa: riga neutra. Arrivati: riga salvia tenue con la spunta. In ritardo: riga corallo tenue con
  l'orologio e i minuti. Il numero di persone si cambia da Modifica.
- **Contatori della Serata:** una riga sottile; i contatori grandi restano nelle Statistiche. I tavoli uniti (doppi, unioni attaccate,
  tavoli dati insieme a una prenotazione) contano come un tavolo solo.
- **Ricerca nella Serata:** campo con la lente sopra le colonne (nome o telefono); filtra le righe, che mostrano
  già il numero del tavolo; con il doppio turno cerca in tutti e due. Esc o "Mostra tutte" la svuotano.
- **"Assegna sala principale e saletta (N)"** compare come avviso con il tasto in cima alla Serata e alla lista Prenotazioni
  quando ci sono prenotazioni senza tavolo.
- **Backup:** niente riquadri fissi nelle pagine; un dialogo all'apertura dell'app se l'ultimo backup ha più
  di 7 giorni ("Fai il backup" / "Più tardi").
- **La Serata sta tutta nello schermo** del tablet: le colonne scorrono, la pagina no.
- **Tag della prenotazione:** chip a pillola con icona (menu fisso, giro pizza, senza glutine, compleanno, da non
  riprendere). Attivo: salvia tenue; "da non riprendere" in corallo. Avviso del numero segnato: riquadro corallo
  tenue con icona, data e motivo; non blocca il salvataggio.
- **Terracotta pieno solo per l'azione principale della vista** (es. "Nuova prenotazione"), una per vista
  (revisione impeccable, 2026-12-10). "Fine" e "Chiudi" delle viste a tutto schermo sono neutri; nelle righe
  della Serata "Arrivati" è salvia (contorno e testo), "Andati via" neutro; nella scheda della piantina
  "Arrivati" resta pieno. Barre dei grafici e numeri del calendario in colori neutri: i dati non sono azioni.
- **Tasti di stato:** alti 48 px; "Non presentati" in fondo alla riga, lontano da "Arrivati". Dopo ogni cambio
  di stato compare per 8 secondi una barra in basso "Bianchi: arrivati · Annulla" (sopra il menu sul telefono).
  "Annulla" sulle righe ora si chiama "Rimetti in attesa" (o "Sono ancora qui" dopo "Andati via").
- **Modulo prenotazione:** sotto il titolo sempre il giorno ("giovedì 17 dicembre").
- **Conferme:** mai `confirm()` del browser: `PulsanteConferma` fa comparire la domanda nella pagina.
- **Viste a tutto schermo** (es. "Modifica sale"): intestazione sottile con titolo, modi e "Fine". Esc chiude.
- **Passa i dati (QR animati):** vista a tutto schermo; all'inizio tre scelte grandi e neutre, uguali tra loro (Mando i dati / Ricevo i dati / Scambio in tutti e due i sensi), ognuna con una riga di spiegazione; in alto «Indietro» (dopo la scelta) e «Chiudi»/«Fine»; poi un passo alla volta al centro (titolo numerato, codice o
  fotocamera, una riga di spiegazione, un tasto principale). Il QR è sempre nero su bianco con il margine
  bianco, anche col tema scuro, il più grande possibile; sotto "Codice 2 di 5". Mentre si legge: "Letti 3
  codici su 5…" e una barra di avanzamento in terracotta.
- **Testi:** italiano, diretto, da sala ("Arrivato", "In attesa", "Tav. 18 · 4 coperti"). Niente punti
  esclamativi, niente emoji.

## Piantina

- **Misure in centimetri**, vicine alla sala vera. Tutti i tavoli della sala principale sono 70×70 cm.
- **Tavoli:** piano di rovere quando è apparecchiato (in attesa), salvia quando sono arrivati, corallo tenue con
  bordo corallo in ritardo, neutro con bordo di rovere quando è libero; il tavolo scelto ha il bordo terracotta
  spesso. Nell'editor i tavoli sono tutti di rovere. Numeri in Outfit, scuri sul legno.
- **I tavoli sono la cosa più importante:** nelle piantine della serata si disegnano più grandi del vero (fino al
  25%), con numeri grandi. Nell'editor restano a grandezza vera.
- **Niente si sovrappone mai:** l'ingrandimento si ferma prima che due gruppi si tocchino; nell'editor un tavolo
  non si può lasciare sopra un altro.
- **Sedie viste dall'alto** (design system): seduta squadrata del colore della sedia e schienale ad arco lontano
  dal tavolo; con i braccioli lo schienale scende lungo i fianchi. Nere ai tavoli 7–10 e in saletta, verdi ai
  tavoli a muro, al 6 e nella sala tavoloni. Le sedie "da aggiungere" nella serata compaiono solo se servono. **A ogni tavolo senza divanetto** (centrali,
  saletta, sala tavoloni) tante sedie quante persone, né una di più né una di meno: le altre si contano tra quelle
  che avanzano. Solo ai tavoli a muro con il divanetto ci possono essere meno sedie. Le sedie si disegnano sempre
  tutte, anche quando non bastano (l'avviso dice quante mancano); prima si prendono dall'altra sala. Ogni piantina
  disegna solo le sedie dei suoi tavoli.
- **Tavoli uniti:** si vedono come più tavoli attaccati (come il 5 + 5b); unendoli nell'editor si accostano da
  soli con una transizione. Niente tratteggi, cornici o fondi. Dove due tavoli si toccano non ci sono sedie.
  Nella **sala tavoloni** si uniscono solo tavoli nello stesso verso: **per lungo** (uno dopo l'altro sul lato
  corto) o **a quadrato** (affiancati sul lato lungo: sui lati lunghi le sedie di un tavolo, a ogni capo una per
  tavolo). Mai a "T".
- **Seggiolone:** prende il posto di una sedia (a capotavola, se c'è): al suo posto l'icona del set nel tondino,
  sempre dritta. La sedia che lascia si conta tra quelle che avanzano.
- **Domanda sul tavolo nel modulo:** riquadro sopra i tasti del dialogo (fondo superficie alta, filo sopra), la
  domanda in grassetto medio e due tasti: la proposta in terracotta, "No, lascia il tavolo così" normale.
- **Due turni:** un tavolo con una prenotazione per turno ha una pillola "2 turni" (fondo superficie alta, bordo e
  testo primari, come il tondino del seggiolone) nell'angolo che sullo schermo sta in alto a destra, sempre dritta.
- **Sedie scelte a mano:** nella scheda della prenotazione, schema del tavolo (rovere, con il numero) e i quattro
  lati attorno, orientati come la piantina sullo schermo. Ogni sedia è un tasto con il disegno della piantina;
  quella scelta ha il bordo terracotta. "+" e "Sposta qui" tratteggiati. Il conto sotto è rosso se non torna.
  Le sedie libere lasciate al tavolo sono tratteggiate.
- **Sedie che avanzano:** riquadro accanto alla piantina della serata, con il numero grande per sopra (sala e
  saletta) e per la sala tavoloni, e sotto quali sono.
- **Divanetti** lungo i muri tra le colonne; **colonne** dei due lati alla stessa altezza; **forma della sala**
  come quella vera (la saletta ha il fondo ad arco); niente piante.
- **Orientamento:** quando lo spazio è più largo che alto, le sale lunghe si mostrano in orizzontale con
  l'ingresso a sinistra; le scritte restano dritte. La sala principale gira in senso antiorario (l'ingresso è in
  alto); la **sala tavoloni** in senso orario, perché il suo ingresso sono le scale in basso: in orizzontale le
  scale stanno in alto a sinistra e il fondo a destra, come la vede chi scende. Numeri (dal titolare): 41 in fondo
  a sinistra guardando dalle scale, poi 42 e 43; 44 il piccolo in mezzo; vicino alle scale 45 a destra e 46 a
  sinistra. Ogni piantina si apre a schermo intero.
- **Numeri della serata:** tavoli uniti prendono il numero più basso e quelli dopo scalano (colonna centrale
  della sala principale e sala tavoloni: con 42 + 43 uniti il 44 diventa il 43). Vale ovunque si veda la
  piantina: Serata, pagina Tavoli ed editor.
- **I dati della sala vengono dal titolare:** se le foto non bastano a capire un dettaglio, chiedere prima.

## Telefono

L'app si usa anche dal telefono (richiesta del titolare, 2026-12-06). Le regole stanno in `src/styles/telefono.css`
(fino a 600 px, caricato per ultimo):
- **Niente più largo dello schermo:** altrimenti il telefono rimpicciolisce tutta la pagina. Colonne di griglia con
  `minmax(0, 1fr)`, testi lunghi con i puntini.
- Margini della pagina 12 px; barra in basso con sei voci uguali, icone da 24 e etichette piccole.
- Pulsanti dell'intestazione che riempiono la riga; campi affiancati a due a due; scelte a pulsanti (turni,
  periodi) in griglia da due.
- Le righe restano alte almeno 48 px: si stringono gli spazi, non i tocchi.

## Da evitare

- Colori o oggetti aggiunti "per abbellire" (cuscini colorati, piante: già bocciati).
- Effetti da videogioco: bagliori, neon, animazioni vistose (l'unica animazione lunga è quella d'apertura).
- Un colore di stato senza icona o etichetta.
- Testi grigi su grigio poco leggibili, pulsanti piccoli.

## Seconda revisione impeccable (2026-12-10)

- **Telefono:** il menu in basso sta sopra ogni contenuto (z-index); i campi data e ora sono a tutta larghezza con
  l'etichetta sopra; nella Serata le due colonne diventano schede «Da arrivare N | Arrivati N»; nella piantina il
  turno si sceglie in cima e lo zoom sta in una riga sopra la sala; sui tavoli niente nomi (solo numero e colore).
- **Piantina:** «Proposto» tratteggiato, «Scelto» pieno con bordo spesso; nomi sui tavoli ~11 px a schermo sul
  tablet, accorciati se il tavolo è stretto; «2 turni» più grande; quando i numeri di stasera sono cambiati dalle
  unioni lo dice il testo d'aiuto. Spiegazioni neutre (non salvia: il salvia è per arrivati e salvataggi riusciti).
- **Serata tablet:** righe basse (persone e tasti sulla stessa riga); finché nessuno è arrivato «Da arrivare»
  è larga il doppio. Chi resta tutta la sera compare anche nel 2° turno, con il numero di tavolo del turno visto.
- **Nomi uguali ai titoli:** il tasto «Disponi i tavoli» apre la vista «Disponi i tavoli»; «Oggi» dopo le frecce
  in tutte le pagine; «Fine modifica» neutro come gli altri «Fine».
- **Salvataggio:** tutto ciò che si cambia (orari della serata, impostazioni delle serate, tema) si salva da solo,
  con «Salvato.» accanto ai campi. Nessun tasto «Salva» per le impostazioni.
- **Promemoria del backup:** mai da un'ora prima del 1° turno fino alle 6.
- **Tocco:** anche i tag del modulo sono alti 48 px.
- **Serata sul telefono:** una riga di tasti (frecce, Oggi, Piantina, «Altro»); in «Altro» le azioni meno
  frequenti (Senza prenotazione, Disponi i tavoli); «Nuova prenotazione» è il tasto terracotta «+» accanto alla
  ricerca; contatori tutti su una riga con etichette brevi (attese, a tavola, da arrivare, liberi). Il menu
  «Altro» si chiude toccando fuori o con Esc. Sul tablet l'intestazione resta con tutti i tasti in vista.
- **Una vista, un compito:** «Disponi i tavoli» dispone le sale, con in cima al pannello le prenotazioni del
  turno della sala per capire come unire i tavoli e assegnarli (tocca la prenotazione, seleziona i tavoli,
  «Assegna»); la Piantina della Serata
  assegna durante il servizio, senza tasti di massa; Prenotazioni → Tavoli è la preparazione, con «Assegna…» e
  «Togli i tavoli…». Il selettore del turno sta sempre sotto le schede delle sale.
- **Serate future:** solo «Modifica», nessun tasto di stato.
- **Menu in basso sul telefono:** 12 px, etichette brevi dove servono («Prenot.», «Impost.»); il nome intero
  resta per il lettore di schermo.
- **Contatori:** «tavoli liberi» senza il totale, che cambia tra i turni con i tavoli uniti.

- **Serate future e «stasera»:** nei testi si dice «questa sera», che vale anche guardando un'altra data.
- **Tavoli presi in «Disponi i tavoli»:** come nella Piantina, liberi neutri e presi nel turno di legno; i tavoli
  della prenotazione scelta tratteggiati («Proposto»). Un'azione che va contro un avviso (posti insufficienti) è
  neutra e chiede conferma («Assegna lo stesso»).
- **Azioni di massa distruttive** («Togli tutti i tavoli») in fondo al pannello, neutre, con conferma.
