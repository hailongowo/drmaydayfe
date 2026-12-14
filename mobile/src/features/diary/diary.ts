import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export const HSS_OPTIONS = [
  { id: '0', value: 0, label: '0 — Không có sẩn phù' },
  { id: '1', value: 1, label: '1 — Nhẹ (dưới 20 sẩn phù / 24 giờ)' },
  { id: '2', value: 2, label: '2 — Trung bình (20–50 sẩn phù / 24 giờ)' },
  { id: '3', value: 3, label: '3 — Nặng (trên 50 sẩn phù hoặc mảng lớn hợp nhất)' },
] as const;

export const ISS_OPTIONS = [
  { id: '0', value: 0, label: '0 — Không ngứa' },
  { id: '1', value: 1, label: '1 — Nhẹ (có ngứa nhưng không gây khó chịu)' },
  { id: '2', value: 2, label: '2 — Trung bình (ngứa nhiều, chưa ảnh hưởng sinh hoạt hoặc ngủ)' },
  { id: '3', value: 3, label: '3 — Nặng (ngứa dữ dội, ảnh hưởng sinh hoạt hoặc giấc ngủ)' },
] as const;

export type Uas7Eligibility = {
  isEligible: boolean;
  activeRecordId: string | null;
  activeCycleId: string | null;
  currentDayInCycle: number | null;
  scoredToday: boolean;
  todayScoreId: string | null;
};

export type Uas7ScoreLog = {
  uas7Id: string;
  recordId: string;
  cycleId: string;
  hssScore: number;
  issScore: number;
  totalScore: number;
  scoreDate: string;
  cycleDayNumber: number;
  dailyStatus: string;
  medicationAdherenceStatus: string | null;
  createdAt: string | null;
};

export type Uas7CycleSummary = {
  cycleId: string;
  patientId: string;
  startDate: string;
  endDate: string;
  cycleStatus: string;
  eligibleDayCount: number;
  createdAt: string | null;
};

export type Uas7CycleDetail = Uas7CycleSummary & {
  logs: Uas7ScoreLog[];
  hasDuplicateDays: boolean;
};

export type Uas7UpdatedScore = {
  uas7ScoreId: number;
  cycleId: number;
  chronicRecordId: number;
  patientId: number;
  scoreDate: string;
  cycleDayNumber: number;
  hssScore: number;
  issScore: number;
  dailyUasScore: number;
  dailyStatus: string;
};

function idString(value: unknown): string | null {
  if (value == null) return null;
  const num = positiveInt(value);
  if (num === undefined) throw new RequestError('malformed');
  return String(num);
}

function requiredIdString(value: unknown): string {
  const parsed = idString(value);
  if (!parsed) throw new RequestError('malformed');
  return parsed;
}

function scoreInt(value: unknown, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) {
    throw new RequestError('malformed');
  }
  return value;
}

export function decodeEligibility(data: unknown): Uas7Eligibility {
  if (!object(data) || typeof data.is_eligible !== 'boolean' || typeof data.scored_today !== 'boolean') {
    throw new RequestError('malformed');
  }
  const day = data.current_day_in_cycle ?? null;
  if (day !== null && (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 7)) {
    throw new RequestError('malformed');
  }
  return {
    isEligible: data.is_eligible,
    activeRecordId: idString(data.active_record_id),
    activeCycleId: idString(data.active_cycle_id),
    currentDayInCycle: day,
    scoredToday: data.scored_today,
    todayScoreId: idString(data.today_score_id),
  };
}

