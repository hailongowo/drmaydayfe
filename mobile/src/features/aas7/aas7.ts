import { RequestError } from '@/core/http/contracts/decode';

export type Aas7Log = {
  aasId: number;
  patientId: number;
  recordId: number | null;
  trackingDate: string;
  hasSwellingEpisode: boolean;
  onsetTime: string | null;
  discomfortLevel: number | null;
  activityLimitation: number | null;
  appearanceImpact: number | null;
  overallSeverity: number | null;
  dailyAasScore: number;
  updatedAt: string;
};

export type Aas7Draft = {
  date: string;
  hasSwellingEpisode: '' | 'true' | 'false';
  onsetAt: string;
  discomfortLevel: string;
  activityLimitation: string;
  appearanceImpact: string;
  overallSeverity: string;
};

export const ONSET_OPTIONS = [
  { id: '0h - 8h', label: '0h – 8h' },
  { id: '8h - 16h', label: '8h – 16h' },
  { id: '16h - 0h', label: '16h – 0h' },
] as const;

export const DISCOMFORT_OPTIONS = [
  { id: '0', label: '0 · Không khó chịu' },
  { id: '1', label: '1 · Nhẹ', shortLabel: 'Nhẹ' },
  { id: '2', label: '2 · Vừa', shortLabel: 'Vừa' },
  { id: '3', label: '3 · Nặng', shortLabel: 'Nặng' },
] as const;

export const ACTIVITY_OPTIONS = [
  { id: '0', label: '0 · Không hạn chế' },
  { id: '1', label: '1 · Nhẹ', shortLabel: 'Nhẹ' },
  { id: '2', label: '2 · Nặng', shortLabel: 'Nặng' },
  { id: '3', label: '3 · Không thể hoạt động', shortLabel: 'Không thể hoạt động' },
] as const;

export const APPEARANCE_OPTIONS = [
  { id: '0', label: '0 · Không ảnh hưởng' },
  { id: '1', label: '1 · Nhẹ', shortLabel: 'Nhẹ' },
  { id: '2', label: '2 · Trung bình', shortLabel: 'Trung bình' },
  { id: '3', label: '3 · Nặng', shortLabel: 'Nặng' },
] as const;

export const SEVERITY_OPTIONS = [
  { id: '0', label: '0 · Không nghiêm trọng' },
  { id: '1', label: '1 · Nhẹ', shortLabel: 'Nhẹ' },
  { id: '2', label: '2 · Vừa', shortLabel: 'Vừa' },
  { id: '3', label: '3 · Nặng', shortLabel: 'Nặng' },
] as const;

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new RequestError('malformed');
  return raw as Record<string, unknown>;
}

function asInt(val: unknown): number {
  if (typeof val !== 'number' || !Number.isInteger(val)) throw new RequestError('malformed');
  return val;
}

function asOptInt(val: unknown): number | null {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'number' || !Number.isInteger(val)) throw new RequestError('malformed');
  return val;
}

function asStr(val: unknown): string {
  if (typeof val !== 'string' || !val.trim()) throw new RequestError('malformed');
  return val;
}

function asOptStr(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') throw new RequestError('malformed');
  return val;
}

function asBool(val: unknown): boolean {
  if (typeof val !== 'boolean') throw new RequestError('malformed');
  return val;
}

export function decodeAas7WriteResponse(raw: unknown): Aas7Log {
  const o = asRecord(raw);
  const dailyAasScore = asInt(o.daily_aas_score);
  if (dailyAasScore < 0 || dailyAasScore > 12) throw new RequestError('malformed');
  return {
    aasId: asInt(o.aas_id),
    patientId: asInt(o.patient_id),
    recordId: asOptInt(o.record_id),
    trackingDate: asStr(o.tracking_date).slice(0, 10),
    hasSwellingEpisode: asBool(o.has_swelling_episode),
    onsetTime: asOptStr(o.onset_at),
    discomfortLevel: asOptInt(o.discomfort_level),
    activityLimitation: asOptInt(o.activity_limitation),
    appearanceImpact: asOptInt(o.appearance_impact),
    overallSeverity: asOptInt(o.overall_severity),
    dailyAasScore,
    updatedAt: asStr(o.updated_at),
  };
}

export function decodeAas7List(expectedPatientId?: number) {
  return (raw: unknown): Aas7Log[] => {
    if (!Array.isArray(raw)) throw new RequestError('malformed');
    return raw.map(item => {
      const o = asRecord(item);
      const patientId = asInt(o.patient_id);
      if (expectedPatientId !== undefined && patientId !== expectedPatientId) {
        throw new RequestError('malformed');
      }
      const dailyAasScore = asInt(o.daily_aas_score);
      if (dailyAasScore < 0 || dailyAasScore > 12) throw new RequestError('malformed');
      return {
        aasId: asInt(o.aas7_score_id),
        patientId,
        recordId: asOptInt(o.chronic_record_id),
        trackingDate: asStr(o.tracking_date).slice(0, 10),
        hasSwellingEpisode: asBool(o.has_swelling_episode),
        onsetTime: asOptStr(o.onset_time),
        discomfortLevel: asOptInt(o.discomfort_level),
        activityLimitation: asOptInt(o.activity_limitation),
        appearanceImpact: asOptInt(o.appearance_impact),
        overallSeverity: asOptInt(o.overall_severity),
        dailyAasScore,
        updatedAt: asStr(o.updated_at),
      };
    });
  };
}

