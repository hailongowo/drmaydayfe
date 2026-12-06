import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatVietnameseDate, formatVietnameseDateTime, toIsoDateInput, toIsoDateTimeInput,
} from '../src/ui/vietnameseDate.ts';

test('Vietnamese calendar dates round-trip without a timezone shift', () => {
  assert.equal(formatVietnameseDate('2024-02-29'), '29/02/2024');
  assert.equal(toIsoDateInput('29/02/2024'), '2024-02-29');
  assert.equal(toIsoDateInput('29/02/'), '29/02/');
});

test('timestamps cross midnight in Vietnam and retain an explicit offset on submission', () => {
  const value = '2026-12-05T17:03:00Z';
  assert.equal(formatVietnameseDateTime(value), '06/12/2026 00:03');
  assert.equal(new Date(toIsoDateTimeInput('06/12/2026 00:03')).toISOString(), '2026-12-05T17:03:00.000Z');
});