export function decodeScoreLog(data: unknown): Uas7ScoreLog {
  if (!object(data)) throw new RequestError('malformed');
  const uas7Id = requiredIdString(data.uas7_id);
  const recordId = requiredIdString(data.record_id);
  const cycleId = requiredIdString(data.cycle_id);
  const hssScore = scoreInt(data.hss_score, 3);
  const issScore = scoreInt(data.iss_score, 3);
  const totalScore = scoreInt(data.total_score, 6);
  if (
    typeof data.score_date !== 'string' || !data.score_date.trim() ||
    typeof data.cycle_day_number !== 'number' || !Number.isInteger(data.cycle_day_number) ||
    data.cycle_day_number < 1 || data.cycle_day_number > 7 ||
    typeof data.daily_status !== 'string' || !data.daily_status.trim()
  ) {
    throw new RequestError('malformed');
  }
  return {
    uas7Id,
    recordId,
    cycleId,
    hssScore,
    issScore,
    totalScore,
    scoreDate: data.score_date,
    cycleDayNumber: data.cycle_day_number,
    dailyStatus: data.daily_status,
    medicationAdherenceStatus: typeof data.medication_adherence_status === 'string' ? data.medication_adherence_status : null,
    createdAt: typeof data.created_at === 'string' ? data.created_at : null,
  };
}

export function decodeCycleSummary(expectedPatientId?: number) {
  return (data: unknown): Uas7CycleSummary => {
    if (!object(data)) throw new RequestError('malformed');
    const cycleId = requiredIdString(data.cycle_id);
    const patientId = requiredIdString(data.patient_id);
    if (expectedPatientId !== undefined && patientId !== String(expectedPatientId)) {
      throw new RequestError('malformed');
    }
    if (
      typeof data.start_date !== 'string' || !data.start_date.trim() ||
      typeof data.end_date !== 'string' || !data.end_date.trim() ||
      typeof data.cycle_status !== 'string' || !data.cycle_status.trim() ||
      typeof data.eligible_day_count !== 'number' || !Number.isInteger(data.eligible_day_count) ||
      data.eligible_day_count < 0 || data.eligible_day_count > 7
    ) {
      throw new RequestError('malformed');
    }
    return {
      cycleId,
      patientId,
      startDate: data.start_date,
      endDate: data.end_date,
      cycleStatus: data.cycle_status,
      eligibleDayCount: data.eligible_day_count,
      createdAt: typeof data.created_at === 'string' ? data.created_at : null,
    };
  };
}

export function decodeCycleList(expectedPatientId: number) {
  const one = decodeCycleSummary(expectedPatientId);
  return (data: unknown): Uas7CycleSummary[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

export function decodeCycleDetail(expectedPatientId?: number) {
  const base = decodeCycleSummary(expectedPatientId);
  return (data: unknown): Uas7CycleDetail => {
    const summary = base(data);
    const rawLogs = (data as Record<string, unknown>).logs;
    if (!Array.isArray(rawLogs)) throw new RequestError('malformed');
    const logs = rawLogs.map(decodeScoreLog);
    const seenDays = new Set<number>();
    let hasDuplicateDays = false;
    for (const log of logs) {
      if (seenDays.has(log.cycleDayNumber)) hasDuplicateDays = true;
      seenDays.add(log.cycleDayNumber);
    }
    return { ...summary, logs, hasDuplicateDays };
  };
}

export function decodeUpdatedScore(data: unknown): Uas7UpdatedScore {
  if (!object(data)) throw new RequestError('malformed');
  const uas7ScoreId = positiveInt(data.uas7_score_id);
  const cycleId = positiveInt(data.cycle_id);
  const chronicRecordId = positiveInt(data.chronic_record_id);
  const patientId = positiveInt(data.patient_id);
  if (!uas7ScoreId || !cycleId || !chronicRecordId || !patientId) {
    throw new RequestError('malformed');
  }
  if (
    typeof data.score_date !== 'string' || !data.score_date.trim() ||
    typeof data.cycle_day_number !== 'number' || !Number.isInteger(data.cycle_day_number) ||
    typeof data.daily_status !== 'string' || !data.daily_status.trim()
  ) {
    throw new RequestError('malformed');
  }
  return {
    uas7ScoreId,
    cycleId,
    chronicRecordId,
    patientId,
    scoreDate: data.score_date,
    cycleDayNumber: data.cycle_day_number,
    hssScore: scoreInt(data.hss_score, 3),
    issScore: scoreInt(data.iss_score, 3),
    dailyUasScore: scoreInt(data.daily_uas_score, 6),
    dailyStatus: data.daily_status,
  };
}

export function parseScoreChoice(raw: string): number | undefined {
  if (raw === '0' || raw === '1' || raw === '2' || raw === '3') return Number(raw);
  return undefined;
}
