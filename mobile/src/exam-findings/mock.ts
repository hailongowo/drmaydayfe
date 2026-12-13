import type { Reply } from '../auth/contracts.ts';
import {
  canManageExamFindings, ExamFindingsError, validationMessage,
} from './contracts.ts';
import type {
  ExamFindingsAccess, ExamFindingsScope, ExamFindingsSource, ExamSubtype,
  UpsertAcuteExamFindingsWireBody, UpsertChronicExamFindingsWireBody,
} from './contracts.ts';

type StoredExamMeta = {
  examId: string;
  recordId: string;
  loaiBenhAn: ExamSubtype;
};

type StoredAcuteWire = {
  exam_id: string;
  record_type: 'CAP';
  has_wheals?: boolean;
  has_wheal_photos?: boolean;
  trieu_chung_da_niem_mac?: boolean;
  skin_symptoms?: string;
  trieu_chung_ho_hap?: boolean;
  respiratory_symptoms?: string;
  trieu_chung_tuan_hoan?: boolean;
  cardiovascular_symptoms?: string;
  trieu_chung_tieu_hoa?: boolean;
  gastrointestinal_symptoms?: string;
  vomiting_count?: number;
  trieu_chung_khac?: string;
};

type StoredChronicWire = {
  exam_id: string;
  record_type: 'MAN';
  currently_has_wheals?: boolean;
  co_anh_san_phu?: boolean;
  spontaneous_urticaria_predominant?: boolean;
  thoi_gian_ton_tai_san_phu?: string;
  angioedema_during_episode?: boolean;
  currently_has_angioedema?: boolean;
  co_anh_phu_mach?: boolean;
  eyelid_swelling?: boolean;
  lip_swelling?: boolean;
  tongue_swelling?: boolean;
  laryngeal_swelling?: boolean;
  phu_vi_tri_ban_tay_chan?: boolean;
  genital_swelling?: boolean;
  swelling_at_other_sites?: boolean;
  other_swelling_site_details?: string;
  angioedema_duration_without_medication?: string;
  aas7_score?: number;
  follow_up_diagnosis?: string;
};

export const knownMockExams: readonly StoredExamMeta[] = [
  { examId: '81', recordId: '61', loaiBenhAn: 'MAN' },
  { examId: '82', recordId: '61', loaiBenhAn: 'MAN' },
  { examId: '83', recordId: '63', loaiBenhAn: 'CAP' },
  { examId: '84', recordId: '70', loaiBenhAn: 'CAP' },
];

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', validationMessage],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'type-mismatch': [409, '4008', 'Loại phiên khám không khớp'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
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
  if (ms <= 0) {
    return signal.aborted ? Promise.reject(new ExamFindingsError('offline')) : Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new ExamFindingsError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new ExamFindingsError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function initialAcute(): Map<string, StoredAcuteWire> {
  return new Map<string, StoredAcuteWire>([
    ['83', {
      exam_id: '83',
      record_type: 'CAP',
      has_wheals: false,
    }],
    ['84', {
      exam_id: '84',
      record_type: 'CAP',
      has_wheals: true,
      has_wheal_photos: false,
      trieu_chung_da_niem_mac: true,
      skin_symptoms: 'Sẩn phù lan rộng vùng thân mình',
      trieu_chung_ho_hap: false,
      trieu_chung_tuan_hoan: false,
      trieu_chung_tieu_hoa: false,
    }],
  ]);
}

function initialChronic(): Map<string, StoredChronicWire> {
  return new Map<string, StoredChronicWire>([
    ['81', {
      exam_id: '81',
      record_type: 'MAN',
      currently_has_wheals: true,
      co_anh_san_phu: false,
      spontaneous_urticaria_predominant: true,
      thoi_gian_ton_tai_san_phu: '6-12 giờ',
      angioedema_during_episode: false,
      currently_has_angioedema: false,
    }],
    ['82', {
      exam_id: '82',
      record_type: 'MAN',
      currently_has_wheals: false,
    }],
  ]);
}

function stripEmptyStrings<T extends Record<string, unknown>>(obj: T): T {
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'string' && v.trim() === '') continue;
    copy[k] = v;
  }
  return copy as T;
}

export class MockExamFindingsSource implements ExamFindingsSource {
  private scenario: string;
  private readonly delay: number;
  private readonly acute = initialAcute();
  private readonly chronic = initialChronic();
  private calls = { lookup: 0, putAcute: 0, putChronic: 0 };

  constructor(scenario = 'happy', delay?: number) {
    this.scenario = scenario;
    this.delay = delay ?? (scenario === 'slow' ? 2000 : 250);
  }

  setScenario(scenario: string) {
    this.scenario = scenario;
  }

  getCallCounts() {
    return { ...this.calls };
  }

