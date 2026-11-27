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
  loai_benh_an: 'CAP';
  co_san_phu?: boolean;
  co_anh_san_phu?: boolean;
  trieu_chung_da_niem_mac?: boolean;
  trieu_chung_da_ghi_ro?: string;
  trieu_chung_ho_hap?: boolean;
  trieu_chung_ho_hap_ghi_ro?: string;
  trieu_chung_tuan_hoan?: boolean;
  trieu_chung_tuan_hoan_ghi_ro?: string;
  trieu_chung_tieu_hoa?: boolean;
  trieu_chung_tieu_hoa_ghi_ro?: string;
  so_lan_non?: number;
  trieu_chung_khac?: string;
};

type StoredChronicWire = {
  exam_id: string;
  loai_benh_an: 'MAN';
  hien_tai_co_san_phu?: boolean;
  co_anh_san_phu?: boolean;
  uu_the_ngau_nhien?: boolean;
  thoi_gian_ton_tai_san_phu?: string;
  trong_dot_co_phu_mach?: boolean;
  hien_tai_co_phu_mach?: boolean;
  co_anh_phu_mach?: boolean;
  phu_vi_tri_mat?: boolean;
  phu_vi_tri_moi?: boolean;
  phu_vi_tri_luoi?: boolean;
  phu_vi_tri_thanh_quan?: boolean;
  phu_vi_tri_ban_tay_chan?: boolean;
  phu_vi_tri_bo_phan_sinh_duc?: boolean;
  phu_vi_tri_khac?: boolean;
  phu_vi_tri_khac_ghi_ro?: string;
  thoi_gian_ton_tai_phu_mach?: string;
  diem_aas7?: number;
  chan_doan_tai_kham?: string;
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
      loai_benh_an: 'CAP',
      co_san_phu: false,
    }],
    ['84', {
      exam_id: '84',
      loai_benh_an: 'CAP',
      co_san_phu: true,
      co_anh_san_phu: false,
      trieu_chung_da_niem_mac: true,
      trieu_chung_da_ghi_ro: 'Sẩn phù lan rộng vùng thân mình',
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
      loai_benh_an: 'MAN',
      hien_tai_co_san_phu: true,
      co_anh_san_phu: false,
      uu_the_ngau_nhien: true,
      thoi_gian_ton_tai_san_phu: '6-12 giờ',
      trong_dot_co_phu_mach: false,
      hien_tai_co_phu_mach: false,
    }],
    ['82', {
      exam_id: '82',
      loai_benh_an: 'MAN',
      hien_tai_co_san_phu: false,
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
        loai_benh_an: meta.loaiBenhAn,
        findings: null,
      });
    }
    const found = meta.loaiBenhAn === 'CAP' ? this.acute.get(trimmed) : this.chronic.get(trimmed);
    return ok({
      exam_id: meta.examId,
      loai_benh_an: meta.loaiBenhAn,
      findings: found ? { ...found } : null,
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

    const prev = this.acute.get(examId) ?? { exam_id: examId, loai_benh_an: 'CAP' as const };
    const next: StoredAcuteWire = stripEmptyStrings({
      ...prev,
      ...body,
      exam_id: examId,
      loai_benh_an: 'CAP',
      ...(body.trieu_chung_tieu_hoa === false ? { so_lan_non: undefined } : {}),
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

    const prev = this.chronic.get(examId) ?? { exam_id: examId, loai_benh_an: 'MAN' as const };
    const next: StoredChronicWire = stripEmptyStrings({
      ...prev,
      ...body,
      exam_id: examId,
      loai_benh_an: 'MAN',
      ...(body.phu_vi_tri_khac === false ? { phu_vi_tri_khac_ghi_ro: '' } : {}),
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
