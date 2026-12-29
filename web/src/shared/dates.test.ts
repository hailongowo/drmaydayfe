import { describe, expect, it } from 'vitest';

import {
  formatIsoToVnDateInput,
  formatIsoToVnDateTimeInput,
  parseVnDateInput,
  parseVnDateTimeInput,
} from '@/features/shared/DateInputVn';

import {
  formatClinicalLabelVn,
  formatDateTimeVn,
  formatDateVn,
  formatGenderVn,
  formatNumberVn,
  formatRoutingResultVn,
  formatTreatmentGroupVn,
  toDatetimeLocal,
} from './dates';

describe('Vietnamese date, time, number, and clinical label formatters', () => {
  it('formats date-only ISO strings as dd/MM/yyyy without shifting timezone', () => {
    expect(formatDateVn('2026-12-29')).toBe('29/12/2026');
    expect(formatDateVn('2026-01-05')).toBe('05/01/2026');
    expect(formatDateTimeVn('2026-12-29')).toBe('29/12/2026');
  });

  it('converts UTC timestamps to local time in HH:mm dd/MM/yyyy and datetime-local format', () => {
    const iso = '2026-12-29T07:43:00Z';
    const expected = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    const hhmm = `${pad(expected.getHours())}:${pad(expected.getMinutes())}`;
    const dmy = `${pad(expected.getDate())}/${pad(expected.getMonth() + 1)}/${expected.getFullYear()}`;
    const ymd = `${expected.getFullYear()}-${pad(expected.getMonth() + 1)}-${pad(expected.getDate())}`;

    expect(formatDateTimeVn(iso)).toBe(`${hhmm} ${dmy}`);
    expect(formatDateVn(iso)).toBe(dmy);
    expect(toDatetimeLocal(iso)).toBe(`${ymd}T${hhmm}`);
  });

  it('formats decimals using Vietnamese comma separator', () => {
    expect(formatNumberVn(36.8)).toBe('36,8');
    expect(formatNumberVn(0.27, 2)).toBe('0,27');
    expect(formatNumberVn(null)).toBe('—');
  });

  it('normalizes gender, treatment group, routing result, and clinical labels to accented Vietnamese', () => {
    expect(formatGenderVn('Nu')).toBe('Nữ');
    expect(formatGenderVn('Nam')).toBe('Nam');
    expect(formatGenderVn('Khac')).toBe('Khác');

    expect(formatTreatmentGroupVn('Khang histamine H1 TH2')).toBe('Kháng histamine H1 thế hệ 2');
    expect(formatTreatmentGroupVn('Uc che mien dich')).toBe('Ức chế miễn dịch');

    expect(formatRoutingResultVn('CHUYEN_BUOC_1')).toBe('Chuyển sang bước 1');
    expect(formatRoutingResultVn('NGUY_CO_PHAN_VE')).toBe('Nguy cơ phản vệ');

    expect(formatClinicalLabelVn('Khong xac dinh')).toBe('Không xác định');
    expect(formatClinicalLabelVn('phut')).toBe('phút');
    expect(formatClinicalLabelVn('diem')).toBe('điểm');
  });

  it('formats and parses Vietnamese dd/MM/yyyy and HH:mm dd/MM/yyyy picker inputs', () => {
    expect(formatIsoToVnDateInput('2026-12-29')).toBe('29/12/2026');
    expect(parseVnDateInput('29/12/2026')).toBe('2026-12-29');
    expect(parseVnDateInput('29-12-2026')).toBe('2026-12-29');
    expect(parseVnDateInput('31/02/2026')).toBeNull();
    expect(parseVnDateInput('')).toBe('');

    expect(formatIsoToVnDateTimeInput('2026-12-29T14:43')).toBe('14:43 29/12/2026');
    expect(parseVnDateTimeInput('14:43 29/12/2026')).toBe('2026-12-29T14:43');
    expect(parseVnDateTimeInput('29/12/2026 14:43')).toBe('2026-12-29T14:43');
    expect(parseVnDateTimeInput('25:00 29/12/2026')).toBeNull();
  });
});
