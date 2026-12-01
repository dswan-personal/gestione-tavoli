import { useEffect, useState } from 'preact/hooks';
import { getDati, type Tavolo, type Unione } from '../data';

interface Stato {
  tavoli: Tavolo[];
  unioni: Unione[];
}

/** Elenco provvisorio (sola lettura) per verificare i dati della sala. La piantina arriva nella fase 2. */
export function Tavoli() {
  const [stato, setStato] = useState<Stato | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    getDati()
      .then(async (d) => setStato({ tavoli: await d.getTavoli(), unioni: await d.getUnioni() }))
      .catch(() => setErrore('Impossibile leggere i dati dal dispositivo.'));
  }, []);

  if (errore) return <p class="avviso-errore">{errore}</p>;
  if (!stato) return null;

  const inUnioneStandard = new Map<string, Unione>();
  for (const u of stato.unioni) {
    if (u.tipo === 'standard') for (const id of u.tavoliIds) inUnioneStandard.set(id, u);
  }

  // Un tavolo doppio compare una sola volta, con il nome che usano i camerieri.
  const righe: { chiave: string; nome: string; postiIdeali: number; postiMax: number; nota?: string }[] = [];
  const visti = new Set<string>();
  for (const t of stato.tavoli) {
    const u = inUnioneStandard.get(t.id);
    if (u) {
      if (visti.has(u.id)) continue;
      visti.add(u.id);
      righe.push({ chiave: u.id, nome: u.nome, postiIdeali: u.postiIdeali, postiMax: u.postiMax, nota: 'doppio' });
    } else {
      righe.push({ chiave: t.id, nome: t.nome, postiIdeali: t.postiIdeali, postiMax: t.postiMax });
    }
  }

  return (
    <section>
      <header class="intestazione">
        <h1>Tavoli</h1>
        <span class="sottotitolo">Sala principale · {righe.length} tavoli</span>
      </header>
      <div class="griglia-tavoli">
        {righe.map((r) => (
          <div class="scheda tavolo-voce" key={r.chiave}>
            <span class="tavolo-voce__nome">{r.nome}</span>
            <span class="sottotitolo">
              {r.postiIdeali === r.postiMax ? `${r.postiMax} posti` : `${r.postiIdeali}–${r.postiMax} posti`}
              {r.nota ? ` · ${r.nota}` : ''}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
