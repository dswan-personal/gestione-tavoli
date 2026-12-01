export type StatoPersistenza = 'persistente' | 'non-persistente' | 'non-supportato';

/**
 * Chiede al browser di non cancellare automaticamente i dati dell'app quando lo spazio scarseggia.
 * Su iPad/Safari il permesso è concesso più facilmente quando l'app è installata sulla schermata Home.
 */
export async function richiediStoragePersistente(): Promise<StatoPersistenza> {
  if (!navigator.storage?.persist) return 'non-supportato';
  if (await navigator.storage.persisted()) return 'persistente';
  return (await navigator.storage.persist()) ? 'persistente' : 'non-persistente';
}
