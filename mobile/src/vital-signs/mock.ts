import type { Reply } from '../auth/contracts.ts';
import {
  canAddVitalSigns, canViewVitalSigns, isValidIsoOffsetDateTime, validationMessage, VitalSignsError,
} from './contracts.ts';
import type {
  AddVitalSignsWireBody, VitalSignsAccess, VitalSignsScope, VitalSignsSource,
} from './contracts.ts';

type ExamOwner = {
  examId: string;
  recordId: string;
  patientAccountId: string;
  patientPersonId: string;
};

type StoredVitalSign = {
  vital_sign_id: string;
  exam_id: string;
  measured_at: string;
  heart_rate?: number;
  systolic_blood_pressure?: number;
  diastolic_blood_pressure?: number;
  respiratory_rate?: number;
  oxygen_saturation?: number;
  co_bat_thuong_co_quan?: boolean;
  bat_thuong_co_quan_ghi_ro?: string;
};

const knownExams: readonly ExamOwner[] = [
  { examId: '81', recordId: '61', patientAccountId: '41', patientPersonId: '41' },
  { examId: '82', recordId: '61', patientAccountId: '41', patientPersonId: '41' },
  { examId: '83', recordId: '61', patientAccountId: '41', patientPersonId: '41' },
  { examId: '84', recordId: '70', patientAccountId: '45', patientPersonId: '45' },
];

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '1001', validationMessage],
  unauthorized: [401, '1002', 'Phiên hết hạn'],
  forbidden: [403, '1003', 'Không có quyền'],
  'not-found': [404, '1004', 'Không tìm thấy tài nguyên'],
  'server-error': [500, '1012', 'Lỗi hệ thống nội bộ'],
};

const ok = (data: unknown): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', data },
});

const created = (data: unknown): Reply => ({
  status: 201,
  body: { code: '1000', message: 'Tạo thành công', data },
});

const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

