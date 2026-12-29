export function positiveInt(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isInteger(v) && v > 0) return v;
  if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
    const n = Number(v.trim());
    if (Number.isInteger(n) && n > 0) return n;
  }
  return undefined;
}

export function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function addDaysIso(baseIso: string, days: number): string {
  const base = baseIso ? new Date(`${baseIso.slice(0, 10)}T00:00:00`) : new Date();
  base.setDate(base.getDate() + days);
  const local = new Date(base.getTime() - base.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

const HAS_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export function formatDateVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (!trimmed) return '—';
  if (trimmed.includes('T') && HAS_TZ_RE.test(trimmed)) {
    const dt = new Date(trimmed);
    if (!Number.isNaN(dt.getTime())) {
      return `${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
    }
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateTimeVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (!trimmed) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatDateVn(trimmed);
  }
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) {
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())} ${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  }
  const datePart = formatDateVn(trimmed);
  const timeMatch = /T(\d{2}:\d{2})/.exec(trimmed);
  return timeMatch ? `${timeMatch[1]} ${datePart}` : datePart;
}

export function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const trimmed = iso.trim();
  if (!trimmed) return '';
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) {
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}T${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  }
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(trimmed);
  return m ? m[1]! : '';
}

export function formatNumberVn(value: number | null | undefined, fractionDigits?: number): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const text = fractionDigits !== undefined ? value.toFixed(fractionDigits) : String(value);
  return text.replace('.', ',');
}

export function formatGenderVn(gender: string | null | undefined): string {
  if (!gender) return '—';
  switch (gender.trim().toLowerCase()) {
    case 'nam':
    case 'male':
    case 'm':
      return 'Nam';
    case 'nu':
    case 'nữ':
    case 'female':
    case 'f':
      return 'Nữ';
    case 'khac':
    case 'khác':
    case 'other':
      return 'Khác';
    default:
      return gender.trim();
  }
}

export const TREATMENT_GROUP_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Khang histamine H1 TH2', label: 'Kháng histamine H1 thế hệ 2' },
  { value: 'Sinh hoc/dich', label: 'Sinh học / Đích' },
  { value: 'Uc che mien dich', label: 'Ức chế miễn dịch' },
  { value: 'Corticosteroid toan than', label: 'Corticosteroid toàn thân' },
  { value: 'Khac', label: 'Nhóm khác' },
];

export function formatTreatmentGroupVn(val: string | null | undefined): string {
  if (!val) return '—';
  const trimmed = val.trim();
  return TREATMENT_GROUP_OPTIONS.find(g => g.value.toLowerCase() === trimmed.toLowerCase())?.label ?? trimmed;
}

export function formatRoutingResultVn(code: string | null | undefined): string {
  const normalized = (code ?? '').trim().toUpperCase();
  if (!normalized) return '—';
  switch (normalized) {
    case 'CHUYEN_BUOC_1':
      return 'Chuyển sang bước 1';
    case 'NGUY_CO_PHAN_VE':
      return 'Nguy cơ phản vệ';
    default:
      return code!.trim().replace(/_/g, ' ');
  }
}

const CLINICAL_LABEL_MAP: Record<string, string> = {
  'khong xac dinh': 'Không xác định',
  'chong lap type i + type iib': 'Chồng lấp Type I + Type IIb',
  'phu mach don thuan': 'Phù mạch đơn thuần',
  'duong tinh': 'Dương tính',
  duong_tinh: 'Dương tính',
  'am tinh': 'Âm tính',
  am_tinh: 'Âm tính',
  'chua lam': 'Chưa làm',
  phut: 'phút',
  diem: 'điểm',
  giay: 'giây',
};

export function formatClinicalLabelVn(val: string | null | undefined): string {
  if (!val) return '';
  const trimmed = val.trim();
  return CLINICAL_LABEL_MAP[trimmed.toLowerCase()] ?? trimmed;
}

export function initialsFromName(fullName: string | null | undefined): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function ageFromYearOrDate(dob: string | number | null | undefined): string {
  if (dob == null || dob === '') return '—';
  const year = typeof dob === 'number' ? dob : Number(String(dob).slice(0, 4));
  if (!Number.isFinite(year) || year < 1900) return '—';
  const age = new Date().getFullYear() - year;
  return age >= 0 && age < 130 ? `${age} tuổi` : '—';
}

export type SeverityBadge = { label: string; tone: 'g' | 'y' | 'r' | 'n' };

export function interpretUas7(score: number | null | undefined): SeverityBadge | null {
  if (score == null || Number.isNaN(score)) return null;
  if (score === 0) return { label: 'Không triệu chứng', tone: 'g' };
  if (score <= 6) return { label: 'Kiểm soát tốt', tone: 'g' };
  if (score <= 15) return { label: 'Nhẹ', tone: 'y' };
  if (score <= 27) return { label: 'Trung bình', tone: 'y' };
  return { label: 'Nặng', tone: 'r' };
}

export function interpretUct(score: number | null | undefined): SeverityBadge | null {
  if (score == null || Number.isNaN(score)) return null;
  if (score >= 16) return { label: 'Kiểm soát hoàn toàn', tone: 'g' };
  if (score >= 12) return { label: 'Kiểm soát tốt', tone: 'g' };
  return { label: 'Chưa kiểm soát', tone: 'r' };
}

export function interpretAect(score: number | null | undefined): SeverityBadge | null {
  if (score == null || Number.isNaN(score)) return null;
  return score >= 10
    ? { label: 'Kiểm soát tốt', tone: 'g' }
    : { label: 'Chưa kiểm soát', tone: 'r' };
}

export function interpretDlqi(score: number | null | undefined): SeverityBadge | null {
  if (score == null || Number.isNaN(score)) return null;
  if (score <= 1) return { label: 'Không ảnh hưởng', tone: 'g' };
  if (score <= 5) return { label: 'Ảnh hưởng nhẹ', tone: 'g' };
  if (score <= 10) return { label: 'Ảnh hưởng trung bình', tone: 'y' };
  if (score <= 20) return { label: 'Ảnh hưởng rất lớn', tone: 'r' };
  return { label: 'Ảnh hưởng cực kỳ lớn', tone: 'r' };
}

export type StatusDisplay = { label: string; tone: 'ok' | 'warn' | 'err' | 'info' | 'muted' };

export type RecordStatus = 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled';

export const RECORD_STATUS_OPTIONS: ReadonlyArray<{ value: RecordStatus; label: string }> = [
  { value: 'draft', label: 'Nháp' },
  { value: 'pending', label: 'Chờ xử lý' },
  { value: 'in_progress', label: 'Đang xử lý' },
  { value: 'completed', label: 'Hoàn tất' },
  { value: 'cancelled', label: 'Đã hủy' },
];

export function isTerminalRecordStatus(status: string | null | undefined): boolean {
  const s = (status ?? '').toLowerCase();
  return s === 'completed' || s === 'cancelled';
}

/**
 * Valid status transitions enforced by backend PR #48:
 * - draft -> in_progress | cancelled (plus pending only for ADMIN, since a doctor in charge cannot set pending)
 * - pending -> in_progress | cancelled
 * - in_progress -> completed | cancelled
 * - completed | cancelled -> ADMIN only: in_progress | pending
 * Current status is always included first so the select displays the active state cleanly.
 */
export function allowedRecordStatusTransitions(
  currentStatus: string | null | undefined,
  role: 'DOCTOR' | 'ADMIN',
): RecordStatus[] {
  const cur = (currentStatus ?? '').toLowerCase() as RecordStatus;
  switch (cur) {
    case 'draft':
      return role === 'ADMIN'
        ? ['draft', 'pending', 'in_progress', 'cancelled']
        : ['draft', 'in_progress', 'cancelled'];
    case 'pending':
      return ['pending', 'in_progress', 'cancelled'];
    case 'in_progress':
      return ['in_progress', 'completed', 'cancelled'];
    case 'completed':
      return role === 'ADMIN' ? ['completed', 'in_progress', 'pending'] : ['completed'];
    case 'cancelled':
      return role === 'ADMIN' ? ['cancelled', 'in_progress', 'pending'] : ['cancelled'];
    default:
      return ['in_progress', 'completed', 'cancelled'];
  }
}

export function formatRecordStatus(status: string | null | undefined): StatusDisplay {
  switch ((status ?? '').toLowerCase()) {
    case 'draft':
      return { label: 'Nháp', tone: 'muted' };
    case 'pending':
      return { label: 'Chờ xử lý', tone: 'warn' };
    case 'in_progress':
      return { label: 'Đang xử lý', tone: 'info' };
    case 'completed':
      return { label: 'Hoàn tất', tone: 'ok' };
    case 'cancelled':
      return { label: 'Đã hủy', tone: 'err' };
    default:
      return { label: status || '—', tone: 'muted' };
  }
}

export function formatFilledBy(filledBy: string | null | undefined): string {
  switch ((filledBy ?? '').toLowerCase()) {
    case 'patient':
      return 'Bệnh nhân';
    case 'doctor':
      return 'Bác sĩ';
    case 'both':
      return 'Cả hai';
    default:
      return filledBy || '—';
  }
}
