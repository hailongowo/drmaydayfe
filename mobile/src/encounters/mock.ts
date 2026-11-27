import { qaExamIds, qaRecordId } from '../activity-proms/fixtures.ts';
import { plusDays } from '../daily-scores/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  canManageEncounters, canSubmitPatientFollowUp, canViewEncounters, EncounterError,
  isAdherenceOption, isExamType, isResponseOption, todayIsoDate, validIsoDate,
} from './contracts.ts';
import type {
  CreateExamWireBody, EncountersScope, EncountersSource, ExamType,
  PatientFollowUpWireBody, RecordType, UpdateExamWireBody,
} from './contracts.ts';

type StoredRecordOwner = {
  recordId: string;
  patientAccountId: string;
  loaiBenhAn: RecordType;
};

type StoredExam = {
  exam_id: string;
  record_id: string;
  loai_benh_an: RecordType;
  lan_kham_thu: number;
  ngay_kham: string;
  loai_phien_kham: ExamType;
  ma_bac_si: string;
  ho_ten_bac_si: string;
  ma_phong_kham: string;
  ten_phong_kham: string;
  luu_huyet_thanh: boolean;
  sot: boolean;
  sot_nhiet_do_c: number | null;
  ngay_hen_tai_kham: string | null;
  tom_tat_buoi_kham: string | null;
  huong_xu_tri_lan_sau: string | null;
  dan_do: string | null;
  chi_tiet_lam_sang: Record<string, unknown>;
};

type StoredFollowUp = {
  exam_id: string;
  tuan_thu: string;
  ly_do: string[];
  tac_dung_phu: string | null;
  dap_ung: string;
  cau_hoi: string;
  attachment_ids: string[];
};

const knownRecords: readonly StoredRecordOwner[] = [
  { recordId: '61', patientAccountId: '41', loaiBenhAn: 'MAN' },
  { recordId: '62', patientAccountId: '41', loaiBenhAn: 'MAN' },
  { recordId: '63', patientAccountId: '41', loaiBenhAn: 'CAP' },
  { recordId: '70', patientAccountId: '45', loaiBenhAn: 'CAP' },
];

const knownRooms = new Map<string, string>([
  ['1', 'Phòng khám Da liễu 1'],
  ['2', 'Phòng khám Dị ứng 2'],
]);

const knownDoctors = new Map<string, string>([
  ['42', 'Bác sĩ (QA)'],
  ['44', 'Quản trị viên (QA)'],
]);

export const qaDoctorEmployees: ReadonlyMap<string, string> = new Map([['42', '542']]);
const seededDoctorId = qaDoctorEmployees.get('42')!;

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', 'Kiểm tra ngày hẹn hoặc nhập nhiệt độ.'],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};

const ok = (data: unknown): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', data },
});
const created = (data: unknown): Reply => ({
  status: 201,
  body: { code: '1001', message: 'Khởi tạo phiên khám thành công', data },
});
const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

