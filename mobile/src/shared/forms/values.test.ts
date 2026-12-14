import { parseDecimal, pickerDate, serializePicker } from './values';

test.each([['0', 0], [' 1,25 ', 1.25], ['-2.7', -2.7]] as const)('reads %s', (text, expected) => {
  expect(parseDecimal(text)).toBe(expected);
});
test.each(['', '1 2', '1,2.3', '1,,2', '1e3', '1,', '1a2'])('rejects %s without joining digits', text => {
  expect(parseDecimal(text)).toBeUndefined();
});
test('calendar days stay in the local calendar', () => {
  expect(pickerDate('2025-02-29', 'date')).toBeUndefined();
  expect(pickerDate('2024-02-29T23:15:00Z', 'date')).toBeUndefined();
  const day = pickerDate('2024-02-29', 'date')!;
  expect(serializePicker(day.date, 'date')).toBe('2024-02-29');
});
test.each(['+07:00', '-08:00', 'Z'])('retains wall time and offset %s', offset => {
  const raw = '2026-12-14T00:15:17' + offset;
  const edit = pickerDate(raw, 'datetime')!;
  expect(serializePicker(edit.date, 'datetime', edit.offset)).toBe(raw);
  expect(pickerDate('2026-12-14T00:15', 'datetime')).toBeUndefined();
});
