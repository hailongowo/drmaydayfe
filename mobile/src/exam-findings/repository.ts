import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  buildAcuteFindingsBody, buildChronicFindingsBody, ExamFindingsError, isExamSubtype,
  normalizeExamIdInput, normalizeId,
} from './contracts.ts';
import type {
  AcuteExamFindings, AcuteExamFindingsInput, ChronicExamFindings, ChronicExamFindingsInput,
  ExamFindingsAccess, ExamFindingsRecord, ExamFindingsScope, ExamFindingsSource, ExamSubtype,
} from './contracts.ts';

function optionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') throw new ExamFindingsError('data');
  return value;
}

function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new ExamFindingsError('data');
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function optionalNonNegativeInt(value: unknown, max?: number): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ExamFindingsError('data');
  }
  if (max !== undefined && value > max) {
    throw new ExamFindingsError('data');
  }
  return value;
}

export function readAcuteFindings(raw: unknown, cached = false): AcuteExamFindings {
  if (!isObject(raw)) throw new ExamFindingsError('data');
  const examId = normalizeId(cached ? raw.examId : raw.exam_id);
  const subtype = cached ? raw.loaiBenhAn : raw.record_type ?? raw.loai_benh_an;
  if (subtype !== undefined && subtype !== 'CAP') {
    throw new ExamFindingsError('data');
  }

  const coSanPhu = optionalBoolean(cached ? raw.coSanPhu : raw.has_wheals ?? raw.co_san_phu);
  const coAnhSanPhu = optionalBoolean(cached ? raw.coAnhSanPhu : raw.has_wheal_photos ?? raw.co_anh_san_phu);
  const trieuChungDaNiemMac = optionalBoolean(cached ? raw.trieuChungDaNiemMac : raw.trieu_chung_da_niem_mac);
  const trieuChungDaGhiRo = optionalString(cached ? raw.trieuChungDaGhiRo : raw.skin_symptoms ?? raw.trieu_chung_da_ghi_ro);
  const trieuChungHoHap = optionalBoolean(cached ? raw.trieuChungHoHap : raw.trieu_chung_ho_hap);
  const trieuChungHoHapGhiRo = optionalString(cached ? raw.trieuChungHoHapGhiRo : raw.respiratory_symptoms ?? raw.trieu_chung_ho_hap_ghi_ro);
  const trieuChungTuanHoan = optionalBoolean(cached ? raw.trieuChungTuanHoan : raw.trieu_chung_tuan_hoan);
  const trieuChungTuanHoanGhiRo = optionalString(cached ? raw.trieuChungTuanHoanGhiRo : raw.cardiovascular_symptoms ?? raw.trieu_chung_tuan_hoan_ghi_ro);
  const trieuChungTieuHoa = optionalBoolean(cached ? raw.trieuChungTieuHoa : raw.trieu_chung_tieu_hoa);
  const trieuChungTieuHoaGhiRo = optionalString(cached ? raw.trieuChungTieuHoaGhiRo : raw.gastrointestinal_symptoms ?? raw.trieu_chung_tieu_hoa_ghi_ro);
  const soLanNon = optionalNonNegativeInt(cached ? raw.soLanNon : raw.vomiting_count ?? raw.so_lan_non);
  const trieuChungKhac = optionalString(cached ? raw.trieuChungKhac : raw.trieu_chung_khac);

  return {
    examId,
    loaiBenhAn: 'CAP',
    ...(coSanPhu !== undefined ? { coSanPhu } : {}),
    ...(coAnhSanPhu !== undefined ? { coAnhSanPhu } : {}),
    ...(trieuChungDaNiemMac !== undefined ? { trieuChungDaNiemMac } : {}),
    ...(trieuChungDaGhiRo !== undefined ? { trieuChungDaGhiRo } : {}),
    ...(trieuChungHoHap !== undefined ? { trieuChungHoHap } : {}),
    ...(trieuChungHoHapGhiRo !== undefined ? { trieuChungHoHapGhiRo } : {}),
    ...(trieuChungTuanHoan !== undefined ? { trieuChungTuanHoan } : {}),
    ...(trieuChungTuanHoanGhiRo !== undefined ? { trieuChungTuanHoanGhiRo } : {}),
    ...(trieuChungTieuHoa !== undefined ? { trieuChungTieuHoa } : {}),
    ...(trieuChungTieuHoaGhiRo !== undefined ? { trieuChungTieuHoaGhiRo } : {}),
    ...(soLanNon !== undefined ? { soLanNon } : {}),
    ...(trieuChungKhac !== undefined ? { trieuChungKhac } : {}),
  };
}

