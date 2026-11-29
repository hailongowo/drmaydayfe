import type { Reply } from '../auth/contracts.ts';
import {
  canManageDiagnoses, DiagnosesError, isCsuSubtype, isDiseaseCourse, isPrimaryDiagnosis,
  isValidIsoDuration, validationMessage,
} from './contracts.ts';
import type {
  DiagnosesAccess, DiagnosesScope, DiagnosesSource, DiagnosisRecordType,
  UpsertAcuteDiagnosisWireBody, UpsertChronicDiagnosisWireBody,
} from './contracts.ts';

type StoredRecord = {
  record_id: number;
  patient_id: number;
  loai_benh_an: DiagnosisRecordType;
  trang_thai: string;
  ho_ten: string;
  diagnosis?: Record<string, unknown>;
};

const ok = (data: unknown): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', data },
});

const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

function pause(ms: number, signal: AbortSignal) {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DiagnosesError('offline'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    const abort = () => {
      clearTimeout(timer);
      reject(new DiagnosesError('offline'));
    };
    signal.addEventListener('abort', abort, { once: true });
  });
}

function seedRecords(): StoredRecord[] {
  return [
    {
      record_id: 61,
      patient_id: 201,
      loai_benh_an: 'MAN',
      trang_thai: 'in_progress',
      ho_ten: 'Nguyễn Văn A',
      diagnosis: {
        record_id: 61,
        loai_benh_an: 'MAN',
        chan_doan_chinh: 'CSU',
        phan_nhom_csu: 'CSU Type I',
        chung_da_ve_noi: false,
        may_day_cholinergic: false,
        may_day_do_lanh: false,
        may_day_do_nong: false,
        may_day_adrenergic: false,
        may_day_do_nuoc: false,
        may_day_do_anh_sang: false,
        may_day_cam_ung_khac: false,
        bieu_hien_qua_trinh_benh: 'Chi san phu',
      },
    },
    {
      record_id: 62,
      patient_id: 202,
      loai_benh_an: 'CAP',
      trang_thai: 'in_progress',
      ho_ten: 'Trần Thị B',
      diagnosis: {
        record_id: 62,
        loai_benh_an: 'CAP',
        nhap_vien: false,
        cd_soc_phan_ve: false,
        cd_phan_ve: false,
        cd_may_day_cap_nang: false,
        cd_may_day_cap_thong_thuong: true,
        benh_phu: 'Viêm mũi dị ứng',
      },
    },
    {
      record_id: 63,
      patient_id: 203,
      loai_benh_an: 'MAN',
      trang_thai: 'draft',
      ho_ten: 'Lê Văn C',
    },
  ];
}

export class MockDiagnosesSource implements DiagnosesSource {
  private scenario: string;
  private delayMs?: number;
  private records: StoredRecord[] = seedRecords();
  private readonly writeFaults = new Set<string>();
  private readonly cdss = new Map<string, { exam_id: string; status: string; phan_nhom_csu: string }>([
    ['82', { exam_id: '82', status: 'completed', phan_nhom_csu: 'Ghi nhận QA' }],
    ['81', { exam_id: '81', status: 'completed', phan_nhom_csu: 'CSU Type I' }],
  ]);

  constructor(scenario = 'happy', delayMs?: number) {
    this.scenario = scenario.trim().toLowerCase() || 'happy';
    this.delayMs = delayMs;
  }

  setScenario(scenario: string) {
    this.scenario = scenario.trim().toLowerCase() || 'happy';
    this.writeFaults.clear();
  }

  setDelay(ms?: number) {
    this.delayMs = ms;
  }

  reset() {
    this.records = seedRecords();
    this.writeFaults.clear();
  }

  private delay() {
    if (this.delayMs !== undefined) return this.delayMs;
    return this.scenario === 'slow' ? 2_000 : 250;
  }

  private fault(): Reply | undefined {
    if (this.scenario === 'bad-request') return fail(400, '2003', validationMessage);
    if (this.scenario === 'unauthorized') return fail(401, '3002', 'Phiên hết hạn');
    if (this.scenario === 'forbidden') return fail(403, '3106', 'Không có quyền');
    if (this.scenario === 'not-found') return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (this.scenario === 'server-error') return fail(500, '9999', 'Lỗi hệ thống nội bộ');
    if (this.scenario === 'malformed') return { status: 200, body: { code: '1000', data: 'bad-payload' } };
    return undefined;
  }

  async getRecordDetail(
    _access: DiagnosesAccess,
    scope: DiagnosesScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!canManageDiagnoses(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay(), signal);
    const fault = this.fault();
    if (fault) return fault;

    const record = this.records.find((item) => String(item.record_id) === recordId);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    return ok({
      record: {
        record_id: record.record_id,
        patient_id: record.patient_id,
        loai_benh_an: record.loai_benh_an,
        trang_thai: record.trang_thai,
        ho_ten: record.ho_ten,
      },
      ...(record.diagnosis ? { diagnosis: { ...record.diagnosis } } : {}),
    });
  }

