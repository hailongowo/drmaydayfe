const HAS_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export function formatDateVn(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const trimmed = isoDate.trim();
  if (!trimmed) return '—';
  if (trimmed.includes('T') && HAS_TZ_RE.test(trimmed)) {
    const date = new Date(trimmed);
    if (!Number.isNaN(date.getTime())) {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
    }
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateTimeVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatDateVn(trimmed);
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function formatNumberVn(value: number | null | undefined, fractionDigits?: number): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const text = fractionDigits !== undefined ? value.toFixed(fractionDigits) : String(value);
  return text.replace('.', ',');
}

export function formatIsoDurationVn(raw: string): string | null {
  const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(
    raw.trim(),
  );
  if (!match) return null;
  const [, years, months, weeks, days, hours, minutes, seconds] = match;
  const parts: string[] = [];
  if (years) parts.push(`${years} năm`);
  if (months) parts.push(`${months} tháng`);
  if (weeks) parts.push(`${weeks} tuần`);
  if (days) parts.push(`${days} ngày`);
  if (hours) parts.push(`${hours} giờ`);
  if (minutes) parts.push(`${minutes} phút`);
  if (seconds) parts.push(`${seconds.replace('.', ',')} giây`);
  return parts.length > 0 ? parts.join(' ') : null;
}

export function toOffsetIso(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const tz = -date.getTimezoneOffset();
  const sign = tz >= 0 ? '+' : '-';
  const abs = Math.abs(tz);
  const hh = pad(Math.floor(abs / 60));
  const mm = pad(abs % 60);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${sign}${hh}:${mm}`;
}

export function positiveInt(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}