export function readChronicFindings(raw: unknown, cached = false): ChronicExamFindings {
  if (!isObject(raw)) throw new ExamFindingsError('data');
  const examId = normalizeId(cached ? raw.examId : raw.exam_id);
  const subtype = cached ? raw.loaiBenhAn : raw.record_type ?? raw.loai_benh_an;
  if (subtype !== undefined && subtype !== 'MAN') {
    throw new ExamFindingsError('data');
  }

  const hienTaiCoSanPhu = optionalBoolean(cached ? raw.hienTaiCoSanPhu : raw.currently_has_wheals ?? raw.hien_tai_co_san_phu);
  const coAnhSanPhu = optionalBoolean(cached ? raw.coAnhSanPhu : raw.co_anh_san_phu);
  const uuTheNgauNhien = optionalBoolean(cached ? raw.uuTheNgauNhien : raw.spontaneous_urticaria_predominant ?? raw.uu_the_ngau_nhien);
  const thoiGianTonTaiSanPhu = optionalString(cached ? raw.thoiGianTonTaiSanPhu : raw.thoi_gian_ton_tai_san_phu);
  const trongDotCoPhuMach = optionalBoolean(cached ? raw.trongDotCoPhuMach : raw.angioedema_during_episode ?? raw.trong_dot_co_phu_mach);
  const hienTaiCoPhuMach = optionalBoolean(cached ? raw.hienTaiCoPhuMach : raw.currently_has_angioedema ?? raw.hien_tai_co_phu_mach);
  const coAnhPhuMach = optionalBoolean(cached ? raw.coAnhPhuMach : raw.co_anh_phu_mach);
  const phuViTriMat = optionalBoolean(cached ? raw.phuViTriMat : raw.eyelid_swelling ?? raw.phu_vi_tri_mat);
  const phuViTriMoi = optionalBoolean(cached ? raw.phuViTriMoi : raw.lip_swelling ?? raw.phu_vi_tri_moi);
  const phuViTriLuoi = optionalBoolean(cached ? raw.phuViTriLuoi : raw.tongue_swelling ?? raw.phu_vi_tri_luoi);
  const phuViTriThanhQuan = optionalBoolean(cached ? raw.phuViTriThanhQuan : raw.laryngeal_swelling ?? raw.phu_vi_tri_thanh_quan);
  const phuViTriBanTayChan = optionalBoolean(cached ? raw.phuViTriBanTayChan : raw.phu_vi_tri_ban_tay_chan);
  const phuViTriBoPhanSinhDuc = optionalBoolean(cached ? raw.phuViTriBoPhanSinhDuc : raw.genital_swelling ?? raw.phu_vi_tri_bo_phan_sinh_duc);
  const phuViTriKhac = optionalBoolean(cached ? raw.phuViTriKhac : raw.swelling_at_other_sites ?? raw.phu_vi_tri_khac);
  const phuViTriKhacGhiRo = optionalString(cached ? raw.phuViTriKhacGhiRo : raw.other_swelling_site_details ?? raw.phu_vi_tri_khac_ghi_ro);
  const thoiGianTonTaiPhuMach = optionalString(cached ? raw.thoiGianTonTaiPhuMach : raw.angioedema_duration_without_medication ?? raw.thoi_gian_ton_tai_phu_mach);
  const diemAas7 = optionalNonNegativeInt(cached ? raw.diemAas7 : raw.aas7_score ?? raw.diem_aas7, 105);
  const chanDoanTaiKham = optionalString(cached ? raw.chanDoanTaiKham : raw.follow_up_diagnosis ?? raw.chan_doan_tai_kham);

  return {
    examId,
    loaiBenhAn: 'MAN',
    ...(hienTaiCoSanPhu !== undefined ? { hienTaiCoSanPhu } : {}),
    ...(coAnhSanPhu !== undefined ? { coAnhSanPhu } : {}),
    ...(uuTheNgauNhien !== undefined ? { uuTheNgauNhien } : {}),
    ...(thoiGianTonTaiSanPhu !== undefined ? { thoiGianTonTaiSanPhu } : {}),
    ...(trongDotCoPhuMach !== undefined ? { trongDotCoPhuMach } : {}),
    ...(hienTaiCoPhuMach !== undefined ? { hienTaiCoPhuMach } : {}),
    ...(coAnhPhuMach !== undefined ? { coAnhPhuMach } : {}),
    ...(phuViTriMat !== undefined ? { phuViTriMat } : {}),
    ...(phuViTriMoi !== undefined ? { phuViTriMoi } : {}),
    ...(phuViTriLuoi !== undefined ? { phuViTriLuoi } : {}),
    ...(phuViTriThanhQuan !== undefined ? { phuViTriThanhQuan } : {}),
    ...(phuViTriBanTayChan !== undefined ? { phuViTriBanTayChan } : {}),
    ...(phuViTriBoPhanSinhDuc !== undefined ? { phuViTriBoPhanSinhDuc } : {}),
    ...(phuViTriKhac !== undefined ? { phuViTriKhac } : {}),
    ...(phuViTriKhacGhiRo !== undefined ? { phuViTriKhacGhiRo } : {}),
    ...(thoiGianTonTaiPhuMach !== undefined ? { thoiGianTonTaiPhuMach } : {}),
    ...(diemAas7 !== undefined ? { diemAas7 } : {}),
    ...(chanDoanTaiKham !== undefined ? { chanDoanTaiKham } : {}),
  };
}

