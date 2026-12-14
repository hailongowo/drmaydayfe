import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { decodeResponse } from '@/core/http/contracts/decode';
import { Operation, registry } from '@/core/http/contracts/registry';

const read = (path: string) => readFileSync(resolve(__dirname, '../../..', path), 'utf8');
const appendix = read('docs/frontend-architecture/api-integration-architecture.md');
const spec = read('backend/API_SPECIFICATION.md').split('#### ');
const entries = [...appendix.matchAll(/\|\[(A\d+)\].*?\x60(\w+) (.*?)\x60\|(\d+)/g)];
const ok = { code: '1000', message: 'ok' };
const identity = (data: unknown) => data;

test('exact mobile allowlist', () => {
  expect(entries).toHaveLength(46);
  expect(Object.keys(registry)).toEqual(entries.map(row => row[1]));
});

test.each(entries.map(row => row.slice(1)))('%s matches appendix and Java specification', (key, method, path, http) => {
  const id = key as Operation;
  const status = Number(http);
  const section = spec.find(s => s.includes('**Phương thức:** `' + method + '`') &&
    s.includes('**Đường dẫn:** `' + path + '`'));
  expect(section).toContain('Trạng thái HTTP: `' + http + '`');
  const permission = section?.match(/Phân quyền:\*\* (.*)/)?.[1] ?? '';
  const auth = id === 'A102' ? 'signed' : /yêu cầu Bearer/.test(permission) ? 'bearer' : 'public';
  expect(registry[id]).toMatchObject({ method, path, status, auth });
  if (id === 'A102') return;
  const data = section?.includes('BaseResponse<Void>') ? undefined :
    section?.includes('BaseResponse<List<') ? [] : {};
  expect(decodeResponse(id, status, { ...ok, data }, identity)).toEqual(data);
  if (data) expect(() => decodeResponse(id, status, ok, identity)).toThrow('malformed');
  expect(() => decodeResponse(id, status, { ...ok, data: false }, identity)).toThrow('malformed');
});

test('rejects unexpected status, code, nested unsafe integers and invalid fields', () => {
  expect(() => decodeResponse('A06', 200, ok, identity)).toThrow('api');
  expect(() => decodeResponse('A54', 200, { ...ok, code: '1001' }, identity)).toThrow('api');
  for (const input of [{ ...ok, code: 1000 }, { ...ok, data: { ids: [2 ** 53] } }]) {
    expect(() => decodeResponse('A54', 200, input, identity)).toThrow('malformed');
  }
});

test('only binary goes through without envelope', () => {
  const file = new Blob(['image']);
  expect(decodeResponse('A102', 200, file, identity)).toBe(file);
  expect(() => decodeResponse('A102', 200, ok, identity)).toThrow('malformed');
});
