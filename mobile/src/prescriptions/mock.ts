import type { Reply } from '../auth/contracts.ts';
import {
  ACTIVE_INGREDIENT_MAX, ADDITIONAL_NAME_MAX, canReadPrescriptions, canWritePrescriptions,
  DOSAGE_MAX, DURATION_MAX, isIsoDate, isMedicineGroup, isPrescriptionStatus, isStopPurpose,
  MEDICATION_ID_MAX, MEDICATION_TO_STOP_MAX, MEDICINE_NAME_MAX, OTHER_PURPOSE_MAX,
  PrescriptionsError, TREATMENT_PLAN_ID_MAX, validationErrorMessage,
} from './contracts.ts';
import type {
  CreateMedicineWireBody, CreatePrescriptionWireBody, MedicineGroup, PrescriptionsAccess,
  PrescriptionItemWireBody, PrescriptionsScope, PrescriptionsSource, PrescriptionStatus,
  StopInstructionWireBody, StopPurpose, UpdateMedicineWireBody, UpdatePrescriptionWireBody,
  UpsertStopMedicationWireBody,
} from './contracts.ts';

type KnownExam = {
  examId: string;
  recordId: string;
  patientAccountId: string;
  patientPersonIds: readonly string[];
  assignedDoctorAccountId: string;
};

type StoredItem = {
  chi_tiet_id: string;
  ma_thuoc: string | null;
  ten_thuoc_bo_sung: string | null;
  lieu_dung: string;
  thoi_gian_dung: string;
  ma_ke_hoach_dieu_tri: string | null;
};

type StoredPrescription = {
  prescription_id: string;
  record_id: string;
  phien_kham_id: string;
  ngay_ke_don: string;
  trang_thai_don: PrescriptionStatus;
  ghi_chu_dieu_tri: string | null;
  ngung_thuoc_lan_sau: boolean;
  items: StoredItem[];
};

type StoredStopInstruction = {
  chi_dan_id: string;
  thuoc_can_ngung: string;
  ngung_tu_ngay: string | null;
  thoi_gian_ngung_ngay: number | null;
  muc_dich: StopPurpose | null;
  muc_dich_khac_ghi_ro: string | null;
};

type StoredMedicine = {
  ma_thuoc: string;
  ten_thuoc: string;
  hoat_chat: string | null;
  nhom_dieu_tri: MedicineGroup | null;
  thoi_diem_tao: string;
  thoi_diem_cap_nhat: string;
};

