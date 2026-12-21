import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type WhealCharacteristic = {
  id: number;
  name: string;
  description: string | null;
};

export type LesionDetailItem = {
  lesionDetailId: number;
  examId: number;
  recordType: 'CAP' | 'MAN';
  location: string | null;
  lesionType: string | null;
  maximumSizeMm: number | null;
  averageDuration: number | null;
  whealCount: number | null;
  associatedAngioedema: boolean | null;
  whealCharacteristicId: number | null;
  whealCharacteristicName: string | null;
  size: number | null;
  duration: number | null;
  medicationStatus: string | null;
  quantity: number | null;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

function optNum(v: unknown): number | null {
  if (v == null) return null;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export function decodeWhealCharacteristics(data: unknown): WhealCharacteristic[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!object(row)) throw new RequestError('malformed');
    const id = positiveInt(row.wheal_characteristic_id);
    if (!id || typeof row.characteristic_name !== 'string') throw new RequestError('malformed');
    return {
      id,
      name: row.characteristic_name,
      description: optStr(row.description),
    };
  });
}

export function decodeLesionDetail(data: unknown): LesionDetailItem {
  if (!object(data)) throw new RequestError('malformed');
  const lesionDetailId = positiveInt(data.lesion_detail_id);
  const examId = positiveInt(data.exam_id);
  const recordType = data.record_type === 'MAN' ? 'MAN' : data.record_type === 'CAP' ? 'CAP' : null;
  if (!lesionDetailId || !examId || !recordType) throw new RequestError('malformed');
  return {
    lesionDetailId,
    examId,
    recordType,
    location: optStr(data.location),
    lesionType: optStr(data.lesion_type),
    maximumSizeMm: optNum(data.maximum_size_mm),
    averageDuration: optNum(data.average_duration),
    whealCount: optNum(data.wheal_count),
    associatedAngioedema: typeof data.associated_angioedema === 'boolean' ? data.associated_angioedema : null,
    whealCharacteristicId: positiveInt(data.wheal_characteristic_id) ?? null,
    whealCharacteristicName: optStr(data.wheal_characteristic_name),
    size: optNum(data.size),
    duration: optNum(data.duration),
    medicationStatus: optStr(data.medication_status),
    quantity: optNum(data.quantity),
  };
}

export function decodeLesionDetailList(data: unknown): LesionDetailItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeLesionDetail);
}

export type LesionDraft = {
  // CAP
  location: string;
  lesionType: string;
  maximumSizeMm: string;
  averageDuration: string;
  whealCount: string;
  associatedAngioedema: '' | 'true' | 'false';
  // MAN
  whealCharacteristicId: string;
  size: string;
  duration: string;
  quantity: string;
  medicationStatus: string;
};

export function validateLesionDraft(recordType: 'CAP' | 'MAN', draft: LesionDraft) {
  const errors: string[] = [];
  const item: Record<string, unknown> = {};

  const parseNum = (raw: string, label: string, intOnly = false): number | undefined => {
    const s = raw.trim();
    if (!s) return undefined;
    if (intOnly && !/^\d+$/.test(s)) {
      errors.push(`${label} phải là số nguyên không âm.`);
      return undefined;
    }
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0) {
      errors.push(`${label} phải là số không âm.`);
      return undefined;
    }
    return n;
  };

  if (recordType === 'CAP') {
    if (draft.location.trim()) item.location = draft.location.trim();
    if (draft.lesionType.trim()) item.lesion_type = draft.lesionType.trim();
    const maxSize = parseNum(draft.maximumSizeMm, 'Kích thước tối đa (mm)');
    const avgDur = parseNum(draft.averageDuration, 'Thời gian tồn tại (giờ)');
    const count = parseNum(draft.whealCount, 'Số lượng sẩn', true);
    if (maxSize !== undefined) item.maximum_size_mm = maxSize;
    if (avgDur !== undefined) item.average_duration = avgDur;
    if (count !== undefined) item.wheal_count = count;
    if (draft.associatedAngioedema) item.associated_angioedema = draft.associatedAngioedema === 'true';
  } else {
    if (draft.whealCharacteristicId.trim()) item.wheal_characteristic_id = draft.whealCharacteristicId.trim();
    const size = parseNum(draft.size, 'Kích thước (mm)');
    const dur = parseNum(draft.duration, 'Thời gian tồn tại (giờ)');
    const qty = parseNum(draft.quantity, 'Số lượng', true);
    if (size !== undefined) item.size = size;
    if (dur !== undefined) item.duration = dur;
    if (qty !== undefined) item.quantity = qty;
    if (draft.medicationStatus.trim()) item.medication_status = draft.medicationStatus.trim();
  }

  if (Object.keys(item).length === 0 && errors.length === 0) {
    errors.push('Nhập ít nhất một thông tin tổn thương.');
  }
  const valid = errors.length === 0;
  return { valid, errors, item: valid ? item : undefined };
}
