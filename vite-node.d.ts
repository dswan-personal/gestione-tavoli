// Solo ciò che vite.config.ts usa di Node, per non aggiungere @types/node come dipendenza.
declare module 'node:child_process' {
  export function execSync(comando: string, opzioni: { encoding: 'utf8'; stdio?: unknown }): string;
}
