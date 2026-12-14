export function parseDecimal(input: string): number | undefined {
  const raw = input.trim();
  if (!/^[+-]?\d+(?:[.,]\d+)?$/.test(raw)) return;
  const value = Number(raw.replace(',', '.'));
  return Number.isFinite(value) ? value : undefined;
}

const two = (n: number) => String(n).padStart(2, '0');

export function calendarDay(date: Date) {
  return [String(date.getFullYear()).padStart(4, '0'), two(date.getMonth() + 1), two(date.getDate())].join('-');
}

export function timeOfDay(date: Date) {
  return two(date.getHours()) + ':' + two(date.getMinutes());
}

// The picker edits wall-clock components. Never parse a date-only string as UTC.
export function pickerDate(value: string, mode: 'date' | 'datetime') {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::([0-5]\d)(?:\.\d+)?)?(Z|[+-](?:[01]\d|2[0-3]):[0-5]\d))?$/.exec(value);
  if (!match || Boolean(match[4]) !== (mode === 'datetime')) return;
  const [, year, month, day, hour = '12', minute = '00', second = '00', offset] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
  if (calendarDay(date) !== value.slice(0, 10) || timeOfDay(date) !== hour + ':' + minute) return;
  return { date, offset };
}

export function serializePicker(date: Date, mode: 'date' | 'datetime', offset?: string) {
  const day = calendarDay(date);
  if (mode === 'date') return day;
  const minutes = -date.getTimezoneOffset();
  const zone = offset ?? (minutes < 0 ? '-' : '+') + two(Math.floor(Math.abs(minutes) / 60)) + ':' + two(Math.abs(minutes) % 60);
  return day + 'T' + timeOfDay(date) + ':' + two(date.getSeconds()) + zone;
}
