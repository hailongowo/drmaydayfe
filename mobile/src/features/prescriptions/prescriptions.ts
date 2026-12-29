import { object, RequestError } from '@/core/http/contracts/decode';
import { pickerDate } from '@/shared/forms/values';
import { positiveInt } from '@/shared/utils/dates';

export const STOP_PURPOSES = [
  { id: 'Test huyet thanh tu than', label: 'Test huyết thanh tự thân' },
  { id: 'Test kich thich', label: 'Test kích thích' },
  { id: 'Khac', label: 'Khác' },
] as const;

export const PRESCRIPTION_STATUSES = [
  { id: 'DANG_DIEU_TRI', label: 'Đang điều trị' },
  { id: 'HOAN_THANH', label: 'Hoàn thành' },
  { id: 'HUY', label: 'Hủy' },
] as const;

export type MedicineItem = {
  medicineId: string;
  medicineName: string;
  treatmentGroup: string | null;
};

export type PrescriptionDrugItem = {
  prescriptionItemId?: string;
  medicineId: string | null;
  medicineName: string | null;
  customMedicineName: string | null;
  dosage: string;
  duration: string;
  treatmentPlanId: string | null;
};

export type PrescriptionItem = {
  prescriptionId: string;
  recordId: string;
  examId: string | null;
  prescribedDate: string;
  prescriptionStatus: string;
  treatmentNotes: string | null;
  stopMedicationNextTime: boolean;
  medicationsToStopBeforeFollowUp: string | null;
  items: PrescriptionDrugItem[];
};

export type StopInstructionItem = {
  stopInstructionId?: string;
  medicationToStop: string;
  stopFromDate: string | null;
  durationOffDays: number | null;
  purpose: string;
  otherPurposeDetails: string | null;
};

export type StopMedicationData = {
  prescriptionId: string;
  stopMedicationNextTime: boolean;
  instructions: StopInstructionItem[];
};

export type DrugDraftRow = {
  key: string;
  mode: 'catalog' | 'custom';
  medicineId: string;
  customMedicineName: string;
  dosage: string;
  duration: string;
  treatmentPlanId: string;
};

export type StopDraftRow = {
  key: string;
  medicationToStop: string;
  stopFromDate: string;
  durationOffDays: string;
  purpose: string;
  otherPurposeDetails: string;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

function reqIdStr(v: unknown): string {
  const n = positiveInt(v);
  if (!n) throw new RequestError('malformed');
  return String(n);
}

export function decodeMedicineList(data: unknown): MedicineItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!object(row)) throw new RequestError('malformed');
    const rawId = row.medicine_id ?? row.medication_id ?? row.id;
    const rawName = row.medicine_name ?? row.medication_name ?? row.name;
    if ((typeof rawId !== 'string' && typeof rawId !== 'number') || typeof rawName !== 'string' || !rawName.trim()) {
      throw new RequestError('malformed');
    }
    return {
      medicineId: String(rawId),
      medicineName: rawName.trim(),
      treatmentGroup: optStr(row.treatment_group),
    };
  });
}

function decodeDrugItem(data: unknown): PrescriptionDrugItem {
  if (!object(data)) throw new RequestError('malformed');
  return {
    prescriptionItemId: data.prescription_item_id != null ? String(data.prescription_item_id) : undefined,
    medicineId: data.medicine_id != null ? String(data.medicine_id) : null,
    medicineName: optStr(data.medicine_name),
    customMedicineName: optStr(data.custom_medicine_name),
    dosage: typeof data.dosage === 'string' ? data.dosage : '',
    duration: typeof data.duration === 'string' ? data.duration : '',
    treatmentPlanId: data.treatment_plan_id != null ? String(data.treatment_plan_id) : null,
  };
}

