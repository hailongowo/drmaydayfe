import { qaExamIds, qaPatientId, qaRecordId } from '../activity-proms/fixtures.ts';
import { plusDays } from '../daily-scores/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  canAcceptRecord, canClassifyRecord, canCompleteRecord, canCreateOrEditRecord, canDeleteRecord,
  canListRecords, canViewMedicalRecords, isRecordStatus, isRecordType, MedicalRecordError,
} from './contracts.ts';
import type {
  ClassifyAnswer, CreateRecordWireBody, MedicalRecordsAccess, MedicalRecordsScope,
  MedicalRecordsSource, RecordQuery, RecordStatus, RecordType, UpdateRecordWireBody,
} from './contracts.ts';

type StoredRecord = {
  record_id: number;
  patient_id: number;
  loai_benh_an: RecordType;
  trang_thai: RecordStatus;
  ho_ten: string;
  chan_doan_tuyen_truoc?: string;
  chan_doan_ban_dau_phong_kham?: string;
  thoi_gian_khoi_phat_tuan?: number;
  thoi_diem_kham_lan_dau?: string;
  ngay_bat_dau_dieu_tri_ngoai_tru?: string;
  ngay_ket_thuc_dieu_tri_ngoai_tru?: string;
  ket_qua_dieu_tri_bao_hiem?: string;
  tien_su_gia_dinh?: string;
  tien_su_gia_dinh_ghi_ro?: string;
  da_dieu_tri_truoc_kham?: boolean;
  assigned_doctor_id?: string;
  created_at: string;
  completed_at?: string;
  instructions?: string;
  hasChildren: boolean;
};

type StoredExam = {
  record_id: number;
  patient_id: number;
  loai_benh_an: RecordType;
  exam_id: number;
  lan_kham_thu: number;
  ngay_kham: string;
  ma_bac_si: number;
  loai_phien_kham: string;
  ngay_hen_tai_kham?: string;
};

const terminalStatuses = new Set<RecordStatus>(['completed', 'cancelled']);
const knownPatients = new Map<number, string>([
  [52, 'Nguyễn An (QA)'],
  [541, 'Nguyễn An (QA)'],
  [542, 'Nguyễn Bình (QA)'],
  [1041, 'Nguyễn An (QA)'],
]);

const defaultQuestions = [
  {
    question_id: 'Q_THOI_GIAN',
    question_text: 'Triệu chứng mày đay kéo dài bao lâu?',
    type_question: 'radio',
    options: [
      { id: 1, option_text: 'Dưới 6 tuần', option_value: 'duoi_6_tuan' },
      { id: 2, option_text: 'Từ 6 tuần trở lên', option_value: 'tu_6_tuan' },
    ],
  },
  {
    question_id: 'Q_BIEU_HIEN',
    question_text: 'Bạn có triệu chứng sẩn phù hoặc phù mạch hôm nay?',
    type_question: 'radio',
    options: [
      { id: 3, option_text: 'Không', option_value: 'khong' },
      { id: 4, option_text: 'Có sẩn phù / phù mạch', option_value: 'co' },
    ],
  },
];

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', 'Chọn bệnh nhân và loại bệnh án hợp lệ.'],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '4001', 'Không tìm thấy hồ sơ bệnh án'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};

