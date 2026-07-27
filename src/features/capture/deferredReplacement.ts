/**
 * Acquisisce e prepara un nuovo input prima di eliminare quello esistente.
 * Il commit resta volutamente sincrono: aggiorna store e sessione nello stesso
 * frame in cui il nuovo input è già disponibile.
 */
export async function acquireThenCommitReplacement<TInput, TPrepared>(
  acquire: () => Promise<TInput | null>,
  prepare: (input: TInput) => Promise<TPrepared>,
  commitReplacement?: () => void,
): Promise<TPrepared | null> {
  const input = await acquire();
  if (input === null) return null;

  const prepared = await prepare(input);
  commitReplacement?.();
  return prepared;
}