export function decodePrescription(expectedRecordId?: number) {
  return (data: unknown): PrescriptionItem => {
    if (!object(data)) throw new RequestError('malformed');
    const prescriptionId = reqIdStr(data.prescription_id);
    const recordId = reqIdStr(data.record_id);
    if (expectedRecordId !== undefined && recordId !== String(expectedRecordId)) {
      throw new RequestError('malformed');
    }
    if (
      typeof data.prescribed_date !== 'string' || !data.prescribed_date.trim() ||
      typeof data.prescription_status !== 'string' || !data.prescription_status.trim()
    ) {
      throw new RequestError('malformed');
    }
    const items = Array.isArray(data.items) ? data.items.map(decodeDrugItem) : [];
    const examIdNum = data.exam_id != null ? positiveInt(data.exam_id) : undefined;
    return {
      prescriptionId,
      recordId,
      examId: examIdNum ? String(examIdNum) : null,
      prescribedDate: data.prescribed_date,
      prescriptionStatus: data.prescription_status,
      treatmentNotes: optStr(data.treatment_notes),
      stopMedicationNextTime: Boolean(data.stop_medication_next_time),
      medicationsToStopBeforeFollowUp: optStr(data.medications_to_stop_before_follow_up),
      items,
    };
  };
}

export function decodePrescriptionList(expectedRecordId?: number) {
  const one = decodePrescription(expectedRecordId);
  return (data: unknown): PrescriptionItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

export function decodeStopMedication(expectedPrescriptionId: string) {
  return (data: unknown): StopMedicationData => {
    if (!object(data)) throw new RequestError('malformed');
    const prescriptionId = reqIdStr(data.prescription_id);
    if (prescriptionId !== expectedPrescriptionId) throw new RequestError('malformed');
    const rawList = Array.isArray(data.instructions) ? data.instructions : [];
    const instructions: StopInstructionItem[] = rawList.map(item => {
      if (!object(item) || typeof item.medication_to_stop !== 'string' || typeof item.purpose !== 'string') {
        throw new RequestError('malformed');
      }
      const days = item.duration_off_days ?? null;
      if (days !== null && (typeof days !== 'number' || !Number.isInteger(days) || days < 0)) {
        throw new RequestError('malformed');
      }
      return {
        stopInstructionId: item.stop_instruction_id != null ? String(item.stop_instruction_id) : undefined,
        medicationToStop: item.medication_to_stop,
        stopFromDate: optStr(item.stop_from_date),
        durationOffDays: days,
        purpose: item.purpose,
        otherPurposeDetails: optStr(item.other_purpose_details),
      };
    });
    return {
      prescriptionId,
      stopMedicationNextTime: Boolean(data.stop_medication_next_time),
      instructions,
    };
  };
}

export function validatePrescriptionForm(params: {
  mode: 'create' | 'edit';
  recordId: number;
  examId?: number;
  prescribedDate: string;
  status: string;
  treatmentNotes: string;
  stopNextTime: boolean;
  medicationsToStop: string;
  rows: readonly DrugDraftRow[];
}) {
  const errors: string[] = [];

  if (params.mode === 'create' && (!params.examId || !Number.isSafeInteger(params.examId) || params.examId <= 0)) {
    errors.push('Chọn phiên khám gắn với đơn thuốc.');
  }
  if (params.mode === 'create' && (!params.prescribedDate.trim() || !pickerDate(params.prescribedDate.trim(), 'date'))) {
    errors.push('Chọn ngày kê đơn hợp lệ.');
  }
  if (!params.status.trim()) {
    errors.push('Chọn trạng thái đơn thuốc.');
  }
  if (params.stopNextTime && !params.medicationsToStop.trim()) {
    errors.push('Nhập thuốc cần ngừng trước lần khám tới.');
  }
  if (params.rows.length === 0) {
    errors.push('Đơn thuốc cần ít nhất một dòng thuốc.');
  }

  const wireItems: Record<string, unknown>[] = [];
  params.rows.forEach((row, index) => {
    const num = index + 1;
    const medId = row.mode === 'catalog' ? row.medicineId.trim() : '';
    const customName = row.mode === 'custom' ? row.customMedicineName.trim() : '';
    const dosage = row.dosage.trim();
    const duration = row.duration.trim();

    if ((medId && customName) || (!medId && !customName)) {
      errors.push(`Dòng ${num}: chọn đúng một thuốc trong danh mục hoặc nhập tên thuốc riêng.`);
    }
    if (medId.length > 50) errors.push(`Dòng ${num}: mã thuốc tối đa 50 ký tự.`);
    if (customName.length > 255) errors.push(`Dòng ${num}: tên thuốc riêng tối đa 255 ký tự.`);
    if (!dosage || dosage.length > 100) errors.push(`Dòng ${num}: liều dùng bắt buộc (tối đa 100 ký tự).`);
    if (!duration || duration.length > 100) errors.push(`Dòng ${num}: thời gian dùng bắt buộc (tối đa 100 ký tự).`);

    wireItems.push({
      ...(medId ? { medicine_id: medId } : { custom_medicine_name: customName }),
      dosage,
      duration,
      ...(row.treatmentPlanId.trim() ? { treatment_plan_id: row.treatmentPlanId.trim() } : {}),
    });
  });

  const valid = errors.length === 0;
  const body: Record<string, unknown> | undefined = valid
    ? {
      ...(params.mode === 'create'
        ? { record_id: params.recordId, exam_id: params.examId, prescribed_date: params.prescribedDate.trim() }
        : {}),
      prescription_status: params.status.trim(),
      ...(params.treatmentNotes.trim() ? { treatment_notes: params.treatmentNotes.trim() } : {}),
      stop_medication_next_time: params.stopNextTime,
      ...(params.stopNextTime ? { medications_to_stop_before_follow_up: params.medicationsToStop.trim() } : {}),
      items: wireItems,
    }
    : undefined;

  return { valid, errors, body };
}

export function validateStopInstructions(prescriptionId: string, rows: readonly StopDraftRow[]) {
  const errors: string[] = [];
  const validPurposes = new Set<string>(STOP_PURPOSES.map(p => p.id));
  const wireRows: Record<string, unknown>[] = [];

  rows.forEach((row, index) => {
    const num = index + 1;
    const med = row.medicationToStop.trim();
    const date = row.stopFromDate.trim();
    const days = row.durationOffDays.trim();
    const purpose = row.purpose.trim();
    const details = row.otherPurposeDetails.trim();

    if (!med || med.length > 255) errors.push(`Dòng ${num}: nhập tên thuốc cần ngừng (tối đa 255 ký tự).`);
    if (date && !pickerDate(date, 'date')) errors.push(`Dòng ${num}: ngày bắt đầu ngừng không hợp lệ.`);
    let daysNum: number | undefined;
    if (days) {
      if (!/^\d+$/.test(days)) errors.push(`Dòng ${num}: số ngày ngừng phải là số nguyên không âm.`);
      else daysNum = Number(days);
    }
    if (!validPurposes.has(purpose)) errors.push(`Dòng ${num}: chọn mục đích ngừng thuốc hợp lệ.`);
    if (purpose === 'Khac' && (!details || details.length > 255)) {
      errors.push(`Dòng ${num}: mục đích "Khác" bắt buộc nhập chi tiết (tối đa 255 ký tự).`);
    }

    wireRows.push({
      medication_to_stop: med,
      ...(date ? { stop_from_date: date } : {}),
      ...(daysNum !== undefined ? { duration_off_days: daysNum } : {}),
      purpose,
      ...(purpose === 'Khac' ? { other_purpose_details: details } : {}),
    });
  });

  const valid = errors.length === 0;
  const body = valid
    ? { prescription_id: Number(prescriptionId), instructions: wireRows }
    : undefined;
  return { valid, errors, body };
}
