/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

const SFONDO = '#141716'; // tema scuro "Serata", quello principale

/** SHA-256 in base64 (Web Crypto, presente anche in Node). */
async function impronta(testo: string): Promise<string> {
  const byte = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(testo)));
  return btoa(String.fromCharCode(...byte));
}

/**
 * Content Security Policy per la versione pubblicata (GitHub Pages non permette intestazioni HTTP: si usa il meta).
 * Solo risorse dell'app stessa; l'unico script in linea (il tema in index.html) è ammesso tramite la sua impronta.
 * Nello sviluppo non si applica, perché Vite usa script in linea per il ricaricamento a caldo.
 */
function sicurezzaContenuti(): Plugin {
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      async handler(html) {
        const inLinea = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '');
        const impronte = await Promise.all(inLinea.map(async (codice) => `'sha256-${await impronta(codice)}'`));
        const regole = [
          "default-src 'self'",
          `script-src 'self' ${impronte.join(' ')}`.trim(),
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          "connect-src 'self'",
          "worker-src 'self'",
          "manifest-src 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'none'",
        ].join('; ');
        return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${regole}" />`);
      },
    },
  };
}

export default defineConfig({
  // Percorso relativo: funziona sia in locale sia su GitHub Pages (sottocartella del repository).
  base: './',
  plugins: [
    preact(),
    VitePWA({
      // Il nuovo service worker prende il posto del vecchio da solo; la pagina aperta non viene ricaricata
      // (niente sorprese durante il servizio): la versione nuova si vede alla prossima apertura.
      registerType: 'autoUpdate',
      injectRegister: 'script',
      manifest: {
        name: '23 Pizzeria · Sala',
        short_name: '23 Pizzeria',
        description: 'Prenotazioni e tavoli della pizzeria.',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: SFONDO,
        theme_color: SFONDO,
        icons: [
          { src: 'icone/icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone/icona-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone/icona-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tutto l'occorrente per funzionare senza internet.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true,
        // La versione nuova subentra subito (senza aspettare che tutte le finestre dell'app siano chiuse:
        // sul tablet l'app resta aperta per giorni). C'è un solo pacchetto di codice, già caricato dalla pagina.
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
    sicurezzaContenuti(),
  ],
  test: {
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.ts'],
  },
});
