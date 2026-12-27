import { MIN_RELOAD_DELAY_MS, waitMinDelay, withMinDelay } from './reloadDelay';

describe('reloadDelay', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('waits until minMs when task resolves faster than minMs', async () => {
    let settled = false;
    const promise = withMinDelay(
      new Promise<string>(resolve => {
        setTimeout(() => resolve('fast'), 100);
      }),
      MIN_RELOAD_DELAY_MS,
    ).then(value => {
      settled = true;
      return value;
    });

    await jest.advanceTimersByTimeAsync(100);
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(MIN_RELOAD_DELAY_MS - 101);
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    await expect(promise).resolves.toBe('fast');
  });

  test('resolves immediately when task takes longer than minMs', async () => {
    let settled = false;
    const slowMs = MIN_RELOAD_DELAY_MS + 250;
    const promise = withMinDelay(
      new Promise<string>(resolve => {
        setTimeout(() => resolve('slow'), slowMs);
      }),
      MIN_RELOAD_DELAY_MS,
    ).then(value => {
      settled = true;
      return value;
    });

    await jest.advanceTimersByTimeAsync(slowMs - 1);
    expect(settled).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toBe(true);
    await expect(promise).resolves.toBe('slow');
  });

  test('waits minMs before rethrowing when task rejects quickly', async () => {
    let rejected = false;
    const promise = withMinDelay(
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('boom')), 100);
      }),
      MIN_RELOAD_DELAY_MS,
    ).catch(err => {
      rejected = true;
      return err as Error;
    });

    await jest.advanceTimersByTimeAsync(MIN_RELOAD_DELAY_MS - 1);
    expect(rejected).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    expect(rejected).toBe(true);
    const error = await promise;
    expect(error.message).toBe('boom');
  });

  test('keeps default MIN_RELOAD_DELAY_MS under 400ms', () => {
    expect(MIN_RELOAD_DELAY_MS).toBeLessThanOrEqual(400);
  });

  test('waitMinDelay resolves immediately when already past target', async () => {
    const start = Date.now() - 2000;
    await expect(waitMinDelay(start, 1000)).resolves.toBeUndefined();
  });
});
