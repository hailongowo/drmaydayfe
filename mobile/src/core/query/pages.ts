import { RequestError } from '../http/contracts/decode';

type Page<T> = { items: T[]; number?: number; totalPages?: number };

export function pages<T>(id: 'A71' | 'A95', identify: (item: T) => string | number) {
  const items = new Map<string | number, T>();
  let page = 1;
  let generation = 0;
  let pending = false;
  let done = false;

  function reset() {
    generation++;
    items.clear();
    page = 1;
    pending = done = false;
  }

  async function next(load: (query: { page: number; page_size?: number }) => Promise<Page<T>>) {
    if (pending || done) return;
    const start = generation;
    pending = true;
    try {
      const result = await load(id === 'A71' ? { page } : { page, page_size: 20 });
      if (start !== generation) return;
      if (id === 'A71') {
        const { number, totalPages } = result;
        if (number !== page - 1 || totalPages === undefined || !Number.isSafeInteger(totalPages) ||
          totalPages < 0) throw new RequestError('malformed');
        done = !result.items.length || page >= totalPages;
      } else {
        done = result.items.length < 20;
      }
      for (const item of result.items) items.set(identify(item), item);
      page++;
    } finally {
      if (start === generation) pending = false;
    }
  }

  return { reset, next, values: () => [...items.values()], hasMore: () => !done };
}