  async upsertAcuteDiagnosis(
    _access: DiagnosesAccess,
    scope: DiagnosesScope,
    body: UpsertAcuteDiagnosisWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!canManageDiagnoses(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay(), signal);
    const fault = this.fault();
    if (fault) return fault;
    if (this.scenario === 'type-mismatch') {
      return fail(409, '4008', 'Hồ sơ bệnh án không phải hồ sơ bệnh án cấp tính');
    }

    const faultKey = `acute:${scope.accountId}:${body.record_id}`;
    const simulateLoss = !this.writeFaults.has(faultKey) &&
      (this.scenario === 'offline-before' || this.scenario === 'offline-after');
    if (simulateLoss) this.writeFaults.add(faultKey);
    if (simulateLoss && this.scenario === 'offline-before') throw new DiagnosesError('unsent');

    const record = this.records.find((item) => item.record_id === body.record_id);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (record.loai_benh_an !== 'CAP') {
      return fail(409, '4008', 'Hồ sơ bệnh án không phải hồ sơ bệnh án cấp tính');
    }

    if (body.tuoi_lan_dau_bi_benh !== undefined && body.tuoi_lan_dau_bi_benh < 0) {
      return fail(400, '2003', 'Tuổi lần đầu bị bệnh phải >= 0');
    }
    if (body.so_lan_may_day_cap_truoc !== undefined && body.so_lan_may_day_cap_truoc < 0) {
      return fail(400, '2003', 'Số lần mắc bệnh cấp trước phải >= 0');
    }
    for (const duration of [
      body.thoi_gian_tiep_xuc_den_khoi_phat,
      body.thoi_gian_keo_dai_tb,
      body.dot_gan_nhat_cach,
    ]) {
      if (duration !== undefined && !isValidIsoDuration(duration)) {
        return fail(400, '2003', `Giá trị thời gian không hợp lệ: ${duration}`);
      }
    }

    const saved: Record<string, unknown> = {
      ...body,
      record_id: record.record_id,
      loai_benh_an: 'CAP',
    };
    record.diagnosis = saved;

    if (simulateLoss && this.scenario === 'offline-after') throw new DiagnosesError('offline-after');
    return ok({ ...saved });
  }

  async upsertChronicDiagnosis(
    _access: DiagnosesAccess,
    scope: DiagnosesScope,
    body: UpsertChronicDiagnosisWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!canManageDiagnoses(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay(), signal);
    const fault = this.fault();
    if (fault) return fault;
    if (this.scenario === 'type-mismatch') {
      return fail(409, '4008', 'Hồ sơ bệnh án không phải hồ sơ bệnh án mạn tính');
    }

    const faultKey = `chronic:${scope.accountId}:${body.record_id}`;
    const simulateLoss = !this.writeFaults.has(faultKey) &&
      (this.scenario === 'offline-before' || this.scenario === 'offline-after');
    if (simulateLoss) this.writeFaults.add(faultKey);
    if (simulateLoss && this.scenario === 'offline-before') throw new DiagnosesError('unsent');

    const record = this.records.find((item) => item.record_id === body.record_id);
    if (!record) return fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án');
    if (record.loai_benh_an !== 'MAN') {
      return fail(409, '4008', 'Hồ sơ bệnh án không phải hồ sơ bệnh án mạn tính');
    }

    if (body.chan_doan_chinh !== undefined && !isPrimaryDiagnosis(body.chan_doan_chinh)) {
      return fail(400, '2003', 'Chẩn đoán chính không hợp lệ');
    }
    if (body.phan_nhom_csu !== undefined && !isCsuSubtype(body.phan_nhom_csu)) {
      return fail(400, '2003', 'Phân nhóm CSU không hợp lệ');
    }
    if (body.bieu_hien_qua_trinh_benh !== undefined && !isDiseaseCourse(body.bieu_hien_qua_trinh_benh)) {
      return fail(400, '2003', 'Biểu hiện quá trình bệnh không hợp lệ');
    }
    if (body.may_day_cam_ung_khac === true &&
        (!body.may_day_cam_ung_khac_ghi_ro || !body.may_day_cam_ung_khac_ghi_ro.trim())) {
      return fail(400, '2003', validationMessage);
    }
    if (body.may_day_cam_ung_khac !== true && body.may_day_cam_ung_khac_ghi_ro !== undefined) {
      return fail(400, '2003', validationMessage);
    }

    const saved: Record<string, unknown> = {
      ...body,
      record_id: record.record_id,
      loai_benh_an: 'MAN',
    };
    record.diagnosis = saved;

    if (simulateLoss && this.scenario === 'offline-after') throw new DiagnosesError('offline-after');
    return ok({ ...saved });
  }

  async getDecisionSupport(
    _access: DiagnosesAccess,
    scope: DiagnosesScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!canManageDiagnoses(scope.role)) return fail(403, '3106', 'Không có quyền');
    await pause(this.delay(), signal);
    const fault = this.fault();
    if (fault) return fault;

    const item = this.cdss.get(examId);
    if (!item) return fail(404, '2006', 'Không tìm thấy tài nguyên');
    return ok({ ...item });
  }
}