const ok = (data?: unknown): Reply => ({
  status: 200,
  body: data === undefined ? { code: '1000', message: 'Thành công' } : { code: '1000', message: 'Thành công', data },
});
const created = (data: unknown): Reply => ({ status: 201, body: { code: '1001', message: 'Tạo thành công', data } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new MedicalRecordError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new MedicalRecordError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function initialRecords(): StoredRecord[] {
  return [
    {
      record_id: 61,
      patient_id: 541,
      loai_benh_an: 'MAN',
      trang_thai: 'pending',
      ho_ten: 'Nguyễn An (QA)',
      chan_doan_tuyen_truoc: 'Mày đay mạn tính',
      chan_doan_ban_dau_phong_kham: 'Theo dõi CSU',
      thoi_gian_khoi_phat_tuan: 12,
      thoi_diem_kham_lan_dau: '2026-11-18T08:30:00Z',
      ngay_bat_dau_dieu_tri_ngoai_tru: '2026-11-18',
      tien_su_gia_dinh: 'Khong',
      da_dieu_tri_truoc_kham: true,
      created_at: '2026-11-18T08:30:00Z',
      hasChildren: true,
    },
    {
      record_id: 62,
      patient_id: 541,
      loai_benh_an: 'MAN',
      trang_thai: 'completed',
      ho_ten: 'Nguyễn An (QA)',
      chan_doan_ban_dau_phong_kham: 'Đợt cũ đã kết thúc',
      ket_qua_dieu_tri_bao_hiem: 'Do',
      created_at: '2026-10-01T08:00:00Z',
      completed_at: '2026-10-15T10:00:00Z',
      instructions: 'Tái khám nếu tái phát.',
      hasChildren: false,
    },
    {
      record_id: 63,
      patient_id: 1041,
      loai_benh_an: 'MAN',
      trang_thai: 'in_progress',
      ho_ten: 'Nguyễn An (QA)',
      chan_doan_ban_dau_phong_kham: 'Theo dõi mày đay mạn tính',
      created_at: '2026-11-20T09:00:00Z',
      hasChildren: true,
    },
  ];
}

function initialExams(): StoredExam[] {
  return [
    {
      record_id: 61,
      patient_id: 541,
      loai_benh_an: 'MAN',
      exam_id: 83,
      lan_kham_thu: 2,
      ngay_kham: '2026-11-25',
      ma_bac_si: 42,
      loai_phien_kham: 'Tai kham',
      ngay_hen_tai_kham: '2026-12-09',
    },
    {
      record_id: 61,
      patient_id: 541,
      loai_benh_an: 'MAN',
      exam_id: 82,
      lan_kham_thu: 1,
      ngay_kham: '2026-11-18',
      ma_bac_si: 42,
      loai_phien_kham: 'Kham lan dau',
      ngay_hen_tai_kham: '2026-11-25',
    },
    {
      record_id: 63,
      patient_id: 1041,
      loai_benh_an: 'MAN',
      exam_id: 85,
      lan_kham_thu: 2,
      ngay_kham: '2026-11-26',
      ma_bac_si: 42,
      loai_phien_kham: 'Tai kham',
      ngay_hen_tai_kham: '2026-12-10',
    },
    {
      record_id: 63,
      patient_id: 1041,
      loai_benh_an: 'MAN',
      exam_id: 84,
      lan_kham_thu: 1,
      ngay_kham: '2026-11-20',
      ma_bac_si: 42,
      loai_phien_kham: 'Kham lan dau',
      ngay_hen_tai_kham: '2026-11-26',
    },
  ];
}

function toWireRecord(record: StoredRecord) {
  return {
    record_id: record.record_id,
    patient_id: record.patient_id,
    loai_benh_an: record.loai_benh_an,
    trang_thai: record.trang_thai,
    ho_ten: record.ho_ten,
    ...(record.chan_doan_tuyen_truoc !== undefined && { chan_doan_tuyen_truoc: record.chan_doan_tuyen_truoc }),
    ...(record.chan_doan_ban_dau_phong_kham !== undefined && { chan_doan_ban_dau_phong_kham: record.chan_doan_ban_dau_phong_kham }),
    ...(record.thoi_gian_khoi_phat_tuan !== undefined && { thoi_gian_khoi_phat_tuan: record.thoi_gian_khoi_phat_tuan }),
    ...(record.thoi_diem_kham_lan_dau !== undefined && { thoi_diem_kham_lan_dau: record.thoi_diem_kham_lan_dau }),
    ...(record.ngay_bat_dau_dieu_tri_ngoai_tru !== undefined && { ngay_bat_dau_dieu_tri_ngoai_tru: record.ngay_bat_dau_dieu_tri_ngoai_tru }),
    ...(record.ngay_ket_thuc_dieu_tri_ngoai_tru !== undefined && { ngay_ket_thuc_dieu_tri_ngoai_tru: record.ngay_ket_thuc_dieu_tri_ngoai_tru }),
    ...(record.ket_qua_dieu_tri_bao_hiem !== undefined && { ket_qua_dieu_tri_bao_hiem: record.ket_qua_dieu_tri_bao_hiem }),
    ...(record.tien_su_gia_dinh !== undefined && { tien_su_gia_dinh: record.tien_su_gia_dinh }),
    ...(record.tien_su_gia_dinh_ghi_ro !== undefined && { tien_su_gia_dinh_ghi_ro: record.tien_su_gia_dinh_ghi_ro }),
    ...(record.da_dieu_tri_truoc_kham !== undefined && { da_dieu_tri_truoc_kham: record.da_dieu_tri_truoc_kham }),
    ...(record.assigned_doctor_id !== undefined && { assigned_doctor_id: record.assigned_doctor_id }),
    ...(record.completed_at !== undefined && { completed_at: record.completed_at }),
    ...(record.instructions !== undefined && { instructions: record.instructions }),
  };
}

export class MockMedicalRecordsSource implements MedicalRecordsSource {
  private readonly scenario: string;
  private readonly delay: number;
  private records: StoredRecord[];
  private exams: StoredExam[];
  private nextRecordId = 64;
  private readonly writeFaults = new Set<string>();
  private readonly accepting = new Set<number>();

  constructor(scenario = 'happy', delay = scenario === 'slow' ? 2_000 : 250, activityQaDate?: string) {
    this.scenario = scenario;
    this.delay = delay;
    this.records = scenario === 'empty' ? [] : initialRecords();
    this.exams = scenario === 'empty' ? [] : initialExams();
    if (activityQaDate && this.exams.length) {
      const template = this.exams[2];
      this.exams.unshift(...qaExamIds.map((examId, index): StoredExam => ({
        ...template, exam_id: Number(examId), record_id: Number(qaRecordId), patient_id: Number(qaPatientId),
        lan_kham_thu: index + 1, ngay_kham: plusDays(activityQaDate, index - 1), ngay_hen_tai_kham: undefined,
      })).reverse());
    }
  }

  async dailyScoreRecords(scope: MedicalRecordsScope, signal: AbortSignal) {
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) throw new MedicalRecordError(fault.status === 401 ? 'expired' : fault.status === 403 ? 'forbidden' : fault.status === 404 ? 'missing' : fault.status >= 500 ? 'server' : 'data');
    if (!scope.personId && scope.role !== 'admin') return [];
    if (scope.role !== 'benh_nhan' && !canListRecords(scope.role)) return [];
    return this.records.filter((record) => scope.role !== 'benh_nhan' ||
      String(record.patient_id) === scope.personId).map((record) => ({
      recordId: String(record.record_id), patientId: String(record.patient_id), loaiBenhAn: record.loai_benh_an,
      trangThai: record.trang_thai, assignedDoctorId: record.assigned_doctor_id,
    }));
  }

  async list(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, query: RecordQuery, signal: AbortSignal) {
    if (!canListRecords(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const filtered = this.records.filter((record) =>
      (!query.patientId || String(record.patient_id) === query.patientId) &&
      (!query.loaiBenhAn || record.loai_benh_an === query.loaiBenhAn) &&
      (!query.trangThai || record.trang_thai === query.trangThai),
    );
    const totalElements = filtered.length;
    const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / query.size);
    const start = (query.page - 1) * query.size;
    const content = filtered.slice(start, start + query.size).map(toWireRecord);
    return ok({ content, number: query.page - 1, totalElements, totalPages });
  }

  async getDetail(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    if (!canViewMedicalRecords(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const record = this.records.find((item) => String(item.record_id) === recordId);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (scope.role === 'benh_nhan' && String(record.patient_id) !== this.patientOwnerId(scope)) {
      return fail(403, '3106', 'Không thể truy cập dữ liệu của người dùng khác');
    }
    return ok({
      record: toWireRecord(record),
      ...(record.record_id === 61 ? {
        diagnosis: { record_id: 61, loai_benh_an: 'MAN', chan_doan_chinh: 'CSU', phan_nhom_csu: 'CSU Type I' },
        self_history: { tien_su_co_dia: 'KHONG', tien_su_di_ung: 'KHONG' },
      } : {}),
    });
  }

  async create(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, body: CreateRecordWireBody, signal: AbortSignal) {
    if (!canCreateOrEditRecord(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const faultKey = `create:${scope.accountId}:${body.patient_id}`;
    const simulateLoss = !this.writeFaults.has(faultKey) &&
      (this.scenario === 'offline-before' || this.scenario === 'offline-after');
    if (simulateLoss) this.writeFaults.add(faultKey);
    if (simulateLoss && this.scenario === 'offline-before') throw new MedicalRecordError('unsent');

    if (!isRecordType(body.loai_benh_an) || !Number.isSafeInteger(body.patient_id) || body.patient_id <= 0) {
      return fail(400, '2003', 'Chọn bệnh nhân và loại bệnh án hợp lệ.');
    }
    if (body.patient_id === 999999) return fail(404, '3007', 'Không tìm thấy tài khoản người dùng');
    if (this.scenario === 'conflict-active' ||
        this.records.some((r) => r.patient_id === body.patient_id && !terminalStatuses.has(r.trang_thai))) {
      return fail(409, '4006', 'Bệnh nhân đã có hồ sơ bệnh án đang hoạt động');
    }
    const status = body.trang_thai ?? 'draft';
    if (!isRecordStatus(status)) return fail(400, '2003', 'Trạng thái không hợp lệ');
    const record: StoredRecord = {
      record_id: this.nextRecordId++,
      patient_id: body.patient_id,
      loai_benh_an: body.loai_benh_an,
      trang_thai: status,
      ho_ten: knownPatients.get(body.patient_id) ?? `Người bệnh #${body.patient_id}`,
      chan_doan_tuyen_truoc: body.chan_doan_tuyen_truoc,
      chan_doan_ban_dau_phong_kham: body.chan_doan_ban_dau_phong_kham,
      thoi_gian_khoi_phat_tuan: body.thoi_gian_khoi_phat_tuan,
      thoi_diem_kham_lan_dau: body.thoi_diem_kham_lan_dau,
      ngay_bat_dau_dieu_tri_ngoai_tru: body.ngay_bat_dau_dieu_tri_ngoai_tru,
      ngay_ket_thuc_dieu_tri_ngoai_tru: body.ngay_ket_thuc_dieu_tri_ngoai_tru,
      ket_qua_dieu_tri_bao_hiem: body.ket_qua_dieu_tri_bao_hiem,
      tien_su_gia_dinh: body.tien_su_gia_dinh,
      tien_su_gia_dinh_ghi_ro: body.tien_su_gia_dinh_ghi_ro,
      da_dieu_tri_truoc_kham: body.da_dieu_tri_truoc_kham,
      created_at: new Date().toISOString(),
      hasChildren: false,
    };
    this.records = [record, ...this.records];
    if (simulateLoss) throw new MedicalRecordError('offline-after');
    return created(toWireRecord(record));
  }

  async update(
    _access: MedicalRecordsAccess,
    scope: MedicalRecordsScope,
    recordId: string,
    body: UpdateRecordWireBody,
    signal: AbortSignal,
  ) {
    if (!canCreateOrEditRecord(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const record = this.records.find((item) => String(item.record_id) === recordId);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (body.trang_thai !== undefined) {
      if (!isRecordStatus(body.trang_thai)) return fail(400, '2003', 'Trạng thái không hợp lệ');
      record.trang_thai = body.trang_thai;
    }
    if (body.chan_doan_tuyen_truoc !== undefined) record.chan_doan_tuyen_truoc = body.chan_doan_tuyen_truoc;
    if (body.chan_doan_ban_dau_phong_kham !== undefined) record.chan_doan_ban_dau_phong_kham = body.chan_doan_ban_dau_phong_kham;
    if (body.thoi_gian_khoi_phat_tuan !== undefined) record.thoi_gian_khoi_phat_tuan = body.thoi_gian_khoi_phat_tuan;
    if (body.thoi_diem_kham_lan_dau !== undefined) record.thoi_diem_kham_lan_dau = body.thoi_diem_kham_lan_dau;
    if (body.ngay_bat_dau_dieu_tri_ngoai_tru !== undefined) record.ngay_bat_dau_dieu_tri_ngoai_tru = body.ngay_bat_dau_dieu_tri_ngoai_tru;
    if (body.ngay_ket_thuc_dieu_tri_ngoai_tru !== undefined) record.ngay_ket_thuc_dieu_tri_ngoai_tru = body.ngay_ket_thuc_dieu_tri_ngoai_tru;
    if (body.ket_qua_dieu_tri_bao_hiem !== undefined) record.ket_qua_dieu_tri_bao_hiem = body.ket_qua_dieu_tri_bao_hiem;
    if (body.tien_su_gia_dinh !== undefined) record.tien_su_gia_dinh = body.tien_su_gia_dinh;
    if (body.tien_su_gia_dinh_ghi_ro !== undefined) record.tien_su_gia_dinh_ghi_ro = body.tien_su_gia_dinh_ghi_ro;
    if (body.da_dieu_tri_truoc_kham !== undefined) record.da_dieu_tri_truoc_kham = body.da_dieu_tri_truoc_kham;
    return ok(toWireRecord(record));
  }

  async remove(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    if (!canDeleteRecord(scope.role)) return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const index = this.records.findIndex((item) => String(item.record_id) === recordId);
    if (index === -1) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (this.scenario === 'conflict-children' || this.records[index].hasChildren) {
      return fail(409, '4007', 'Hồ sơ bệnh án vẫn còn dữ liệu con');
    }
    this.records.splice(index, 1);
    return ok();
  }

  async history(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, patientId: string, signal: AbortSignal) {
    if (!canViewMedicalRecords(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    if (scope.role === 'benh_nhan' && patientId !== this.patientOwnerId(scope)) {
      return fail(403, '3106', 'Không thể truy cập dữ liệu của người dùng khác');
    }
    if (patientId === '999999') return fail(404, '3007', 'Không tìm thấy tài khoản người dùng');
    const items = this.exams
      .filter((exam) => String(exam.patient_id) === patientId)
      .map(({ patient_id: _patientId, ...rest }) => rest);
    return ok(items);
  }

  async classifyQuestions(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, signal: AbortSignal) {
    if (!canClassifyRecord(scope.role, scope.source)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    return ok(this.scenario === 'empty' ? [] : defaultQuestions);
  }

  async classify(
    _access: MedicalRecordsAccess,
    scope: MedicalRecordsScope,
    answers: ClassifyAnswer[],
    signal: AbortSignal,
  ) {
    if (!canClassifyRecord(scope.role, scope.source)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    if (!answers.length) return fail(400, '2001', 'Thiếu câu trả lời phân loại');
    const isAcute = answers.some((a) => a.question_id === 'Q_THOI_GIAN' && a.option_value === 'duoi_6_tuan');
    return ok(isAcute
      ? { template_id: 'QA_CAP', template_name: 'Phiếu cấp QA' }
      : { template_id: 'QA_MAN', template_name: 'Phiếu mạn QA' });
  }

  async summary(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    if (!canViewMedicalRecords(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const record = this.records.find((item) => String(item.record_id) === recordId);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (scope.role === 'benh_nhan' && String(record.patient_id) !== this.patientOwnerId(scope)) {
      return fail(403, '3106', 'Không thể truy cập dữ liệu của người dùng khác');
    }
    return ok({
      medical_record_id: record.record_id,
      status: record.trang_thai,
      patient_name: record.ho_ten,
      created_at: record.created_at,
    });
  }

  async accept(_access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    if (!canAcceptRecord(scope.role, scope.source)) return fail(403, '3103', 'Yêu cầu quyền bác sĩ');
    const numericId = Number(recordId);
    if (this.accepting.has(numericId)) {
      await pause(this.delay, signal);
      return fail(409, '4006', 'Hồ sơ đã có bác sĩ khác nhận');
    }
    this.accepting.add(numericId);
    try {
      await pause(this.delay, signal);
      const fault = this.failure();
      if (fault) return fault;
      const record = this.records.find((item) => item.record_id === numericId);
      if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
      if (this.scenario === 'conflict-accept' ||
          (record.assigned_doctor_id && record.assigned_doctor_id !== scope.accountId) ||
          record.trang_thai === 'completed' || record.trang_thai === 'cancelled') {
        return fail(409, '4006', 'Hồ sơ đã có bác sĩ khác nhận hoặc không thể tiếp nhận');
      }
      record.assigned_doctor_id = scope.accountId;
      record.trang_thai = 'in_progress';
      return ok({
        record_id: String(record.record_id),
        assigned_doctor_id: scope.accountId,
        trang_thai: 'in_progress',
      });
    } finally {
      this.accepting.delete(numericId);
    }
  }

  async complete(
    _access: MedicalRecordsAccess,
    scope: MedicalRecordsScope,
    recordId: string,
    instructions: string,
    signal: AbortSignal,
  ) {
    if (!canCompleteRecord(scope.role, scope.source)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay, signal);
    const fault = this.failure();
    if (fault) return fault;
    const record = this.records.find((item) => String(item.record_id) === recordId);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (record.trang_thai === 'completed') return fail(400, '4003', 'Hồ sơ bệnh án đã hoàn tất');
    const trimmed = instructions.trim();
    if (!trimmed) return fail(400, '2001', 'Nhập dặn dò trước khi chốt hồ sơ');
    record.trang_thai = 'completed';
    record.completed_at = '2026-11-27T04:00:00Z';
    record.instructions = trimmed;
    return ok({
      record_id: String(record.record_id),
      trang_thai: 'completed',
      completed_at: record.completed_at,
      instructions: trimmed,
    });
  }

  private patientOwnerId(scope: MedicalRecordsScope) {
    return scope.personId ?? (scope.accountId === '41' ? '541' : scope.accountId);
  }

  private failure() {
    if (this.scenario === 'malformed') return { status: 200, body: { code: '1000', data: 'bad' } };
    const tuple = Object.hasOwn(faults, this.scenario) ? faults[this.scenario] : undefined;
    if (!tuple) return undefined;
    const [status, code, message] = tuple;
    return fail(status, code, message);
  }
}
