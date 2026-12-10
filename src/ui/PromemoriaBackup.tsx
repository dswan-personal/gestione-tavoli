// Promemoria del backup: compare una volta all'apertura dell'app se l'ultimo backup ha più di una settimana
// (o non è mai stato fatto). Al posto del riquadro fisso nella Serata, che rubava spazio alle liste.

import { useEffect, useRef, useState } from 'preact/hooks';
import { getDati } from '../data';
import { GIORNI_PROMEMORIA_BACKUP, inServizio, serveBackup } from '../logic/backup';
import { dataLocale } from '../logic/date';

export function PromemoriaBackup() {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [mai, setMai] = useState<boolean | null>(null);

  useEffect(() => {
    void getDati()
      .then(async (d) => {
        const imp = await d.getImpostazioni();
        if (!serveBackup(imp.ultimoBackup)) return;
        // Durante il servizio non si disturba: lo si ricorderà alla prossima apertura.
        const serata = await d.getSerata(dataLocale());
        if (inServizio(new Date(), serata.inizioTurno1)) return;
        setMai(!imp.ultimoBackup);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const d = dialogo.current;
    if (mai !== null && d && !d.open) d.showModal();
  }, [mai]);

  if (mai === null) return null;
  return (
    <dialog ref={dialogo} class="dialogo dialogo--piccolo" aria-labelledby="titolo-promemoria-backup" onClose={() => setMai(null)}>
      <header class="dialogo__testa">
        <h2 id="titolo-promemoria-backup">Backup dei dati</h2>
        <button type="button" class="dialogo__chiudi" aria-label="Chiudi" onClick={() => dialogo.current?.close()}>
          ×
        </button>
      </header>
      <div class="dialogo__corpo">
        <p>
          {mai
            ? 'Non hai ancora fatto un backup. Se questo dispositivo si rompe o si cancellano i dati del browser, le prenotazioni si perdono.'
            : `Sono passati più di ${GIORNI_PROMEMORIA_BACKUP} giorni dall'ultimo backup.`}
        </p>
        <div class="azioni">
          <button
            type="button"
            class="primario"
            onClick={() => {
              location.hash = '#/impostazioni';
              dialogo.current?.close();
            }}
          >
            Scarica backup
          </button>
          <button type="button" onClick={() => dialogo.current?.close()}>
            Più tardi
          </button>
        </div>
      </div>
    </dialog>
  );
}
