/** Minimum duration (ms) to keep loading skeleton visible without feeling sluggish (<400ms threshold). */
export const MIN_RELOAD_DELAY_MS = 300;

/**
 * Resolves once at least `minMs` milliseconds have elapsed since `startedAt`,
 * ensuring total wait is `Math.max(minMs, actualLoadTime)`.
 * In Jest (`NODE_ENV === 'test'`), defaults to `0` unless `minMs` is explicitly
 * provided so unrelated unit tests stay fast and deterministic.
 */
export function waitMinDelay(startedAt: number, minMs?: number): Promise<void> {
  const target = minMs ?? (process.env.NODE_ENV === 'test' ? 0 : MIN_RELOAD_DELAY_MS);
  if (target <= 0) return Promise.resolve();
  const remaining = target - (Date.now() - startedAt);
  if (remaining <= 0) return Promise.resolve();
  return new Promise(resolve => {
    setTimeout(resolve, remaining);
  });
}

/**
 * Awaits `task` and guarantees the total elapsed duration is at least `minMs`
 * (`Math.max(minMs, actualLoadTime)`), preserving both resolution and rejection.
 */
export async function withMinDelay<T>(task: Promise<T>, minMs?: number): Promise<T> {
  const startedAt = Date.now();
  try {
    const value = await task;
    await waitMinDelay(startedAt, minMs);
    return value;
  } catch (error) {
    await waitMinDelay(startedAt, minMs);
    throw error;
  }
}
