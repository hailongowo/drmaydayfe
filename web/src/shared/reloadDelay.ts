/** Minimum duration (ms) to keep loading skeleton visible on manual reload (matches mobile reloadDelay.ts). */
export const MIN_RELOAD_DELAY_MS = 1000;

export async function withMinDelay<T>(task: Promise<T>, minMs = MIN_RELOAD_DELAY_MS): Promise<T> {
  const startedAt = Date.now();
  try {
    const value = await task;
    const remaining = minMs - (Date.now() - startedAt);
    if (remaining > 0) await new Promise(resolve => window.setTimeout(resolve, remaining));
    return value;
  } catch (error) {
    const remaining = minMs - (Date.now() - startedAt);
    if (remaining > 0) await new Promise(resolve => window.setTimeout(resolve, remaining));
    throw error;
  }
}
