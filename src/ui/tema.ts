// Tema dell'app ("Serata" scuro, "Giorno" chiaro, o come il dispositivo). Oltre che nelle impostazioni, il tema
// si ricorda anche nel browser (solo questa parola), così index.html lo applica prima che l'app parta e non si
// vede il lampo del tema sbagliato all'avvio.

import type { Impostazioni } from '../data/tipi';

const CHIAVE = 'tema';

export function applicaTema(tema: Impostazioni['tema']): void {
  document.documentElement.dataset.tema = tema;
  try {
    localStorage.setItem(CHIAVE, tema);
  } catch {
    // Archivio del browser non disponibile: il tema arriva comunque dalle impostazioni.
  }
}
