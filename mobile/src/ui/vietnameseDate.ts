const vietnamDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
});
const vietnamTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function formatVietnameseDate(value: string | number | null | undefined): string {
  if (value == null || value === '') return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value.split('-').reverse().join('/');
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? vietnamDate.format(date) : String(value);
}

export function formatVietnameseDateTime(value: string | number | null | undefined): string {
  const day = formatVietnameseDate(value);
  if (value == null || !day || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))) return day;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? `${day} ${vietnamTime.format(date)}` : day;
}

export function toIsoDateInput(value: string): string {
  const date = value.trim();
  return /^\d{2}\/\d{2}\/\d{4}$/.test(date) ? date.split('/').reverse().join('-') : date;
}

export function toIsoDateTimeInput(value: string): string {
  const time = /^(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})$/.exec(value.trim());
  return time ? `${toIsoDateInput(time[1])}T${time[2]}:00+07:00` : value;
}
