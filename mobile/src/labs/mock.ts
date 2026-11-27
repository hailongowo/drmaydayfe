import type { Reply } from '../auth/contracts.ts';
import {
  canReadLabs, canWriteLabResults, isBinaryLabValue, isTriStateLabValue, LabsError,
  validationErrorMessage,
} from './contracts.ts';
import type {
  BinaryLabValue, CreateLabRequestWireBody, LabsAccess, LabsScope, LabsSource, LabSubtype,
  TriStateLabValue, UpsertLabWireBody,
} from './contracts.ts';

type KnownExam = {
  examId: string;
  recordId: string;
  subtype: LabSubtype;
  patientAccountId: string;
  patientPersonIds: readonly string[];
  assignedDoctorAccountId: string;
};

type StoredLabResult = {
  lab_result_id: string;
  record_id: string;
  phien_kham_id: string;
  loai: LabSubtype;
  wbc: number | null;
  crp: number | null;
  ige_toan_phan: number | null;
  xet_nghiem_khac: string | null;
  can_lam_sang_khac_ghi_chu: string | null;
  thoi_diem_thuc_hien: string | null;
  // CAP
  lym: number | null;
  neu: number | null;
  plt: number | null;
  tryptase_cap: number | null;
  tryptase_nen: number | null;
  nlr: number | null;
  plr: number | null;
  // MAN
  test_huyet_thanh_tu_than: TriStateLabValue | null;
  ige_khang_tpo_ket_qua: TriStateLabValue | null;
  bat_ket_qua: TriStateLabValue | null;
  ige_khang_il24_ket_qua: TriStateLabValue | null;
  ana_hep2: BinaryLabValue | null;
  asst_duong_kinh_mm: number | null;
  eo: number | null;
  ba_bach_cau: number | null;
  anti_tpo: number | null;
  tsh: number | null;
  ft4: number | null;
  ft3: number | null;
  mau_lang_2h: number | null;
  mau_lang_1h: number | null;
  sieu_am_tuyen_giap: string | null;
};

type StoredLabRequest = {
  id: string;
  medical_record_id: string;
  requested_by: string;
  status: string;
  note: string;
  items: { id: string; test_name: string; description: string }[];
  created_at: string;
};