export function readExamFindings(raw: unknown, subtype: ExamSubtype, cached = false): ExamFindingsRecord {
  return subtype === 'CAP' ? readAcuteFindings(raw, cached) : readChronicFindings(raw, cached);
}

function readReplyError(reply: Reply): ExamFindingsError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (
    reply.status === 401
    || code === '1002' || code === '1007' || code === '1008'
    || code === '3001' || code === '3002' || code === '3003'
  ) {
    return new ExamFindingsError('expired', code);
  }
  if (reply.status === 403 || code === '1003' || code === '3102' || code === '3106') {
    return new ExamFindingsError('forbidden', code);
  }
  if (reply.status === 404 || code === '1004' || code === '2006' || code === '5008') {
    return new ExamFindingsError('missing', code);
  }
  if (reply.status === 409 || code === '1005' || code === '4008') {
    return new ExamFindingsError('type-mismatch', code);
  }
  if (
    reply.status === 400
    || code === '1001' || code === '1009' || code === '1010'
    || code === '2001' || code === '2002' || code === '2003'
  ) {
    return new ExamFindingsError('validation', code);
  }
  if (
    reply.status >= 500
    || code === '1006' || code === '1011' || code === '1012'
    || code === '9999'
  ) {
    return new ExamFindingsError('server', code);
  }
  return new ExamFindingsError('data', code);
}

export type ExamLookupResult = {
  examId: string;
  loaiBenhAn: ExamSubtype;
  findings: ExamFindingsRecord | null;
};

export class ExamFindingsRepository {
  private readonly source: ExamFindingsSource;

  constructor(source: ExamFindingsSource) {
    this.source = source;
  }

  get supportsLookup(): boolean {
    return typeof this.source.lookupExam === 'function';
  }

  async lookupExam(
    access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<ExamLookupResult | undefined> {
    if (!this.source.lookupExam) return undefined;
    const normalizedExamId = normalizeExamIdInput(examId);
    const reply = await this.source.lookupExam(access, scope, normalizedExamId, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    const data = reply.body.data;
    if (!isObject(data)) {
      throw new ExamFindingsError('data');
    }
    const id = normalizeId(data.exam_id);
    const subtype = data.record_type ?? data.loai_benh_an;
    if (!isExamSubtype(subtype)) throw new ExamFindingsError('data');
    const readback = data.clinical_findings ?? data.findings;
    const findings = readback == null
      ? null
      : readExamFindings({ ...(isObject(readback) ? readback : {}), exam_id: id, record_type: subtype }, subtype, false);
    return { examId: id, loaiBenhAn: subtype, findings };
  }

  async upsertAcute(
    access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    input: AcuteExamFindingsInput,
    signal: AbortSignal,
  ): Promise<AcuteExamFindings> {
    const body = buildAcuteFindingsBody(input);
    const reply = await this.source.upsertAcuteExamFindings(access, scope, body, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    return readAcuteFindings(reply.body.data, false);
  }

  async upsertChronic(
    access: ExamFindingsAccess,
    scope: ExamFindingsScope,
    input: ChronicExamFindingsInput,
    signal: AbortSignal,
  ): Promise<ChronicExamFindings> {
    const body = buildChronicFindingsBody(input);
    const reply = await this.source.upsertChronicExamFindings(access, scope, body, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    return readChronicFindings(reply.body.data, false);
  }
}