function pause(ms: number, signal: AbortSignal) {
  if (ms <= 0) {
    return signal.aborted ? Promise.reject(new VitalSignsError('offline')) : Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new VitalSignsError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new VitalSignsError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function initialEntries(): StoredVitalSign[] {
  return [
    {
      vital_sign_id: '1',
      exam_id: '83',
      heart_rate: 76,
      measured_at: '2026-11-25T02:00:00Z',
    },
    {
      vital_sign_id: '2',
      exam_id: '81',
      heart_rate: 80,
      systolic_blood_pressure: 120,
      diastolic_blood_pressure: 78,
      respiratory_rate: 18,
      oxygen_saturation: 98.5,
      co_bat_thuong_co_quan: false,
      measured_at: '2026-11-18T08:15:00Z',
    },
    {
      vital_sign_id: '3',
      exam_id: '84',
      heart_rate: 92,
      systolic_blood_pressure: 118,
      diastolic_blood_pressure: 75,
      oxygen_saturation: 97,
      co_bat_thuong_co_quan: true,
      bat_thuong_co_quan_ghi_ro: 'Khó thở nhẹ khi gắng sức',
      measured_at: '2026-11-22T09:00:00Z',
    },
  ];
}

export class MockVitalSignsSource implements VitalSignsSource {
  private readonly scenario: string;
  private readonly delay: number;
  private readonly entries: StoredVitalSign[] = initialEntries();
  private nextId = 10;
  private calls = { get: 0, add: 0 };

  constructor(scenario = 'happy', delay?: number) {
    this.scenario = scenario;
    this.delay = delay ?? (scenario === 'slow' ? 2000 : 250);
  }

  getCallCounts() {
    return { ...this.calls };
  }

  async getListVitalSigns(
    _access: VitalSignsAccess,
    scope: VitalSignsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls.get += 1;
    await pause(this.delay, signal);
    const fault = this.checkFault('read');
    if (fault) return fault;
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'invalid-payload' } };
    }
    if (!canViewVitalSigns(scope.role)) {
      return fail(403, '1003', 'Không có quyền');
    }
    const trimmed = examId.trim();
    if (!trimmed) {
      return fail(400, '1001', 'Thiếu tham số bắt buộc: exam_id');
    }
    if (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0) {
      return fail(400, '1001', 'exam_id phải là một giá trị số');
    }
    const exam = knownExams.find((item) => item.examId === trimmed);
    if (!exam) {
      return fail(404, '1004', `Phiên khám không tìm thấy: ${trimmed}`);
    }
    if (scope.role === 'benh_nhan' &&
        scope.accountId !== exam.patientAccountId &&
        (!scope.personId || scope.personId !== exam.patientPersonId)) {
      return fail(403, '1003', 'Không thể truy cập dữ liệu của người dùng khác');
    }
    if (this.scenario === 'empty') {
      return ok([]);
    }
    const rows = this.entries
      .filter((entry) => entry.exam_id === trimmed)
      .sort((a, b) => Date.parse(a.measured_at) - Date.parse(b.measured_at))
      .map((entry) => ({ ...entry }));
    return ok(rows);
  }

  async addVitalSigns(
    _access: VitalSignsAccess,
    scope: VitalSignsScope,
    body: AddVitalSignsWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls.add += 1;
    if (this.scenario === 'offline-before') {
      throw new VitalSignsError('unsent');
    }
    await pause(this.delay, signal);
    const fault = this.checkFault('write');
    if (fault) return fault;
    if (this.scenario === 'malformed') {
      return { status: 201, body: { code: '1000', message: 'Tạo thành công', data: { vital_sign_id: '' } } };
    }
    if (!canAddVitalSigns(scope.role)) {
      return fail(403, '1003', 'Không có quyền');
    }
    const examId = typeof body.exam_id === 'string' ? body.exam_id.trim() : '';
    if (!examId) {
      return fail(400, '1001', 'Thiếu tham số bắt buộc: exam_id');
    }
    if (!/^\d+$/.test(examId) || Number(examId) <= 0) {
      return fail(400, '1001', 'exam_id phải là giá trị số');
    }
    const exam = knownExams.find((item) => item.examId === examId);
    if (!exam) {
      return fail(404, '1004', `Phiên khám không tìm thấy: ${examId}`);
    }
    if (body.mach_lan_phut !== undefined && (!Number.isSafeInteger(body.mach_lan_phut) || body.mach_lan_phut <= 0)) {
      return fail(400, '1001', validationMessage);
    }
    if (body.huyet_ap_tam_thu !== undefined && (!Number.isSafeInteger(body.huyet_ap_tam_thu) || body.huyet_ap_tam_thu <= 0)) {
      return fail(400, '1001', validationMessage);
    }
    if (body.huyet_ap_tam_truong !== undefined && (!Number.isSafeInteger(body.huyet_ap_tam_truong) || body.huyet_ap_tam_truong <= 0)) {
      return fail(400, '1001', validationMessage);
    }
    if (body.huyet_ap_tam_thu !== undefined && body.huyet_ap_tam_truong !== undefined &&
        body.huyet_ap_tam_truong >= body.huyet_ap_tam_thu) {
      return fail(400, '1001', validationMessage);
    }
    if (body.nhip_tho_lan_phut !== undefined && (!Number.isSafeInteger(body.nhip_tho_lan_phut) || body.nhip_tho_lan_phut <= 0)) {
      return fail(400, '1001', validationMessage);
    }
    if (body.spo2_phan_tram !== undefined && (!Number.isFinite(body.spo2_phan_tram) || body.spo2_phan_tram < 0 || body.spo2_phan_tram > 100)) {
      return fail(400, '1001', validationMessage);
    }
    if (body.co_bat_thuong_co_quan === true && (!body.bat_thuong_co_quan_ghi_ro || !body.bat_thuong_co_quan_ghi_ro.trim())) {
      return fail(400, '1001', validationMessage);
    }
    if (body.thoi_diem_do !== undefined && !isValidIsoOffsetDateTime(body.thoi_diem_do)) {
      return fail(400, '1001', validationMessage);
    }

    const saved: StoredVitalSign = {
      vital_sign_id: String(this.nextId++),
      exam_id: examId,
      measured_at: body.thoi_diem_do ?? new Date().toISOString(),
      ...(body.mach_lan_phut !== undefined ? { heart_rate: body.mach_lan_phut } : {}),
      ...(body.huyet_ap_tam_thu !== undefined ? { systolic_blood_pressure: body.huyet_ap_tam_thu } : {}),
      ...(body.huyet_ap_tam_truong !== undefined ? { diastolic_blood_pressure: body.huyet_ap_tam_truong } : {}),
      ...(body.nhip_tho_lan_phut !== undefined ? { respiratory_rate: body.nhip_tho_lan_phut } : {}),
      ...(body.spo2_phan_tram !== undefined ? { oxygen_saturation: body.spo2_phan_tram } : {}),
      ...(body.co_bat_thuong_co_quan !== undefined ? { co_bat_thuong_co_quan: body.co_bat_thuong_co_quan } : {}),
      ...(body.co_bat_thuong_co_quan === true && body.bat_thuong_co_quan_ghi_ro
        ? { bat_thuong_co_quan_ghi_ro: body.bat_thuong_co_quan_ghi_ro.trim() }
        : {}),
    };
    this.entries.push(saved);

    if (this.scenario === 'offline-after') {
      throw new VitalSignsError('offline-after');
    }
    return created({ ...saved });
  }

  private checkFault(op: 'read' | 'write'): Reply | undefined {
    const entry = faults[this.scenario];
    if (!entry) return undefined;
    if (this.scenario === 'bad-request' && op === 'read') return undefined;
    return fail(entry[0], entry[1], entry[2]);
  }
}