export function parseAasScore(val: string): number | undefined {
  if (!/^[0-3]$/.test(val.trim())) return undefined;
  return Number(val.trim());
}

export function validateAas7Create(
  draft: Aas7Draft,
  todayStr: string,
  recordId?: number,
): { valid: boolean; errors: Partial<Record<keyof Aas7Draft, string>>; body?: Record<string, unknown> } {
  const errors: Partial<Record<keyof Aas7Draft, string>> = {};
  const dateStr = draft.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    errors.date = 'Vui lòng chọn ngày hợp lệ.';
  } else if (dateStr > todayStr) {
    errors.date = 'Không thể ghi nhật ký cho ngày trong tương lai.';
  }

  if (draft.hasSwellingEpisode !== 'true' && draft.hasSwellingEpisode !== 'false') {
    errors.hasSwellingEpisode = 'Chọn có hoặc không có đợt sưng phù.';
  }

  const hasEpisode = draft.hasSwellingEpisode === 'true';
  const body: Record<string, unknown> = {
    date: dateStr,
    has_swelling_episode: hasEpisode,
  };
  if (recordId !== undefined) body.record_id = recordId;

  if (hasEpisode) {
    const onset = draft.onsetAt.trim();
    if (onset.length > 50) {
      errors.onsetAt = 'Thời điểm tối đa 50 ký tự.';
    } else if (onset) {
      body.onset_at = onset;
    }

    const d = parseAasScore(draft.discomfortLevel);
    const a = parseAasScore(draft.activityLimitation);
    const p = parseAasScore(draft.appearanceImpact);
    const s = parseAasScore(draft.overallSeverity);
    if (d === undefined) errors.discomfortLevel = 'Chọn mức khó chịu (0–3).';
    if (a === undefined) errors.activityLimitation = 'Chọn mức hạn chế hoạt động (0–3).';
    if (p === undefined) errors.appearanceImpact = 'Chọn mức ảnh hưởng ngoại hình (0–3).';
    if (s === undefined) errors.overallSeverity = 'Chọn mức độ nghiêm trọng chung (0–3).';

    if (d !== undefined && a !== undefined && p !== undefined && s !== undefined) {
      body.discomfort_level = d;
      body.activity_limitation = a;
      body.appearance_impact = p;
      body.overall_severity = s;
    }
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors, body: valid ? body : undefined };
}

export function validateAas7Update(
  draft: Aas7Draft,
): { valid: boolean; errors: Partial<Record<keyof Aas7Draft, string>>; body?: Record<string, unknown> } {
  const errors: Partial<Record<keyof Aas7Draft, string>> = {};
  if (draft.hasSwellingEpisode !== 'true' && draft.hasSwellingEpisode !== 'false') {
    errors.hasSwellingEpisode = 'Chọn có hoặc không có đợt sưng phù.';
  }

  const hasEpisode = draft.hasSwellingEpisode === 'true';
  const body: Record<string, unknown> = {
    has_swelling_episode: hasEpisode,
  };

  if (hasEpisode) {
    const onset = draft.onsetAt.trim();
    if (onset.length > 50) {
      errors.onsetAt = 'Thời điểm tối đa 50 ký tự.';
    } else {
      body.onset_at = onset;
    }

    const d = parseAasScore(draft.discomfortLevel);
    const a = parseAasScore(draft.activityLimitation);
    const p = parseAasScore(draft.appearanceImpact);
    const s = parseAasScore(draft.overallSeverity);
    if (d === undefined) errors.discomfortLevel = 'Chọn mức khó chịu (0–3).';
    if (a === undefined) errors.activityLimitation = 'Chọn mức hạn chế hoạt động (0–3).';
    if (p === undefined) errors.appearanceImpact = 'Chọn mức ảnh hưởng ngoại hình (0–3).';
    if (s === undefined) errors.overallSeverity = 'Chọn mức độ nghiêm trọng chung (0–3).';

    if (d !== undefined && a !== undefined && p !== undefined && s !== undefined) {
      body.discomfort_level = d;
      body.activity_limitation = a;
      body.appearance_impact = p;
      body.overall_severity = s;
    }
  }

  const valid = Object.keys(errors).length === 0;
  return { valid, errors, body: valid ? body : undefined };
}

export function sumRecent7DaysAas(logs: readonly Aas7Log[], todayStr: string): { total: number; daysLogged: number } {
  const [y, m, d] = todayStr.split('-').map(Number);
  const cutoff = new Date(y, m - 1, d - 6);
  const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  const recent = logs.filter(l => l.trackingDate >= cutoffStr && l.trackingDate <= todayStr);
  return {
    total: recent.reduce((acc, item) => acc + item.dailyAasScore, 0),
    daysLogged: recent.length,
  };
}