const knownRecords = new Map<string, { patientAccountId: string; patientPersonIds: readonly string[]; assignedDoctorAccountId: string }>([
  ['61', { patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' }],
  ['62', { patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' }],
  ['63', { patientAccountId: '41', patientPersonIds: ['1041'], assignedDoctorAccountId: '42' }],
  ['70', { patientAccountId: '45', patientPersonIds: ['1045'], assignedDoctorAccountId: '42' }],
]);

const knownExams: readonly KnownExam[] = [
  { examId: '81', recordId: '61', subtype: 'MAN', patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' },
  { examId: '82', recordId: '61', subtype: 'MAN', patientAccountId: '41', patientPersonIds: ['541', '1041'], assignedDoctorAccountId: '42' },
  { examId: '84', recordId: '70', subtype: 'CAP', patientAccountId: '45', patientPersonIds: ['1045'], assignedDoctorAccountId: '42' },
  { examId: '901', recordId: '63', subtype: 'MAN', patientAccountId: '41', patientPersonIds: ['1041'], assignedDoctorAccountId: '42' },
  { examId: '902', recordId: '63', subtype: 'MAN', patientAccountId: '41', patientPersonIds: ['1041'], assignedDoctorAccountId: '42' },
];

const capOnlyKeys: readonly (keyof UpsertLabWireBody)[] = ['lym', 'neu', 'plt', 'tryptase_cap', 'tryptase_nen'];
const manOnlyKeys: readonly (keyof UpsertLabWireBody)[] = [
  'test_huyet_thanh_tu_than', 'ige_khang_tpo_ket_qua', 'bat_ket_qua', 'ige_khang_il24_ket_qua',
  'ana_hep2', 'asst_duong_kinh_mm', 'eo', 'ba_bach_cau', 'anti_tpo', 'tsh', 'ft4', 'ft3',
  'mau_lang_2h', 'mau_lang_1h', 'sieu_am_tuyen_giap',
];

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', validationErrorMessage],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
  'subtype-mismatch': [400, '8103', 'Trường kết quả cận lâm sàng không khớp loại phiên khám'],
  'asst-invalid': [400, '8105', 'Chỉ được nhập asst_duong_kinh_mm khi test_huyet_thanh_tu_than = Duong tinh'],
};

const ok = (data: unknown): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
const created = (data: unknown): Reply => ({ status: 201, body: { code: '1001', message: 'Thành công', data } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });

function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function computeRatios(lym: number | null, neu: number | null, plt: number | null) {
  if (lym === null || lym === 0) return { nlr: null, plr: null };
  return {
    nlr: neu === null ? null : round6(neu / lym),
    plr: plt === null ? null : round6(plt / lym),
  };
}

function toWire(row: StoredLabResult): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (value !== null) out[key] = value;
  }
  return out;
}

function initialResults(): Map<string, StoredLabResult> {
  const map = new Map<string, StoredLabResult>();
  // Exam 82 (MAN, record 61, patient 41): populated with HIS + doctor fields
  map.set('82', {
    lab_result_id: '1',
    record_id: '61',
    phien_kham_id: '82',
    loai: 'MAN',
    wbc: 6.1,
    crp: 3.4,
    ige_toan_phan: 185,
    xet_nghiem_khac: 'Chưa ghi nhận bất thường',
    can_lam_sang_khac_ghi_chu: 'Theo dõi CSU mạn tính',
    thoi_diem_thuc_hien: '2026-11-25T02:00:00Z',
    lym: null, neu: null, plt: null, tryptase_cap: null, tryptase_nen: null, nlr: null, plr: null,
    test_huyet_thanh_tu_than: 'Duong tinh',
    ige_khang_tpo_ket_qua: 'Chua lam',
    bat_ket_qua: 'Am tinh',
    ige_khang_il24_ket_qua: 'Chua lam',
    ana_hep2: 'Am tinh',
    asst_duong_kinh_mm: 5.5,
    eo: 0.2,
    ba_bach_cau: 0.05,
    anti_tpo: 22,
    tsh: 1.8,
    ft4: 15.2,
    ft3: 4.6,
    mau_lang_2h: 24,
    mau_lang_1h: 12,
    sieu_am_tuyen_giap: 'Tuyến giáp kích thước bình thường',
  });
  // Exam 84 (CAP, record 70, patient 45): wbc=0 (distinct from null) + computed nlr/plr
  map.set('84', {
    lab_result_id: '2',
    record_id: '70',
    phien_kham_id: '84',
    loai: 'CAP',
    wbc: 0,
    crp: 4.2,
    ige_toan_phan: 110,
    xet_nghiem_khac: null,
    can_lam_sang_khac_ghi_chu: 'Đánh giá mày đay cấp',
    thoi_diem_thuc_hien: '2026-11-22T03:00:00Z',
    lym: 2.0,
    neu: 5.0,
    plt: 250,
    tryptase_cap: 14.5,
    tryptase_nen: 5.2,
    nlr: 2.5,
    plr: 125,
    test_huyet_thanh_tu_than: null, ige_khang_tpo_ket_qua: null, bat_ket_qua: null,
    ige_khang_il24_ket_qua: null, ana_hep2: null, asst_duong_kinh_mm: null, eo: null,
    ba_bach_cau: null, anti_tpo: null, tsh: null, ft4: null, ft3: null,
    mau_lang_2h: null, mau_lang_1h: null, sieu_am_tuyen_giap: null,
  });
  // Exam 81 (MAN, record 61, patient 41) intentionally has NO lab result → 404/8104 initially.
  return map;
}

function pause(ms: number, signal: AbortSignal) {
  if (ms <= 0) {
    return signal.aborted ? Promise.reject(new LabsError('offline')) : Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new LabsError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new LabsError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

export class MockLabsSource implements LabsSource {
  private readonly scenario: string;
  private readonly delayOverride?: number;
  private readonly results = initialResults();
  private readonly requests: StoredLabRequest[] = [];
  private nextResultId = 3;
  private nextRequestId = 9;
  private nextItemId = 10;

  constructor(scenario = 'happy', delayOverride?: number) {
    this.scenario = scenario || 'happy';
    this.delayOverride = delayOverride;
  }

  private async run(signal: AbortSignal, mutate: boolean, action: () => Reply): Promise<Reply> {
    if (mutate && this.scenario === 'offline-before') {
      throw new LabsError('unsent');
    }
    if (!mutate && this.scenario === 'offline-before') {
      throw new LabsError('offline');
    }
    const ms = this.delayOverride !== undefined
      ? this.delayOverride
      : (this.scenario === 'slow' ? 2_000 : 250);
    await pause(ms, signal);

    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'bad-shape' } };
    }
    const fault = faults[this.scenario];
    if (fault && (mutate || (this.scenario !== 'subtype-mismatch' && this.scenario !== 'asst-invalid'))) {
      return fail(fault[0], fault[1], fault[2]);
    }
    const reply = action();
    if (mutate && reply.status < 300 && this.scenario === 'offline-after') {
      throw new LabsError('offline-after');
    }
    return reply;
  }

  private ownsExam(scope: LabsScope, exam: KnownExam): boolean {
    if (scope.role === 'admin') return true;
    if (scope.role === 'bac_si') return exam.assignedDoctorAccountId === scope.accountId;
    if (scope.role === 'benh_nhan') {
      if (scope.personId) return exam.patientPersonIds.includes(scope.personId);
      return exam.patientAccountId === scope.accountId;
    }
    return false;
  }

  getLabResults(_access: LabsAccess, scope: LabsScope, examId: string, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, false, () => {
      if (!canReadLabs(scope.role)) return fail(403, '3106', 'Không có quyền');
      const trimmed = examId.trim();
      if (!trimmed) return fail(400, '2001', 'Thiếu tham số bắt buộc: phien_kham_id');
      if (!/^[1-9][0-9]*$/.test(trimmed)) return fail(400, '2002', 'Kiểu tham số không hợp lệ');
      const exam = knownExams.find((item) => item.examId === trimmed);
      if (!exam) return fail(404, '5008', 'Không tìm thấy phiên khám');
      if (!this.ownsExam(scope, exam)) return fail(403, '3106', 'Không thể truy cập dữ liệu của người dùng khác');
      if (this.scenario === 'empty') return fail(404, '8104', 'Không tìm thấy kết quả cận lâm sàng');
      const result = this.results.get(trimmed);
      if (!result) return fail(404, '8104', 'Không tìm thấy kết quả cận lâm sàng');
      return ok(toWire(result));
    });
  }

  upsertLabResults(_access: LabsAccess, scope: LabsScope, body: UpsertLabWireBody, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, true, () => {
      if (!canWriteLabResults(scope.role)) return fail(403, '3102', 'Không có quyền');
      if (typeof body.record_id !== 'number' || !Number.isSafeInteger(body.record_id) || body.record_id <= 0) {
        return fail(400, '2001', 'Thiếu tham số bắt buộc: record_id');
      }
      if (typeof body.phien_kham_id !== 'number' || !Number.isSafeInteger(body.phien_kham_id) || body.phien_kham_id <= 0) {
        return fail(400, '2001', 'Thiếu tham số bắt buộc: phien_kham_id');
      }
      const recordId = String(body.record_id);
      const examId = String(body.phien_kham_id);
      if (!knownRecords.has(recordId)) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
      const exam = knownExams.find((item) => item.examId === examId && item.recordId === recordId);
      if (!exam) return fail(404, '5008', 'Không tìm thấy phiên khám');
      if (!this.ownsExam(scope, exam)) return fail(403, '3106', 'Không có quyền');

      const foreignKeys = exam.subtype === 'CAP' ? manOnlyKeys : capOnlyKeys;
      if (foreignKeys.some((key) => body[key] !== undefined && body[key] !== null)) {
        return fail(400, '8103', 'Trường kết quả cận lâm sàng không khớp loại phiên khám');
      }

      const numericKeys: (keyof UpsertLabWireBody)[] = [
        'wbc', 'crp', 'ige_toan_phan', 'lym', 'neu', 'plt', 'tryptase_cap', 'tryptase_nen',
        'asst_duong_kinh_mm', 'eo', 'ba_bach_cau', 'anti_tpo', 'tsh', 'ft4', 'ft3', 'mau_lang_2h', 'mau_lang_1h',
      ];
      for (const key of numericKeys) {
        const value = body[key];
        if (value !== undefined && value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
          return fail(400, '2003', `${key} phải lớn hơn hoặc bằng 0`);
        }
      }

      if (exam.subtype === 'MAN') {
        const triFields = [
          body.test_huyet_thanh_tu_than, body.ige_khang_tpo_ket_qua,
          body.bat_ket_qua, body.ige_khang_il24_ket_qua,
        ];
        if (triFields.some((v) => v !== undefined && v !== null && !isTriStateLabValue(v))) {
          return fail(400, '2003', validationErrorMessage);
        }
        if (body.ana_hep2 !== undefined && body.ana_hep2 !== null && !isBinaryLabValue(body.ana_hep2)) {
          return fail(400, '2003', validationErrorMessage);
        }
        if (body.asst_duong_kinh_mm !== undefined && body.asst_duong_kinh_mm !== null &&
            body.test_huyet_thanh_tu_than !== 'Duong tinh') {
          return fail(400, '8105', 'Chỉ được nhập asst_duong_kinh_mm khi test_huyet_thanh_tu_than = Duong tinh');
        }
      }

      const existing = this.results.get(examId);
      const isCreated = !existing;
      const lym = exam.subtype === 'CAP' ? (body.lym ?? null) : null;
      const neu = exam.subtype === 'CAP' ? (body.neu ?? null) : null;
      const plt = exam.subtype === 'CAP' ? (body.plt ?? null) : null;
      const ratios = exam.subtype === 'CAP' ? computeRatios(lym, neu, plt) : { nlr: null, plr: null };

      // Full-replace PUT matching LabResultServiceImpl.upsertLabResults
      const next: StoredLabResult = {
        lab_result_id: existing ? existing.lab_result_id : String(this.nextResultId++),
        record_id: recordId,
        phien_kham_id: examId,
        loai: exam.subtype,
        wbc: body.wbc ?? null,
        crp: body.crp ?? null,
        ige_toan_phan: body.ige_toan_phan ?? null,
        xet_nghiem_khac: body.xet_nghiem_khac ?? null,
        can_lam_sang_khac_ghi_chu: body.can_lam_sang_khac_ghi_chu ?? null,
        thoi_diem_thuc_hien: body.thoi_diem_thuc_hien ?? '2026-11-25T02:00:00Z',
        lym,
        neu,
        plt,
        tryptase_cap: exam.subtype === 'CAP' ? (body.tryptase_cap ?? null) : null,
        tryptase_nen: exam.subtype === 'CAP' ? (body.tryptase_nen ?? null) : null,
        nlr: ratios.nlr,
        plr: ratios.plr,
        test_huyet_thanh_tu_than: exam.subtype === 'MAN' ? (body.test_huyet_thanh_tu_than ?? null) : null,
        ige_khang_tpo_ket_qua: exam.subtype === 'MAN' ? (body.ige_khang_tpo_ket_qua ?? null) : null,
        bat_ket_qua: exam.subtype === 'MAN' ? (body.bat_ket_qua ?? null) : null,
        ige_khang_il24_ket_qua: exam.subtype === 'MAN' ? (body.ige_khang_il24_ket_qua ?? null) : null,
        ana_hep2: exam.subtype === 'MAN' ? (body.ana_hep2 ?? null) : null,
        asst_duong_kinh_mm: exam.subtype === 'MAN' ? (body.asst_duong_kinh_mm ?? null) : null,
        eo: exam.subtype === 'MAN' ? (body.eo ?? null) : null,
        ba_bach_cau: exam.subtype === 'MAN' ? (body.ba_bach_cau ?? null) : null,
        anti_tpo: exam.subtype === 'MAN' ? (body.anti_tpo ?? null) : null,
        tsh: exam.subtype === 'MAN' ? (body.tsh ?? null) : null,
        ft4: exam.subtype === 'MAN' ? (body.ft4 ?? null) : null,
        ft3: exam.subtype === 'MAN' ? (body.ft3 ?? null) : null,
        mau_lang_2h: exam.subtype === 'MAN' ? (body.mau_lang_2h ?? null) : null,
        mau_lang_1h: exam.subtype === 'MAN' ? (body.mau_lang_1h ?? null) : null,
        sieu_am_tuyen_giap: exam.subtype === 'MAN' ? (body.sieu_am_tuyen_giap ?? null) : null,
      };
      this.results.set(examId, next);
      return isCreated ? created(toWire(next)) : ok(toWire(next));
    });
  }

  createLabRequest(_access: LabsAccess, scope: LabsScope, body: CreateLabRequestWireBody, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, true, () => {
      if (scope.role !== 'bac_si') return fail(403, '3106', 'Chỉ bác sĩ được phân công mới được tạo chỉ định');
      const record = knownRecords.get(body.medical_record_id);
      if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
      if (record.assignedDoctorAccountId !== scope.accountId) {
        return fail(403, '3106', 'Bác sĩ chưa được phân công vào hồ sơ');
      }
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.some((item) => !item.test_name?.trim())) {
        return fail(400, '2003', 'Cần ít nhất một hạng mục xét nghiệm hợp lệ');
      }
      const order: StoredLabRequest = {
        id: String(this.nextRequestId++),
        medical_record_id: body.medical_record_id,
        requested_by: scope.accountId,
        status: 'pending',
        note: body.note ?? '',
        items: body.items.map((item) => ({
          id: String(this.nextItemId++),
          test_name: item.test_name.trim(),
          description: item.description?.trim() ?? '',
        })),
        created_at: '2026-11-25T02:00:00Z',
      };
      this.requests.unshift(order);
      return created(order);
    });
  }

  listLabRequests(_access: LabsAccess, scope: LabsScope, recordId: string, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, false, () => {
      if (!canReadLabs(scope.role)) return fail(403, '3106', 'Không có quyền');
      const record = knownRecords.get(recordId);
      if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
      if (scope.role === 'bac_si' && record.assignedDoctorAccountId !== scope.accountId) {
        return fail(403, '3106', 'Không có quyền');
      }
      if (scope.role === 'benh_nhan') {
        const owns = scope.personId
          ? record.patientPersonIds.includes(scope.personId)
          : record.patientAccountId === scope.accountId;
        if (!owns) return fail(403, '3106', 'Không thể truy cập dữ liệu của người dùng khác');
      }
      return ok(this.requests.filter((item) => item.medical_record_id === recordId));
    });
  }
}