function pause(ms: number, signal: AbortSignal) {
  if (ms <= 0) {
    return signal.aborted ? Promise.reject(new EncounterError('offline')) : Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new EncounterError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new EncounterError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function initialExams(): StoredExam[] {
  return [
    {
      exam_id: '81',
      record_id: '61',
      loai_benh_an: 'MAN',
      lan_kham_thu: 1,
      ngay_kham: '2026-11-18',
      loai_phien_kham: 'Kham lan dau',
      ma_bac_si: seededDoctorId,
      ho_ten_bac_si: 'Bác sĩ (QA)',
      ma_phong_kham: '1',
      ten_phong_kham: 'Phòng khám Da liễu 1',
      luu_huyet_thanh: false,
      sot: false,
      sot_nhiet_do_c: null,
      ngay_hen_tai_kham: '2026-11-25',
      tom_tat_buoi_kham: 'Khám lần đầu mày đay mạn tính, theo dõi CSU.',
      huong_xu_tri_lan_sau: 'Đánh giá UAS7 và cân nhắc điều chỉnh kháng H1.',
      dan_do: 'Uống thuốc đều hàng ngày, ghi nhật ký UAS7 và tái khám ngày 25/11/2026.',
      chi_tiet_lam_sang: { hien_tai_co_san_phu: true, trong_dot_co_phu_mach: false },
    },
    {
      exam_id: '82',
      record_id: '61',
      loai_benh_an: 'MAN',
      lan_kham_thu: 2,
      ngay_kham: '2026-11-25',
      loai_phien_kham: 'Tai kham',
      ma_bac_si: seededDoctorId,
      ho_ten_bac_si: 'Bác sĩ (QA)',
      ma_phong_kham: '1',
      ten_phong_kham: 'Phòng khám Da liễu 1',
      luu_huyet_thanh: false,
      sot: false,
      sot_nhiet_do_c: null,
      ngay_hen_tai_kham: '2026-12-02',
      tom_tat_buoi_kham: 'Tóm tắt nội bộ QA',
      huong_xu_tri_lan_sau: 'Kế hoạch nội bộ QA',
      dan_do: 'Dặn dò mẫu QA',
      chi_tiet_lam_sang: { hien_tai_co_san_phu: false },
    },
    {
      exam_id: '84',
      record_id: '70',
      loai_benh_an: 'CAP',
      lan_kham_thu: 1,
      ngay_kham: '2026-11-22',
      loai_phien_kham: 'Kham lan dau',
      ma_bac_si: seededDoctorId,
      ho_ten_bac_si: 'Bác sĩ (QA)',
      ma_phong_kham: '2',
      ten_phong_kham: 'Phòng khám Dị ứng 2',
      luu_huyet_thanh: false,
      sot: true,
      sot_nhiet_do_c: 38.2,
      ngay_hen_tai_kham: '2026-11-29',
      tom_tat_buoi_kham: 'Mày đay cấp có sốt nhẹ (bệnh nhân 45).',
      huong_xu_tri_lan_sau: 'Theo dõi sát triệu chứng hô hấp.',
      dan_do: 'Theo dõi thân nhiệt và uống thuốc theo đơn.',
      chi_tiet_lam_sang: { co_san_phu: true, trieu_chung_da: 'San phu lan rong' },
    },
  ];
}

function initialFollowUps(): StoredFollowUp[] {
  return [
    {
      exam_id: '82',
      tuan_thu: 'Dung deu',
      ly_do: [],
      tac_dung_phu: null,
      dap_ung: 'Do mot phan',
      cau_hoi: '',
      attachment_ids: ['91'],
    },
  ];
}

function toListWire(exam: StoredExam) {
  return {
    exam_id: exam.exam_id,
    record_id: exam.record_id,
    lan_kham_thu: exam.lan_kham_thu,
    ngay_kham: exam.ngay_kham,
    loai_phien_kham: exam.loai_phien_kham,
    bac_si: {
      ma_bac_si: exam.ma_bac_si,
      ho_ten_bac_si: exam.ho_ten_bac_si,
    },
    phong_kham: {
      ma_phong_kham: exam.ma_phong_kham,
      ten_phong_kham: exam.ten_phong_kham,
    },
    luu_huyet_thanh: exam.luu_huyet_thanh,
    sot: exam.sot,
    sot_nhiet_do_c: exam.sot_nhiet_do_c,
    ngay_hen_tai_kham: exam.ngay_hen_tai_kham,
    tom_tat_buoi_kham: exam.tom_tat_buoi_kham,
  };
}

function toDetailWire(exam: StoredExam) {
  return {
    exam_id: exam.exam_id,
    record_id: exam.record_id,
    loai_benh_an: exam.loai_benh_an,
    lan_kham_thu: exam.lan_kham_thu,
    ngay_kham: exam.ngay_kham,
    loai_phien_kham: exam.loai_phien_kham,
    bac_si: {
      ma_bac_si: exam.ma_bac_si,
      ho_ten: exam.ho_ten_bac_si,
    },
    phong_kham: {
      ma_phong_kham: exam.ma_phong_kham,
      ten_phong_kham: exam.ten_phong_kham,
    },
    luu_huyet_thanh: exam.luu_huyet_thanh,
    sot: exam.sot,
    sot_nhiet_do_c: exam.sot_nhiet_do_c,
    ngay_hen_tai_kham: exam.ngay_hen_tai_kham,
    tom_tat_buoi_kham: exam.tom_tat_buoi_kham,
    huong_xu_tri_lan_sau: exam.huong_xu_tri_lan_sau,
    dan_do: exam.dan_do,
    chi_tiet_lam_sang: exam.chi_tiet_lam_sang,
  };
}

function toMutationWire(exam: StoredExam) {
  return {
    exam_id: exam.exam_id,
    record_id: exam.record_id,
    ma_bac_si: exam.ma_bac_si,
    ma_phong_kham: exam.ma_phong_kham,
    loai_benh_an: exam.loai_benh_an,
    ngay_kham: exam.ngay_kham,
    lan_kham_thu: exam.lan_kham_thu,
    loai_phien_kham: exam.loai_phien_kham,
    luu_huyet_thanh: exam.luu_huyet_thanh,
    sot: exam.sot,
    sot_nhiet_do_c: exam.sot_nhiet_do_c,
    ngay_hen_tai_kham: exam.ngay_hen_tai_kham,
    tom_tat_buoi_kham: exam.tom_tat_buoi_kham,
    huong_xu_tri_lan_sau: exam.huong_xu_tri_lan_sau,
    dan_do: exam.dan_do,
  };
}

export class MockEncountersSource implements EncountersSource {
  private readonly scenario: string;
  private readonly delayOverride?: number;
  private exams: StoredExam[] = initialExams();
  private followUps: StoredFollowUp[] = initialFollowUps();
  private nextExamId = 90;

  constructor(scenario = 'happy', delayOverride?: number, activityQaDate?: string) {
    if (activityQaDate) {
      const template = this.exams[1];
      this.exams.push(...qaExamIds.map((examId, index): StoredExam => ({
        ...template, exam_id: examId, record_id: qaRecordId, lan_kham_thu: index + 1,
        ngay_kham: plusDays(activityQaDate, index - 1), loai_phien_kham: index === 0 ? 'Kham lan dau' : 'Tai kham',
        ma_bac_si: '1042', ngay_hen_tai_kham: null, dan_do: null, tom_tat_buoi_kham: null,
        huong_xu_tri_lan_sau: null, chi_tiet_lam_sang: {},
      })));
    }
    this.scenario = scenario || 'happy';
    this.delayOverride = delayOverride;
  }

  private async run(
    signal: AbortSignal,
    mutate: boolean,
    action: () => Reply,
  ): Promise<Reply> {
    if (this.scenario === 'offline-before') {
      throw new EncounterError(mutate ? 'unsent' : 'offline');
    }
    const ms = this.delayOverride !== undefined
      ? this.delayOverride
      : (this.scenario === 'slow' ? 2_000 : 250);
    await pause(ms, signal);

    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'invalid-shape' } };
    }
    const fault = faults[this.scenario];
    if (fault) return fail(fault[0], fault[1], fault[2]);

    const reply = action();
    if (mutate && this.scenario === 'offline-after') {
      throw new EncounterError('offline-after');
    }
    return reply;
  }

  private allocateExamId() {
    while (this.exams.some((exam) => exam.exam_id === String(this.nextExamId))) this.nextExamId += 1;
    return String(this.nextExamId++);
  }

  private recordOwner(recordId: string) {
    return knownRecords.find((item) => item.recordId === recordId);
  }

  private canAccessRecord(scope: EncountersScope, record: StoredRecordOwner) {
    if (canManageEncounters(scope.role)) return true;
    return scope.role === 'benh_nhan' && record.patientAccountId === scope.accountId;
  }

  createExam(scope: EncountersScope, body: CreateExamWireBody, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, true, () => {
      if (!canManageEncounters(scope.role)) return fail(403, '3106', 'Không có quyền');
      if (!body.record_id) return fail(400, '2001', 'Thiếu record_id');
      const record = this.recordOwner(body.record_id);
      if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');

      const ngayKham = body.ngay_kham ?? todayIsoDate();
      if (!validIsoDate(ngayKham)) return fail(400, '2003', 'Ngày khám không hợp lệ');

      const existingForRecord = this.exams.filter((item) => item.record_id === record.recordId && item.loai_benh_an === record.loaiBenhAn);
      const maxSeq = existingForRecord.reduce((max, item) => Math.max(max, item.lan_kham_thu), 0);
      const lanKhamThu = body.lan_kham_thu ?? (maxSeq + 1);
      if (!Number.isSafeInteger(lanKhamThu) || lanKhamThu <= 0) {
        return fail(400, '2003', 'Số thứ tự lần khám phải lớn hơn 0');
      }
      if (existingForRecord.some((item) => item.lan_kham_thu === lanKhamThu)) {
        return fail(409, '4009', 'Trùng lặp số thứ tự lần khám trong cùng hồ sơ');
      }

      const sot = Boolean(body.sot);
      if (sot && (typeof body.sot_nhiet_do_c !== 'number' || !Number.isFinite(body.sot_nhiet_do_c) || body.sot_nhiet_do_c <= 0)) {
        return fail(400, '2003', 'Kiểm tra ngày hẹn hoặc nhập nhiệt độ.');
      }
      if (body.ngay_hen_tai_kham !== undefined) {
        if (!validIsoDate(body.ngay_hen_tai_kham) || body.ngay_hen_tai_kham < ngayKham) {
          return fail(400, '2003', 'Kiểm tra ngày hẹn hoặc nhập nhiệt độ.');
        }
      }
      const loaiPhienKham: ExamType = body.loai_phien_kham && isExamType(body.loai_phien_kham)
        ? body.loai_phien_kham
        : (lanKhamThu === 1 ? 'Kham lan dau' : 'Tai kham');

      const maPhongKham = body.ma_phong_kham ?? '1';
      const exam: StoredExam = {
        exam_id: this.allocateExamId(),
        record_id: record.recordId,
        loai_benh_an: record.loaiBenhAn,
        lan_kham_thu: lanKhamThu,
        ngay_kham: ngayKham,
        loai_phien_kham: loaiPhienKham,
        ma_bac_si: qaDoctorEmployees.get(scope.accountId) ?? scope.accountId,
        ho_ten_bac_si: knownDoctors.get(scope.accountId) ?? `Bác sĩ #${scope.accountId}`,
        ma_phong_kham: maPhongKham,
        ten_phong_kham: knownRooms.get(maPhongKham) ?? `Phòng #${maPhongKham}`,
        luu_huyet_thanh: Boolean(body.luu_huyet_thanh),
        sot,
        sot_nhiet_do_c: sot ? (body.sot_nhiet_do_c ?? null) : null,
        ngay_hen_tai_kham: body.ngay_hen_tai_kham ?? null,
        tom_tat_buoi_kham: body.tom_tat_buoi_kham ?? null,
        huong_xu_tri_lan_sau: body.huong_xu_tri_lan_sau ?? null,
        dan_do: body.dan_do ?? null,
        chi_tiet_lam_sang: record.loaiBenhAn === 'CAP'
          ? { co_san_phu: false }
          : { hien_tai_co_san_phu: false },
      };
      this.exams = [exam, ...this.exams];
      return created(toMutationWire(exam));
    });
  }

  listExams(scope: EncountersScope, recordId: string, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, false, () => {
      if (!canViewEncounters(scope.role)) return fail(403, '3106', 'Không có quyền');
      if (!recordId.trim()) return fail(400, '2001', 'Thiếu query record_id');
      const record = this.recordOwner(recordId.trim());
      if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
      if (!this.canAccessRecord(scope, record)) return fail(403, '3106', 'Không có quyền');
      if (this.scenario === 'empty') return ok([]);
      const items = this.exams
        .filter((item) => item.record_id === record.recordId)
        .sort((a, b) => b.lan_kham_thu - a.lan_kham_thu)
        .map(toListWire);
      return ok(items);
    });
  }

  getExamDetail(scope: EncountersScope, examId: string, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, false, () => {
      if (!canViewEncounters(scope.role)) return fail(403, '3106', 'Không có quyền');
      const exam = this.exams.find((item) => item.exam_id === examId.trim());
      if (!exam) return fail(404, '5008', 'Phiên khám không tồn tại');
      const record = this.recordOwner(exam.record_id);
      if (!record || !this.canAccessRecord(scope, record)) return fail(403, '3106', 'Không có quyền');
      return ok(toDetailWire(exam));
    });
  }

  updateExam(scope: EncountersScope, examId: string, body: UpdateExamWireBody, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, true, () => {
      if (!canManageEncounters(scope.role)) return fail(403, '3106', 'Không có quyền');
      const exam = this.exams.find((item) => item.exam_id === examId.trim());
      if (!exam) return fail(404, '5008', 'Phiên khám không tồn tại');

      const nextNgayKham = body.ngay_kham ?? exam.ngay_kham;
      if (!validIsoDate(nextNgayKham)) return fail(400, '2003', 'Ngày khám không hợp lệ');

      const nextSot = body.sot !== undefined ? body.sot : exam.sot;
      let nextTemp = exam.sot_nhiet_do_c;
      if (body.sot === false) {
        nextTemp = null;
      } else if (nextSot) {
        const candidate = body.sot_nhiet_do_c !== undefined ? body.sot_nhiet_do_c : exam.sot_nhiet_do_c;
        if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate <= 0) {
          return fail(400, '2003', 'Kiểm tra ngày hẹn hoặc nhập nhiệt độ.');
        }
        nextTemp = candidate;
      }

      const nextFollowUp = body.ngay_hen_tai_kham !== undefined ? body.ngay_hen_tai_kham : exam.ngay_hen_tai_kham;
      if (nextFollowUp !== null && (!validIsoDate(nextFollowUp) || nextFollowUp < nextNgayKham)) {
        return fail(400, '2003', 'Kiểm tra ngày hẹn hoặc nhập nhiệt độ.');
      }

      if (body.ma_phong_kham !== undefined) {
        exam.ma_phong_kham = body.ma_phong_kham;
        exam.ten_phong_kham = knownRooms.get(body.ma_phong_kham) ?? `Phòng #${body.ma_phong_kham}`;
      }
      exam.ngay_kham = nextNgayKham;
      if (body.loai_phien_kham && isExamType(body.loai_phien_kham)) exam.loai_phien_kham = body.loai_phien_kham;
      if (body.luu_huyet_thanh !== undefined) exam.luu_huyet_thanh = body.luu_huyet_thanh;
      exam.sot = nextSot;
      exam.sot_nhiet_do_c = nextTemp;
      exam.ngay_hen_tai_kham = nextFollowUp;
      if (body.tom_tat_buoi_kham !== undefined) exam.tom_tat_buoi_kham = body.tom_tat_buoi_kham;
      if (body.huong_xu_tri_lan_sau !== undefined) exam.huong_xu_tri_lan_sau = body.huong_xu_tri_lan_sau;
      if (body.dan_do !== undefined) exam.dan_do = body.dan_do;

      return ok(toMutationWire(exam));
    });
  }

  getPatientFollowUp(scope: EncountersScope, examId: string, signal: AbortSignal): Promise<Reply> {
    return this.run(signal, false, () => {
      if (!canViewEncounters(scope.role)) return fail(403, '3106', 'Không có quyền');
      const exam = this.exams.find((item) => item.exam_id === examId.trim());
      if (!exam) return fail(404, '5008', 'Phiên khám không tồn tại');
      const record = this.recordOwner(exam.record_id);
      if (!record || !this.canAccessRecord(scope, record)) return fail(403, '3106', 'Không có quyền');

      const existing = this.followUps.find((item) => item.exam_id === exam.exam_id);
      if (!existing) return fail(404, '2006', 'Chưa có thông tin tự khai tái khám');
      return ok({ ...existing, ly_do: [...existing.ly_do], attachment_ids: [...existing.attachment_ids] });
    });
  }

  upsertPatientFollowUp(
    scope: EncountersScope,
    examId: string,
    body: PatientFollowUpWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    return this.run(signal, true, () => {
      if (!canSubmitPatientFollowUp(scope.role)) return fail(403, '3106', 'Không có quyền');
      const exam = this.exams.find((item) => item.exam_id === examId.trim());
      if (!exam) return fail(404, '5008', 'Phiên khám không tồn tại');
      const record = this.recordOwner(exam.record_id);
      if (!record || record.patientAccountId !== scope.accountId) return fail(403, '3106', 'Không có quyền');

      if (!isAdherenceOption(body.tuan_thu) || !isResponseOption(body.dap_ung)) {
        return fail(400, '2003', 'Dữ liệu tự khai tái khám không hợp lệ');
      }
      const next: StoredFollowUp = {
        exam_id: exam.exam_id,
        tuan_thu: body.tuan_thu,
        ly_do: [...body.ly_do],
        tac_dung_phu: body.tac_dung_phu,
        dap_ung: body.dap_ung,
        cau_hoi: body.cau_hoi,
        attachment_ids: [...body.attachment_ids],
      };
      this.followUps = [next, ...this.followUps.filter((item) => item.exam_id !== exam.exam_id)];
      return ok({ ...next, ly_do: [...next.ly_do], attachment_ids: [...next.attachment_ids] });
    });
  }
}