const knownRecords = new Map<string, {
  patientAccountId: string;
  patientPersonIds: readonly string[];
  assignedDoctorAccountId: string;
}>([
  ['61', { patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' }],
  ['62', { patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' }],
  ['63', { patientAccountId: '41', patientPersonIds: ['1041'], assignedDoctorAccountId: '42' }],
  ['70', { patientAccountId: '45', patientPersonIds: ['1045'], assignedDoctorAccountId: '42' }],
]);

const knownExams: readonly KnownExam[] = [
  { examId: '81', recordId: '61', patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' },
  { examId: '82', recordId: '61', patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' },
  // Matches F07 medical-records/mock.ts exam_id: 83 + F21 prescription notification reference_id: '83'
  { examId: '83', recordId: '61', patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' },
  { examId: '84', recordId: '70', patientAccountId: '45', patientPersonIds: ['1045'], assignedDoctorAccountId: '42' },
  { examId: '901', recordId: '63', patientAccountId: '41', patientPersonIds: ['1041'], assignedDoctorAccountId: '42' },
  { examId: '902', recordId: '63', patientAccountId: '41', patientPersonIds: ['1041'], assignedDoctorAccountId: '42' },
];

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', validationErrorMessage],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'items-empty': [400, '8001', 'Đơn thuốc phải có ít nhất một thuốc'],
  'item-conflict': [400, '8004', 'Mỗi thuốc trong đơn phải có đúng một trong hai trường ma_thuoc hoặc ten_thuoc_bo_sung'],
  'med-not-found': [404, '8005', 'Mã thuốc không tồn tại trong danh mục thuốc'],
  'stop-other-required': [400, '8201', 'Mục đích ngừng thuốc là Khac thì bắt buộc nhập muc_dich_khac_ghi_ro'],
  'stop-purpose-invalid': [400, '8202', 'Mục đích ngừng thuốc không hợp lệ'],
  'med-conflict': [409, '2005', 'Mã thuốc đã tồn tại hoặc đang được tham chiếu'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};

const ok = (data: unknown): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
const created = (data: unknown): Reply => ({ status: 201, body: { code: '1000', message: 'Tạo thành công', data } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });

function stripNulls<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== null) out[key] = value;
  }
  return out;
}

function prescriptionToWire(row: StoredPrescription): Record<string, unknown> {
  return {
    ...stripNulls(row),
    items: row.items.map((item) => stripNulls(item)),
  };
}

function initialMedicines(): Map<string, StoredMedicine> {
  const createdAt = '2026-11-25T02:00:00Z';
  const rows: StoredMedicine[] = [
    {
      ma_thuoc: '001',
      ten_thuoc: 'Bilastine 20mg',
      hoat_chat: 'Bilastine',
      nhom_dieu_tri: 'Khang histamine H1 TH2',
      thoi_diem_tao: createdAt,
      thoi_diem_cap_nhat: createdAt,
    },
    {
      ma_thuoc: 'QA01',
      ten_thuoc: 'Cetirizine 10mg (QA)',
      hoat_chat: 'Cetirizine',
      nhom_dieu_tri: 'Khang histamine H1 TH2',
      thoi_diem_tao: createdAt,
      thoi_diem_cap_nhat: createdAt,
    },
    {
      ma_thuoc: 'OMZ01',
      ten_thuoc: 'Omalizumab 150mg',
      hoat_chat: 'Omalizumab',
      nhom_dieu_tri: 'Sinh hoc/dich',
      thoi_diem_tao: createdAt,
      thoi_diem_cap_nhat: createdAt,
    },
    {
      ma_thuoc: 'CYC01',
      ten_thuoc: 'Cyclosporin A 100mg',
      hoat_chat: 'Cyclosporin A',
      nhom_dieu_tri: 'Uc che mien dich',
      thoi_diem_tao: createdAt,
      thoi_diem_cap_nhat: createdAt,
    },
    {
      ma_thuoc: 'PRD01',
      ten_thuoc: 'Prednisolone 5mg',
      hoat_chat: 'Prednisolone',
      nhom_dieu_tri: 'Corticosteroid toan than',
      thoi_diem_tao: createdAt,
      thoi_diem_cap_nhat: createdAt,
    },
    {
      ma_thuoc: 'QA99',
      ten_thuoc: 'Thuốc dự phòng chưa tham chiếu (QA)',
      hoat_chat: null,
      nhom_dieu_tri: 'Khac',
      thoi_diem_tao: createdAt,
      thoi_diem_cap_nhat: createdAt,
    },
  ];
  return new Map(rows.map((row) => [row.ma_thuoc, row]));
}

function initialPrescriptions(): Map<string, StoredPrescription> {
  const map = new Map<string, StoredPrescription>();
  // Exam 82 (record 61, patient 41/541): populated with QA01 (referenced) + stop instruction
  map.set('1', {
    prescription_id: '1',
    record_id: '61',
    phien_kham_id: '82',
    ngay_ke_don: '2026-11-25',
    trang_thai_don: 'DANG_DIEU_TRI',
    ghi_chu_dieu_tri: 'Duy trì kháng histamine H1 thế hệ 2, theo dõi đáp ứng sau 2 tuần.',
    ngung_thuoc_lan_sau: true,
    items: [
      {
        chi_tiet_id: '1',
        ma_thuoc: 'QA01',
        ten_thuoc_bo_sung: null,
        lieu_dung: '1 viên x 2 lần/ngày',
        thoi_gian_dung: '14 ngày',
        ma_ke_hoach_dieu_tri: 'NHOM_H1',
      },
    ],
  });
  // Exam 83 (record 61, patient 41/541, doctor 42): matches F21 notification reference_id: '83', uses leading-zero code "001"
  map.set('2', {
    prescription_id: '2',
    record_id: '61',
    phien_kham_id: '83',
    ngay_ke_don: '2026-11-25',
    trang_thai_don: 'DANG_DIEU_TRI',
    ghi_chu_dieu_tri: 'Đơn tái khám phiên 83 (thông báo F21).',
    ngung_thuoc_lan_sau: false,
    items: [
      {
        chi_tiet_id: '2',
        ma_thuoc: '001',
        ten_thuoc_bo_sung: null,
        lieu_dung: '20mg uống sáng trước ăn',
        thoi_gian_dung: '30 ngày',
        ma_ke_hoach_dieu_tri: 'NHOM_H1',
      },
    ],
  });
  // Exam 84 (record 70, other patient 45): tests cross-patient 403/3106 isolation
  map.set('3', {
    prescription_id: '3',
    record_id: '70',
    phien_kham_id: '84',
    ngay_ke_don: '2026-11-22',
    trang_thai_don: 'DANG_DIEU_TRI',
    ghi_chu_dieu_tri: 'Đơn thuốc của bệnh nhân 45.',
    ngung_thuoc_lan_sau: false,
    items: [
      {
        chi_tiet_id: '3',
        ma_thuoc: null,
        ten_thuoc_bo_sung: 'Desloratadine 5mg',
        lieu_dung: '1 viên/ngày',
        thoi_gian_dung: '7 ngày',
        ma_ke_hoach_dieu_tri: 'NHOM_H1',
      },
    ],
  });
  return map;
}

function initialStops(): Map<string, StoredStopInstruction[]> {
  const map = new Map<string, StoredStopInstruction[]>();
  map.set('1', [
    {
      chi_dan_id: '1',
      thuoc_can_ngung: 'Cetirizine 10mg',
      ngung_tu_ngay: '2026-12-01',
      thoi_gian_ngung_ngay: 5,
      muc_dich: 'Test huyet thanh tu than',
      muc_dich_khac_ghi_ro: null,
    },
  ]);
  return map;
}

export class MockPrescriptionsSource implements PrescriptionsSource {
  private readonly prescriptions = initialPrescriptions();
  private readonly stops = initialStops();
  private readonly medicines = initialMedicines();
  private nextPrescriptionId = 10;
  private nextItemId = 20;
  private nextStopId = 10;
  private scenario: string;
  private delayMs: number;

  constructor(scenario = 'happy', delayMs?: number) {
    this.scenario = scenario.trim().toLowerCase() || 'happy';
    this.delayMs = delayMs ?? (this.scenario === 'slow' ? 2_000 : 250);
  }

  setScenario(scenario: string, delayMs?: number) {
    this.scenario = scenario.trim().toLowerCase() || 'happy';
    if (delayMs !== undefined) this.delayMs = delayMs;
  }

  private wait(signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.reject(new PrescriptionsError('offline'));
    if (this.delayMs <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new PrescriptionsError('offline'));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, this.delayMs);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  private checkScenario(writing: boolean): Reply | undefined {
    if (this.scenario === 'offline-before' && writing) throw new PrescriptionsError('unsent');
    if (this.scenario === 'timeout') throw new PrescriptionsError('timeout');
    if (this.scenario === 'malformed') return { status: 200, body: { code: '1000', message: 'OK', data: 'bad' } };
    const fault = faults[this.scenario];
    if (fault) return fail(fault[0], fault[1], fault[2]);
    return undefined;
  }

  private checkRecordAccess(scope: PrescriptionsScope, recordId: string): Reply | undefined {
    if (!canReadPrescriptions(scope.role)) return fail(403, '3106', 'Không có quyền');
    const record = knownRecords.get(recordId);
    if (!record) return undefined;
    if (scope.role === 'benh_nhan') {
      const matchesAccount = record.patientAccountId === scope.accountId;
      const matchesPerson = scope.personId ? record.patientPersonIds.includes(scope.personId) : true;
      if (!matchesAccount || !matchesPerson) return fail(403, '3106', 'Không thể truy cập dữ liệu của người dùng khác');
    }
    if (scope.role === 'bac_si' && record.assignedDoctorAccountId !== scope.accountId) {
      return fail(403, '3106', 'Bác sĩ chưa được phân công vào hồ sơ');
    }
    return undefined;
  }

  private validateItems(items: PrescriptionItemWireBody[] | undefined): Reply | undefined {
    if (!items || items.length === 0) {
      return fail(400, '8001', 'Đơn thuốc phải có ít nhất một thuốc');
    }
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item) return fail(400, '2003', `Thuốc thứ ${i + 1}: không được để trống`);
      const hasCode = item.medicine_id !== undefined && item.medicine_id !== null;
      const hasName = item.custom_medicine_name !== undefined && item.custom_medicine_name !== null;
      if (hasCode === hasName) {
        return fail(400, '8004', `Thuốc thứ ${i + 1}: phải có đúng một trong medicine_id hoặc custom_medicine_name`);
      }
      if (hasCode) {
        if (item.medicine_id!.trim() === '' || item.medicine_id!.length > MEDICATION_ID_MAX) {
          return fail(400, '2003', `Thuốc thứ ${i + 1}: medicine_id không hợp lệ`);
        }
        if (!this.medicines.has(item.medicine_id!)) {
          return fail(404, '8005', `Mã thuốc ${item.medicine_id} không tồn tại trong danh mục thuốc`);
        }
      } else if (item.custom_medicine_name!.trim() === '' || item.custom_medicine_name!.length > ADDITIONAL_NAME_MAX) {
        return fail(400, '2003', `Thuốc thứ ${i + 1}: custom_medicine_name không hợp lệ`);
      }
      if (!item.dosage || item.dosage.trim() === '' || item.dosage.length > DOSAGE_MAX) {
        return fail(400, '2001', `Thuốc thứ ${i + 1}: dosage là bắt buộc`);
      }
      if (!item.duration || item.duration.trim() === '' || item.duration.length > DURATION_MAX) {
        return fail(400, '2001', `Thuốc thứ ${i + 1}: duration là bắt buộc`);
      }
      if (item.treatment_plan_id !== undefined &&
          (item.treatment_plan_id.trim() === '' || item.treatment_plan_id.length > TREATMENT_PLAN_ID_MAX)) {
        return fail(400, '2003', `Thuốc thứ ${i + 1}: treatment_plan_id không hợp lệ`);
      }
    }
    return undefined;
  }

  private validateStopRows(instructions: StopInstructionWireBody[]): Reply | undefined {
    for (let i = 0; i < instructions.length; i += 1) {
      const row = instructions[i];
      if (!row) return fail(400, '2003', `Chỉ dẫn thứ ${i + 1}: không được để trống`);
      if (!row.thuoc_can_ngung || row.thuoc_can_ngung.trim() === '' || row.thuoc_can_ngung.length > MEDICATION_TO_STOP_MAX) {
        return fail(400, '2001', `Chỉ dẫn thứ ${i + 1}: thuoc_can_ngung là bắt buộc`);
      }
      if (row.ngung_tu_ngay !== undefined && !isIsoDate(row.ngung_tu_ngay)) {
        return fail(400, '2003', `Chỉ dẫn thứ ${i + 1}: ngung_tu_ngay không hợp lệ`);
      }
      if (row.thoi_gian_ngung_ngay !== undefined &&
          (!Number.isSafeInteger(row.thoi_gian_ngung_ngay) || row.thoi_gian_ngung_ngay < 0)) {
        return fail(400, '2003', `Chỉ dẫn thứ ${i + 1}: thoi_gian_ngung_ngay phải >= 0`);
      }
      if (row.muc_dich !== undefined && !isStopPurpose(row.muc_dich)) {
        return fail(400, '8202', `Chỉ dẫn thứ ${i + 1}: muc_dich không hợp lệ`);
      }
      if (row.muc_dich === 'Khac') {
        if (!row.muc_dich_khac_ghi_ro || row.muc_dich_khac_ghi_ro.trim() === '') {
          return fail(400, '8201', `Chỉ dẫn thứ ${i + 1}: muc_dich = Khac bắt buộc muc_dich_khac_ghi_ro`);
        }
        if (row.muc_dich_khac_ghi_ro.length > OTHER_PURPOSE_MAX) {
          return fail(400, '2003', `Chỉ dẫn thứ ${i + 1}: muc_dich_khac_ghi_ro quá dài`);
        }
      } else if (row.muc_dich_khac_ghi_ro !== undefined) {
        return fail(400, '2003', `Chỉ dẫn thứ ${i + 1}: chỉ nhập muc_dich_khac_ghi_ro khi muc_dich = Khac`);
      }
    }
    return undefined;
  }

  private saveItems(items: PrescriptionItemWireBody[]): StoredItem[] {
    return items.map((item) => ({
      chi_tiet_id: String(++this.nextItemId),
      ma_thuoc: item.medicine_id ?? null,
      ten_thuoc_bo_sung: item.custom_medicine_name ?? null,
      lieu_dung: item.dosage,
      thoi_gian_dung: item.duration,
      ma_ke_hoach_dieu_tri: item.treatment_plan_id ?? null,
    }));
  }

  async createPrescription(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: CreatePrescriptionWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(true);
    if (scripted) return scripted;
    if (!canWritePrescriptions(scope.role)) return fail(403, '3102', 'Không có quyền kê đơn');
    const recordId = String(body.record_id);
    const examId = String(body.phien_kham_id);
    if (!knownRecords.has(recordId)) return fail(404, '4001', `Không tìm thấy hồ sơ ${recordId}`);
    const exam = knownExams.find((item) => item.examId === examId && item.recordId === recordId);
    if (!exam) return fail(404, '5008', `Không tìm thấy phiên khám ${examId} thuộc hồ sơ ${recordId}`);
    const accessErr = this.checkRecordAccess(scope, recordId);
    if (accessErr) return accessErr;

    const status = body.prescription_status ?? 'DANG_DIEU_TRI';
    if (!isPrescriptionStatus(status)) return fail(400, '2003', 'prescription_status không hợp lệ');
    const itemsErr = this.validateItems(body.items);
    if (itemsErr) return itemsErr;

    const id = String(++this.nextPrescriptionId);
    const stored: StoredPrescription = {
      prescription_id: id,
      record_id: recordId,
      phien_kham_id: examId,
      ngay_ke_don: body.prescribed_date ?? '2026-11-27',
      trang_thai_don: status,
      ghi_chu_dieu_tri: body.treatment_notes ?? null,
      ngung_thuoc_lan_sau: false,
      items: this.saveItems(body.items),
    };
    this.prescriptions.set(id, stored);
    if (this.scenario === 'offline-after') throw new PrescriptionsError('offline-after');
    return created(prescriptionToWire(stored));
  }

  async listPrescriptions(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    query: { examId?: string; recordId?: string },
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(false);
    if (scripted) return scripted;
    if (!canReadPrescriptions(scope.role)) return fail(403, '3106', 'Không có quyền');
    if (!query.examId && !query.recordId) {
      return fail(400, '2001', 'Cần truyền ít nhất một trong hai tham số phien_kham_id hoặc record_id');
    }
    if (query.recordId) {
      const accessErr = this.checkRecordAccess(scope, query.recordId);
      if (accessErr) return accessErr;
    } else if (query.examId) {
      const exam = knownExams.find((item) => item.examId === query.examId);
      if (exam) {
        const accessErr = this.checkRecordAccess(scope, exam.recordId);
        if (accessErr) return accessErr;
      }
    }
    if (this.scenario === 'empty') return ok([]);
    const list = [...this.prescriptions.values()].filter((row) =>
      (!query.examId || row.phien_kham_id === query.examId) &&
      (!query.recordId || row.record_id === query.recordId));
    return ok(list.map(prescriptionToWire));
  }

  async updatePrescription(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    id: string,
    body: UpdatePrescriptionWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(true);
    if (scripted) return scripted;
    if (!canWritePrescriptions(scope.role)) return fail(403, '3102', 'Không có quyền sửa đơn');
    const existing = this.prescriptions.get(id);
    if (!existing) return fail(404, '8003', `Không tìm thấy đơn thuốc ${id}`);
    const accessErr = this.checkRecordAccess(scope, existing.record_id);
    if (accessErr) return accessErr;

    if (body.prescription_status !== undefined) {
      if (!isPrescriptionStatus(body.prescription_status)) return fail(400, '2003', 'prescription_status không hợp lệ');
      existing.trang_thai_don = body.prescription_status;
    }
    if (body.treatment_notes !== undefined) {
      existing.ghi_chu_dieu_tri = body.treatment_notes;
    }
    if (body.items !== undefined) {
      const itemsErr = this.validateItems(body.items);
      if (itemsErr) return itemsErr;
      existing.items = this.saveItems(body.items);
    }
    if (this.scenario === 'offline-after') throw new PrescriptionsError('offline-after');
    return ok(prescriptionToWire(existing));
  }

  async upsertStopMedication(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: UpsertStopMedicationWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(true);
    if (scripted) return scripted;
    if (!canWritePrescriptions(scope.role)) return fail(403, '3102', 'Không có quyền cập nhật chỉ dẫn ngừng thuốc');
    if (body.don_thuoc_id === undefined || body.don_thuoc_id === null) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc: don_thuoc_id');
    }
    if (!Array.isArray(body.instructions)) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc: instructions');
    }
    const id = String(body.don_thuoc_id);
    const existing = this.prescriptions.get(id);
    if (!existing) return fail(404, '8003', `Không tìm thấy đơn thuốc ${id}`);
    const accessErr = this.checkRecordAccess(scope, existing.record_id);
    if (accessErr) return accessErr;

    const rowsErr = this.validateStopRows(body.instructions);
    if (rowsErr) return rowsErr;

    const saved: StoredStopInstruction[] = body.instructions.map((row) => ({
      chi_dan_id: String(++this.nextStopId),
      thuoc_can_ngung: row.thuoc_can_ngung,
      ngung_tu_ngay: row.ngung_tu_ngay ?? null,
      thoi_gian_ngung_ngay: row.thoi_gian_ngung_ngay ?? null,
      muc_dich: row.muc_dich ?? null,
      muc_dich_khac_ghi_ro: row.muc_dich_khac_ghi_ro ?? null,
    }));
    this.stops.set(id, saved);
    // Does not modify existing.items!
    existing.ngung_thuoc_lan_sau = saved.length > 0;
    if (this.scenario === 'offline-after') throw new PrescriptionsError('offline-after');
    return ok({
      don_thuoc_id: id,
      ngung_thuoc_lan_sau: existing.ngung_thuoc_lan_sau,
      instructions: saved.map((row) => stripNulls(row)),
    });
  }

  async getStopMedication(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    prescriptionId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(false);
    if (scripted) return scripted;
    if (!canReadPrescriptions(scope.role)) return fail(403, '3106', 'Không có quyền');
    if (!prescriptionId) return fail(400, '2001', 'Thiếu tham số bắt buộc: don_thuoc_id');
    const existing = this.prescriptions.get(prescriptionId);
    if (!existing) return fail(404, '8003', `Không tìm thấy đơn thuốc ${prescriptionId}`);
    const accessErr = this.checkRecordAccess(scope, existing.record_id);
    if (accessErr) return accessErr;

    const rows = this.stops.get(prescriptionId) ?? [];
    return ok({
      don_thuoc_id: prescriptionId,
      ngung_thuoc_lan_sau: existing.ngung_thuoc_lan_sau,
      instructions: rows.map((row) => stripNulls(row)),
    });
  }

  async createMedicine(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: CreateMedicineWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(true);
    if (scripted) return scripted;
    if (scope.role !== 'admin') return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    const code = body.ma_thuoc?.trim() ?? '';
    const name = body.ten_thuoc?.trim() ?? '';
    if (!code || !name) return fail(400, '2001', 'Thiếu ma_thuoc hoặc ten_thuoc');
    if (code.length > MEDICATION_ID_MAX || name.length > MEDICINE_NAME_MAX) {
      return fail(400, '2003', 'Độ dài vượt quá giới hạn');
    }
    if (body.hoat_chat && body.hoat_chat.length > ACTIVE_INGREDIENT_MAX) {
      return fail(400, '2003', 'hoat_chat quá dài');
    }
    if (body.nhom_dieu_tri !== undefined && !isMedicineGroup(body.nhom_dieu_tri)) {
      return fail(400, '2003', 'nhom_dieu_tri không hợp lệ');
    }
    if (this.medicines.has(code)) {
      return fail(409, '2005', `Mã thuốc ${code} đã tồn tại`);
    }
    const now = '2026-11-27T02:00:00Z';
    const row: StoredMedicine = {
      ma_thuoc: code,
      ten_thuoc: name,
      hoat_chat: body.hoat_chat?.trim() || null,
      nhom_dieu_tri: body.nhom_dieu_tri ?? null,
      thoi_diem_tao: now,
      thoi_diem_cap_nhat: now,
    };
    this.medicines.set(code, row);
    if (this.scenario === 'offline-after') throw new PrescriptionsError('offline-after');
    return created({ ...row });
  }

  async listMedicines(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    group: MedicineGroup | undefined,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(false);
    if (scripted) return scripted;
    if (!canReadPrescriptions(scope.role)) return fail(403, '3106', 'Không có quyền');
    if (group !== undefined && !isMedicineGroup(group)) return fail(400, '2003', 'nhom_dieu_tri không hợp lệ');
    if (this.scenario === 'empty') return ok([]);
    const list = [...this.medicines.values()].filter((row) => !group || row.nhom_dieu_tri === group);
    return ok(list.map((row) => ({ ...row })));
  }

  async getMedicine(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(false);
    if (scripted) return scripted;
    if (!canReadPrescriptions(scope.role)) return fail(403, '3106', 'Không có quyền');
    const row = this.medicines.get(maThuoc);
    if (!row) return fail(404, '2006', `Không tìm thấy thuốc ${maThuoc}`);
    return ok({ ...row });
  }

  async updateMedicine(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    body: UpdateMedicineWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(true);
    if (scripted) return scripted;
    if (scope.role !== 'admin') return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    const existing = this.medicines.get(maThuoc);
    if (!existing) return fail(404, '2006', `Không tìm thấy thuốc ${maThuoc}`);
    const name = body.ten_thuoc?.trim() ?? '';
    if (!name) return fail(400, '2001', 'Thiếu ten_thuoc');
    if (name.length > MEDICINE_NAME_MAX) return fail(400, '2003', 'ten_thuoc quá dài');
    if (body.hoat_chat !== undefined && body.hoat_chat.length > ACTIVE_INGREDIENT_MAX) {
      return fail(400, '2003', 'hoat_chat quá dài');
    }
    if (body.nhom_dieu_tri !== undefined && !isMedicineGroup(body.nhom_dieu_tri)) {
      return fail(400, '2003', 'nhom_dieu_tri không hợp lệ');
    }
    existing.ten_thuoc = name;
    if (body.hoat_chat !== undefined) existing.hoat_chat = body.hoat_chat.trim() || null;
    if (body.nhom_dieu_tri !== undefined) existing.nhom_dieu_tri = body.nhom_dieu_tri;
    existing.thoi_diem_cap_nhat = '2026-11-27T02:05:00Z';
    if (this.scenario === 'offline-after') throw new PrescriptionsError('offline-after');
    return ok({ ...existing });
  }

  async deleteMedicine(
    _access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    await this.wait(signal);
    const scripted = this.checkScenario(true);
    if (scripted) return scripted;
    if (scope.role !== 'admin') return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    if (!this.medicines.has(maThuoc)) return fail(404, '2006', `Không tìm thấy thuốc ${maThuoc}`);
    const referenced = [...this.prescriptions.values()].some((p) =>
      p.items.some((item) => item.ma_thuoc === maThuoc));
    if (referenced) {
      return fail(409, '2005', `Thuốc ${maThuoc} đang được tham chiếu trong đơn thuốc`);
    }
    this.medicines.delete(maThuoc);
    if (this.scenario === 'offline-after') throw new PrescriptionsError('offline-after');
    return ok(null);
  }
}
