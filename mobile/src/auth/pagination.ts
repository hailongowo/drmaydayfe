import { isObject } from './contracts.ts';
import type { Reply } from './contracts.ts';

export async function collectApiPages(fetchPage: (page: number) => Promise<Reply>): Promise<Reply> {
  const items: unknown[] = [];
  for (let page = 1; ; page += 1) {
    const reply = await fetchPage(page);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') return reply;
    const data = reply.body.data;
    if (!isObject(data) || !Array.isArray(data.items) || data.page !== page ||
      typeof data.total_pages !== 'number' || !Number.isSafeInteger(data.total_pages) || data.total_pages < 0) {
      return reply;
    }
    items.push(...data.items);
    if (page >= data.total_pages || !data.items.length) {
      return { ...reply, body: { ...reply.body, data: items } };
    }
  }
}
