import { object, RequestError } from '@/core/http/contracts/decode';
import { parseDecimalNumber } from '@/features/visits/visits';
import { positiveInt, toOffsetIso } from '@/shared/utils/dates';

export type VitalSignItem = {
  vitalSignId: number;
  examId: number;
  measuredAt: string | null;
  heartRate: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  respiratoryRate: number | null;
  oxygenSaturation: number | null;
  temperature: number | null;
  consciousnessLevel: string | null;
};

export type VitalsDraft = {
  measuredAt: string;
  heartRate: string;
  systolicBp: string;
  diastolicBp: string;
  respiratoryRate: string;
  oxygenSaturation: string;
  temperature: string;
  consciousnessLevel: string;
};

export const emptyVitalsDraft = (): VitalsDraft => ({
  measuredAt: toOffsetIso(),
  heartRate: '',
  systolicBp: '',
  diastolicBp: '',
  respiratoryRate: '',
  oxygenSaturation: '',
  temperature: '',
  consciousnessLevel: '',
});

function optNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v !== 'number' || Number.isNaN(v)) throw new RequestError('malformed');
  return v;
}

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

export function decodeVitalSign(expectedExamId?: number) {
  return (data: unknown): VitalSignItem => {
    if (!object(data)) throw new RequestError('malformed');
    const vitalSignId = positiveInt(data.vital_sign_id);
    const examId = positiveInt(data.exam_id);
    if (!vitalSignId || !examId || (expectedExamId !== undefined && examId !== expectedExamId)) {
      throw new RequestError('malformed');
    }
    return {
      vitalSignId,
      examId,
      measuredAt: optStr(data.measured_at),
      heartRate: optNum(data.heart_rate),
      systolicBp: optNum(data.systolic_blood_pressure),
      diastolicBp: optNum(data.diastolic_blood_pressure),
      respiratoryRate: optNum(data.respiratory_rate),
      oxygenSaturation: optNum(data.oxygen_saturation),
      temperature: optNum(data.temperature),
      consciousnessLevel: optStr(data.consciousness_level),
    };
  };
}

export function decodeVitalSignsList(expectedExamId: number) {
  const one = decodeVitalSign(expectedExamId);
  return (data: unknown): VitalSignItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

function parsePositiveInt(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  if (!/^\d+$/.test(t)) return NaN;
  const n = Number(t);
  return Number.isSafeInteger(n) && n > 0 ? n : NaN;
}

export function validateVitalsDraft(examId: number, draft: VitalsDraft) {
  const errors: Partial<Record<keyof VitalsDraft, string>> = {};
  const body: Record<string, unknown> = { exam_id: String(examId) };
  let valueCount = 0;

  if (draft.measuredAt.trim()) {
    body.thoi_diem_do = draft.measuredAt.trim();
  }

  const hr = parsePositiveInt(draft.heartRate);
  if (hr !== undefined) {
    if (Number.isNaN(hr) || hr > 300) errors.heartRate = 'Mạch phải là số nguyên dương (1–300 lần/phút).';
    else { body.mach_lan_phut = hr; valueCount++; }
  }

  const sys = parsePositiveInt(draft.systolicBp);
  if (sys !== undefined) {
    if (Number.isNaN(sys) || sys > 350) errors.systolicBp = 'Huyết áp tâm thu phải là số nguyên dương.';
    else { body.huyet_ap_tam_thu = sys; valueCount++; }
  }

  const dia = parsePositiveInt(draft.diastolicBp);
  if (dia !== undefined) {
    if (Number.isNaN(dia) || dia > 250) errors.diastolicBp = 'Huyết áp tâm trương phải là số nguyên dương.';
    else { body.huyet_ap_tam_truong = dia; valueCount++; }
  }

  if (sys !== undefined && dia !== undefined && !Number.isNaN(sys) && !Number.isNaN(dia) && dia >= sys) {
    errors.diastolicBp = 'Huyết áp tâm trương phải nhỏ hơn huyết áp tâm thu.';
  }

  const rr = parsePositiveInt(draft.respiratoryRate);
  if (rr !== undefined) {
    if (Number.isNaN(rr) || rr > 120) errors.respiratoryRate = 'Nhịp thở phải là số nguyên dương.';
    else { body.nhip_tho_lan_phut = rr; valueCount++; }
  }

  if (draft.oxygenSaturation.trim()) {
    const spo2 = parseDecimalNumber(draft.oxygenSaturation);
    if (spo2 === undefined || spo2 < 0 || spo2 > 100) {
      errors.oxygenSaturation = 'SpO₂ phải nằm trong khoảng 0 đến 100%.';
    } else {
      body.spo2_phan_tram = spo2;
      valueCount++;
    }
  }

  if (draft.temperature.trim()) {
    const temp = parseDecimalNumber(draft.temperature);
    if (temp === undefined || temp < 30 || temp > 45) {
      errors.temperature = 'Nhiệt độ phải nằm trong khoảng 30 đến 45 °C.';
    } else {
      body.temperature = temp;
      valueCount++;
    }
  }

  if (draft.consciousnessLevel.trim()) {
    body.consciousness_level = draft.consciousnessLevel.trim();
    valueCount++;
  }

  const valid = Object.keys(errors).length === 0 && valueCount > 0;
  return { valid, errors, body, emptyValues: valueCount === 0 };
}