  async lookupExam(
    _access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls.lookup += 1;
    await pause(this.delay, signal);
    const fault = this.checkFault('read');
    if (fault) return fault;
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'invalid-payload' } };
    }
    if (!canManageExamFindings(scope.role)) {
      return fail(403, '3106', 'Không có quyền');
    }
    const trimmed = examId.trim();
    if (!trimmed) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc: exam_id');
    }
    if (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0) {
      return fail(400, '2003', 'exam_id phải là một giá trị số');
    }
    const meta = knownMockExams.find((item) => item.examId === trimmed);
    if (!meta) {
      return fail(404, '5008', `Không tìm thấy phiên khám: ${trimmed}`);
    }
    if (this.scenario === 'empty') {
      return ok({
        exam_id: meta.examId,
        record_type: meta.loaiBenhAn,
        clinical_findings: null,
      });
    }
    const found = meta.loaiBenhAn === 'CAP' ? this.acute.get(trimmed) : this.chronic.get(trimmed);
    return ok({
      exam_id: meta.examId,
      record_type: meta.loaiBenhAn,
      clinical_findings: found ? { ...found } : null,
    });
  }

  async upsertAcuteExamFindings(
    _access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    body: UpsertAcuteExamFindingsWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls.putAcute += 1;
    if (this.scenario === 'offline-before') {
      throw new ExamFindingsError('unsent');
    }
    await pause(this.delay, signal);
    const fault = this.checkFault('write');
    if (fault) return fault;
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: { exam_id: '' } } };
    }
    if (!canManageExamFindings(scope.role)) {
      return fail(403, '3106', 'Không có quyền');
    }
    const examId = typeof body.exam_id === 'string' ? body.exam_id.trim() : '';
    if (!examId) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc: exam_id');
    }
    if (!/^\d+$/.test(examId) || Number(examId) <= 0) {
      return fail(400, '2003', 'Tham số exam_id phải là giá trị số');
    }
    const meta = knownMockExams.find((item) => item.examId === examId);
    if (!meta) {
      return fail(404, '5008', `Không tìm thấy phiên khám: ${examId}`);
    }
    if (meta.loaiBenhAn !== 'CAP') {
      return fail(409, '4008', 'Phiên khám không phải là phiên khám cấp tính');
    }
    if (body.so_lan_non !== undefined && (!Number.isSafeInteger(body.so_lan_non) || body.so_lan_non < 0)) {
      return fail(400, '2003', validationMessage);
    }

    const prev = this.acute.get(examId) ?? { exam_id: examId, record_type: 'CAP' as const };
    const next: StoredAcuteWire = stripEmptyStrings({
      ...prev,
      exam_id: examId,
      record_type: 'CAP',
      ...(body.co_san_phu !== undefined ? { has_wheals: body.co_san_phu } : {}),
      ...(body.co_anh_san_phu !== undefined ? { has_wheal_photos: body.co_anh_san_phu } : {}),
      ...(body.trieu_chung_da_niem_mac !== undefined ? { trieu_chung_da_niem_mac: body.trieu_chung_da_niem_mac } : {}),
      ...(body.trieu_chung_da_ghi_ro !== undefined ? { skin_symptoms: body.trieu_chung_da_ghi_ro } : {}),
      ...(body.trieu_chung_ho_hap !== undefined ? { trieu_chung_ho_hap: body.trieu_chung_ho_hap } : {}),
      ...(body.trieu_chung_ho_hap_ghi_ro !== undefined ? { respiratory_symptoms: body.trieu_chung_ho_hap_ghi_ro } : {}),
      ...(body.trieu_chung_tuan_hoan !== undefined ? { trieu_chung_tuan_hoan: body.trieu_chung_tuan_hoan } : {}),
      ...(body.trieu_chung_tuan_hoan_ghi_ro !== undefined ? { cardiovascular_symptoms: body.trieu_chung_tuan_hoan_ghi_ro } : {}),
      ...(body.trieu_chung_tieu_hoa !== undefined ? { trieu_chung_tieu_hoa: body.trieu_chung_tieu_hoa } : {}),
      ...(body.trieu_chung_tieu_hoa_ghi_ro !== undefined ? { gastrointestinal_symptoms: body.trieu_chung_tieu_hoa_ghi_ro } : {}),
      ...(body.so_lan_non !== undefined ? { vomiting_count: body.so_lan_non } : {}),
      ...(body.trieu_chung_khac !== undefined ? { trieu_chung_khac: body.trieu_chung_khac } : {}),
      ...(body.trieu_chung_tieu_hoa === false ? { vomiting_count: undefined } : {}),
    });
    this.acute.set(examId, next);

    if (this.scenario === 'offline-after') {
      throw new ExamFindingsError('offline-after');
    }
    return ok({ ...next });
  }

  async upsertChronicExamFindings(
    _access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    body: UpsertChronicExamFindingsWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    this.calls.putChronic += 1;
    if (this.scenario === 'offline-before') {
      throw new ExamFindingsError('unsent');
    }
    await pause(this.delay, signal);
    const fault = this.checkFault('write');
    if (fault) return fault;
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: { exam_id: '' } } };
    }
    if (!canManageExamFindings(scope.role)) {
      return fail(403, '3106', 'Không có quyền');
    }
    const examId = typeof body.exam_id === 'string' ? body.exam_id.trim() : '';
    if (!examId) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc: exam_id');
    }
    if (!/^\d+$/.test(examId) || Number(examId) <= 0) {
      return fail(400, '2003', 'Tham số exam_id phải là giá trị số');
    }
    const meta = knownMockExams.find((item) => item.examId === examId);
    if (!meta) {
      return fail(404, '5008', `Không tìm thấy phiên khám: ${examId}`);
    }
    if (meta.loaiBenhAn !== 'MAN') {
      return fail(409, '4008', 'Phiên khám không phải là phiên khám mạn tính');
    }
    if (body.diem_aas7 !== undefined && (!Number.isSafeInteger(body.diem_aas7) || body.diem_aas7 < 0 || body.diem_aas7 > 105)) {
      return fail(400, '2003', validationMessage);
    }
    if (body.phu_vi_tri_khac === true && (!body.phu_vi_tri_khac_ghi_ro || !body.phu_vi_tri_khac_ghi_ro.trim())) {
      return fail(400, '2003', validationMessage);
    }

    const prev = this.chronic.get(examId) ?? { exam_id: examId, record_type: 'MAN' as const };
    const next: StoredChronicWire = stripEmptyStrings({
      ...prev,
      exam_id: examId,
      record_type: 'MAN',
      ...(body.hien_tai_co_san_phu !== undefined ? { currently_has_wheals: body.hien_tai_co_san_phu } : {}),
      ...(body.co_anh_san_phu !== undefined ? { co_anh_san_phu: body.co_anh_san_phu } : {}),
      ...(body.uu_the_ngau_nhien !== undefined ? { spontaneous_urticaria_predominant: body.uu_the_ngau_nhien } : {}),
      ...(body.thoi_gian_ton_tai_san_phu !== undefined ? { thoi_gian_ton_tai_san_phu: body.thoi_gian_ton_tai_san_phu } : {}),
      ...(body.trong_dot_co_phu_mach !== undefined ? { angioedema_during_episode: body.trong_dot_co_phu_mach } : {}),
      ...(body.hien_tai_co_phu_mach !== undefined ? { currently_has_angioedema: body.hien_tai_co_phu_mach } : {}),
      ...(body.co_anh_phu_mach !== undefined ? { co_anh_phu_mach: body.co_anh_phu_mach } : {}),
      ...(body.phu_vi_tri_mat !== undefined ? { eyelid_swelling: body.phu_vi_tri_mat } : {}),
      ...(body.phu_vi_tri_moi !== undefined ? { lip_swelling: body.phu_vi_tri_moi } : {}),
      ...(body.phu_vi_tri_luoi !== undefined ? { tongue_swelling: body.phu_vi_tri_luoi } : {}),
      ...(body.phu_vi_tri_thanh_quan !== undefined ? { laryngeal_swelling: body.phu_vi_tri_thanh_quan } : {}),
      ...(body.phu_vi_tri_ban_tay_chan !== undefined ? { phu_vi_tri_ban_tay_chan: body.phu_vi_tri_ban_tay_chan } : {}),
      ...(body.phu_vi_tri_bo_phan_sinh_duc !== undefined ? { genital_swelling: body.phu_vi_tri_bo_phan_sinh_duc } : {}),
      ...(body.phu_vi_tri_khac !== undefined ? { swelling_at_other_sites: body.phu_vi_tri_khac } : {}),
      ...(body.phu_vi_tri_khac_ghi_ro !== undefined ? { other_swelling_site_details: body.phu_vi_tri_khac_ghi_ro } : {}),
      ...(body.thoi_gian_ton_tai_phu_mach !== undefined ? { angioedema_duration_without_medication: body.thoi_gian_ton_tai_phu_mach } : {}),
      ...(body.diem_aas7 !== undefined ? { aas7_score: body.diem_aas7 } : {}),
      ...(body.chan_doan_tai_kham !== undefined ? { follow_up_diagnosis: body.chan_doan_tai_kham } : {}),
      ...(body.phu_vi_tri_khac === false ? { other_swelling_site_details: '' } : {}),
    });
    this.chronic.set(examId, next);

    if (this.scenario === 'offline-after') {
      throw new ExamFindingsError('offline-after');
    }
    return ok({ ...next });
  }

  private checkFault(op: 'read' | 'write'): Reply | undefined {
    const entry = faults[this.scenario];
    if (!entry) return undefined;
    if ((this.scenario === 'bad-request' || this.scenario === 'type-mismatch') && op === 'read') {
      return undefined;
    }
    return fail(entry[0], entry[1], entry[2]);
  }
}
