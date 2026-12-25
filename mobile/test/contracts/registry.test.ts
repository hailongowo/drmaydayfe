import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { decodeResponse } from '@/core/http/contracts/decode';
import { Operation, registry } from '@/core/http/contracts/registry';

const read = (path: string) => readFileSync(resolve(__dirname, '../../..', path), 'utf8');
const appendix = read('docs/frontend-architecture/api-integration-architecture.md');
const baseAppendix = appendix.split('### Endpoint mở rộng')[0] ?? appendix;
const spec = read('backend/API_SPECIFICATION.md').split('#### ');
const entries = [...baseAppendix.matchAll(/\|\[(A\d+)\].*?\x60(\w+) (.*?)\x60\|(\d+)/g)];
const extraSpecEntries: [string, string, string, string][] = [
  ['A55', 'GET', '/api/v1/triage/red-alert', '200'],
  ['A58', 'POST', '/api/v1/lesion-details', '201'],
  ['A61', 'POST', '/api/v1/patients/{patient_id}/medical-records', '201'],
  ['A63', 'DELETE', '/api/v1/lesion-details/{record_type}/{lesion_detail_id}', '200'],
  ['A67', 'GET', '/api/v1/lesion-details', '200'],
  ['A69', 'GET', '/api/v1/medical-records/{id}', '200'],
  ['A74', 'PUT', '/api/v1/lesion-details/{record_type}/{lesion_detail_id}', '200'],
  ['A76', 'PUT', '/api/v1/acute-diagnosis', '200'],
  ['A77', 'PUT', '/api/v1/acute-exam-findings', '200'],
  ['A78', 'PUT', '/api/v1/allergy-context', '200'],
  ['A79', 'PUT', '/api/v1/chronic-diagnosis', '200'],
  ['A80', 'PUT', '/api/v1/chronic-exam-findings', '200'],
  ['A81', 'PUT', '/api/v1/infection-status', '200'],
  ['A82', 'PUT', '/api/v1/previous-episodes', '200'],
  ['A83', 'PUT', '/api/v1/self-history', '201'],
  ['A84', 'POST', '/api/v1/patients/{patient_id}/uas7-cycles', '201'],
  ['A89', 'GET', '/api/v1/uas7-scores/patient/{patient_id}', '200'],
  ['A90', 'PUT', '/api/v1/uas7-cycles/{id}', '200'],
  ['A92', 'GET', '/api/v1/lab-results', '200'],
  ['A93', 'PUT', '/api/v1/lab-results', '201'],
  ['A100', 'DELETE', '/api/v1/attachments/{attachment_id}', '200'],
  ['A106', 'DELETE', '/api/v1/lesion-episodes/{lesion_episode_id}', '200'],
  ['A107', 'DELETE', '/api/v1/lesion-locations/{lesion_location_id}', '200'],
  ['A108', 'DELETE', '/api/v1/lesion-photos/{photo_id}', '200'],
  ['A109', 'PUT', '/api/v1/lesion-episodes/{lesion_episode_id}', '200'],
  ['A110', 'PUT', '/api/v1/lesion-locations/{lesion_location_id}', '200'],
  ['A111', 'PUT', '/api/v1/lesion-photos/{photo_id}', '200'],
  ['A112', 'GET', '/api/v1/lesion-episodes/{lesion_episode_id}', '200'],
  ['A119', 'GET', '/api/v1/test-types', '200'],
  ['A121', 'POST', '/api/v1/medical-records/{record_id}/exams/{exam_id}/stimulation-test-session/results', '201'],
  ['A122', 'DELETE', '/api/v1/stimulation-test-results/{stimulation_test_result_id}', '200'],
  ['A123', 'PUT', '/api/v1/stimulation-test-results/{stimulation_test_result_id}', '200'],
  ['A133', 'GET', '/api/v1/wheal-characteristics', '200'],
  ['A135', 'POST', '/api/v1/aas7-scores', '201'],
  ['A136', 'GET', '/api/v1/aas7-scores/patient/{patient_id}', '200'],
  ['A137', 'PUT', '/api/v1/aas7-scores/{aas7_score_id}', '200'],
];
const syncedBackendKeys = [
  'AV01', 'AV02', 'AV03',
  'B01', 'B02',
  'N01', 'N02', 'N03', 'N04',
  'FB01', 'FB02', 'FB03', 'FB04', 'FB05',
  'AI01', 'AI02', 'AI03',
  'DP01', 'DP02',
  'CL01', 'CL02', 'CL03', 'CL04',
];
const allSpecEntries = [...entries.map(row => row.slice(1) as [string, string, string, string]), ...extraSpecEntries];
const ok = { code: '1000', message: 'ok' };
const identity = (data: unknown) => data;

test('exact mobile allowlist', () => {
  expect(entries).toHaveLength(46);
  const expectedKeys = new Set([...allSpecEntries.map(row => row[0]), ...syncedBackendKeys]);
  expect(new Set(Object.keys(registry))).toEqual(expectedKeys);
});

test.each(allSpecEntries)('%s matches appendix and Java specification', (key, method, path, http) => {
  const id = key as Operation;
  const status = Number(http);
  const section = spec.find(s => s.includes('**Phương thức:** `' + method + '`') &&
    s.includes('**Đường dẫn:** `' + path + '`'));
  expect(section).toContain('Trạng thái HTTP: `' + http + '`');
  const permission = section?.match(/Phân quyền:\*\* (.*)/)?.[1] ?? '';
  const auth = id === 'A102' ? 'signed' : /yêu cầu Bearer|hasAnyRole|isAuthenticated/.test(permission) ? 'bearer' : 'public';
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
  expect(decodeResponse('AV03', 200, file, identity)).toBe(file);
});
