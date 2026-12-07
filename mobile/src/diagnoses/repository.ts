import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  DiagnosesError, isCsuSubtype, isDiagnosisRecordType, isDiseaseCourse, isPrimaryDiagnosis,
} from './contracts.ts';
import type {
  AcuteDiagnosis, ChronicDiagnosis, DecisionSupportResult, DiagnosesAccess, DiagnosesScope,
  DiagnosesSource, DiagnosisRecord, DiagnosisRecordType,
  UpsertAcuteDiagnosisWireBody, UpsertChronicDiagnosisWireBody,
} from './contracts.ts';

function normalizeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value.trim()) > 0) {
    return String(Number(value.trim()));
  }
  throw new DiagnosesError('data');
}

function optionalBool(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'boolean') return value;
  throw new DiagnosesError('data');
}

function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string') return value;
  throw new DiagnosesError('data');
}

function optionalInt(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  throw new DiagnosesError('data');
}

function checkReply(reply: Reply): unknown {
  if (!isObject(reply.body) || typeof reply.body.code !== 'string') {
    throw new DiagnosesError('data');
  }
  const code = reply.body.code;
  if (reply.status === 200 && code === '1000') {
    return reply.body.data;
  }
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    throw new DiagnosesError('expired', code);
  }
  if (reply.status === 403 || code === '3102' || code === '3106') {
    throw new DiagnosesError('forbidden', code);
  }
  if (reply.status === 404 || code === '2006' || code === '4001') {
    throw new DiagnosesError('missing', code);
  }
  if (reply.status === 409 || code === '4008') {
    throw new DiagnosesError('type-mismatch', code);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    throw new DiagnosesError('validation', code);
  }
  throw new DiagnosesError('server', code);
}

export function readDiagnosis(
  raw: unknown,
  expectedType: DiagnosisRecordType,
  cached = false,
): DiagnosisRecord {
  if (!isObject(raw)) throw new DiagnosesError('data');
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const wireType = (cached ? raw.loaiBenhAn : raw.record_type ?? raw.loai_benh_an);
  if (wireType !== undefined && wireType !== expectedType) {
    throw new DiagnosesError('data');
  }

  if (expectedType === 'CAP') {
    const out: AcuteDiagnosis = { recordId, loaiBenhAn: 'CAP' };
    const nhapVien = optionalBool((cached ? raw.nhapVien : raw.hospitalized ?? raw.nhap_vien));
    const cdSocPhanVe = optionalBool((cached ? raw.cdSocPhanVe : raw.diagnosed_anaphylactic_shock ?? raw.cd_soc_phan_ve));
    const cdPhanVe = optionalBool((cached ? raw.cdPhanVe : raw.diagnosed_anaphylaxis ?? raw.cd_phan_ve));
    const cdMayDayCapNang = optionalBool((cached ? raw.cdMayDayCapNang : raw.diagnosed_severe_acute_urticaria ?? raw.cd_may_day_cap_nang));
    const cdMayDayCapThongThuong = optionalBool((cached ? raw.cdMayDayCapThongThuong : raw.diagnosed_common_acute_urticaria ?? raw.cd_may_day_cap_thong_thuong));
    const tienSuBenhNenDa = optionalString((cached ? raw.tienSuBenhNenDa : raw.underlying_skin_disease_history ?? raw.tien_su_benh_nen_da));
    const tienSuBenhNenHoHap = optionalString((cached ? raw.tienSuBenhNenHoHap : raw.underlying_respiratory_disease_history ?? raw.tien_su_benh_nen_ho_hap));
    const tienSuBenhNenTuanHoan = optionalString((cached ? raw.tienSuBenhNenTuanHoan : raw.underlying_circulatory_disease_history ?? raw.tien_su_benh_nen_tuan_hoan));
    const tienSuBenhTimMachGhiRo = optionalString((cached ? raw.tienSuBenhTimMachGhiRo : raw.cardiovascular_history_details ?? raw.tien_su_benh_tim_mach_ghi_ro));
    const tienSuBenhTieuHoaManTinhGhiRo = optionalString(
      (cached ? raw.tienSuBenhTieuHoaManTinhGhiRo : raw.chronic_gastrointestinal_history_details ?? raw.tien_su_benh_tieu_hoa_man_tinh_ghi_ro),
    );
    const tienSuBenhNenTieuHoa = optionalString((cached ? raw.tienSuBenhNenTieuHoa : raw.underlying_gastrointestinal_disease_history ?? raw.tien_su_benh_nen_tieu_hoa));
    const nhomYeuToNghiNgo = optionalString((cached ? raw.nhomYeuToNghiNgo : raw.suspected_trigger_group ?? raw.nhom_yeu_to_nghi_ngo));
    const coNghiNgoDotNay = optionalBool((cached ? raw.coNghiNgoDotNay : raw.suspected_trigger_this_episode ?? raw.co_nghi_ngo_dot_nay));
    const tenYeuToNghiNgo = optionalString((cached ? raw.tenYeuToNghiNgo : raw.suspected_trigger_name ?? raw.ten_yeu_to_nghi_ngo));
    const loaiTienSu = optionalString((cached ? raw.loaiTienSu : raw.history_type ?? raw.loai_tien_su));
    const daTungPhanUngTruocDay = optionalBool((cached ? raw.daTungPhanUngTruocDay : raw.previous_reaction ?? raw.da_tung_phan_ung_truoc_day));
    const thoiGianTiepXucDenKhoiPhat = optionalString(
      (cached ? raw.thoiGianTiepXucDenKhoiPhat : raw.exposure_to_onset_duration ?? raw.thoi_gian_tiep_xuc_den_khoi_phat),
    );
    const thoiGianKeoDaiTb = optionalString((cached ? raw.thoiGianKeoDaiTb : raw.average_duration ?? raw.thoi_gian_keo_dai_tb));
    const dotGanNhatCach = optionalString((cached ? raw.dotGanNhatCach : raw.time_since_last_episode ?? raw.dot_gan_nhat_cach));
    const tienSuPhanVeGhiRo = optionalString((cached ? raw.tienSuPhanVeGhiRo : raw.anaphylaxis_history_details ?? raw.tien_su_phan_ve_ghi_ro));
    const tienSuDiUngGhiRo = optionalString((cached ? raw.tienSuDiUngGhiRo : raw.allergy_history_details ?? raw.tien_su_di_ung_ghi_ro));
    const daDieuTriBenhDotNay = optionalBool((cached ? raw.daDieuTriBenhDotNay : raw.treated_for_current_episode ?? raw.da_dieu_tri_benh_dot_nay));
    const tuoiLanDauBiBenh = optionalInt((cached ? raw.tuoiLanDauBiBenh : raw.age_at_first_onset ?? raw.tuoi_lan_dau_bi_benh));
    const soLanMayDayCapTruoc = optionalInt((cached ? raw.soLanMayDayCapTruoc : raw.previous_acute_urticaria_episode_count ?? raw.so_lan_may_day_cap_truoc));
    const benhPhu = optionalString((cached ? raw.benhPhu : raw.comorbid_conditions ?? raw.benh_phu));

    if (nhapVien !== undefined) out.nhapVien = nhapVien;
    if (cdSocPhanVe !== undefined) out.cdSocPhanVe = cdSocPhanVe;
    if (cdPhanVe !== undefined) out.cdPhanVe = cdPhanVe;
    if (cdMayDayCapNang !== undefined) out.cdMayDayCapNang = cdMayDayCapNang;
    if (cdMayDayCapThongThuong !== undefined) out.cdMayDayCapThongThuong = cdMayDayCapThongThuong;
    if (tienSuBenhNenDa !== undefined) out.tienSuBenhNenDa = tienSuBenhNenDa;
    if (tienSuBenhNenHoHap !== undefined) out.tienSuBenhNenHoHap = tienSuBenhNenHoHap;
    if (tienSuBenhNenTuanHoan !== undefined) out.tienSuBenhNenTuanHoan = tienSuBenhNenTuanHoan;
    if (tienSuBenhTimMachGhiRo !== undefined) out.tienSuBenhTimMachGhiRo = tienSuBenhTimMachGhiRo;
    if (tienSuBenhTieuHoaManTinhGhiRo !== undefined) out.tienSuBenhTieuHoaManTinhGhiRo = tienSuBenhTieuHoaManTinhGhiRo;
    if (tienSuBenhNenTieuHoa !== undefined) out.tienSuBenhNenTieuHoa = tienSuBenhNenTieuHoa;
    if (nhomYeuToNghiNgo !== undefined) out.nhomYeuToNghiNgo = nhomYeuToNghiNgo;
    if (coNghiNgoDotNay !== undefined) out.coNghiNgoDotNay = coNghiNgoDotNay;
    if (tenYeuToNghiNgo !== undefined) out.tenYeuToNghiNgo = tenYeuToNghiNgo;
    if (loaiTienSu !== undefined) out.loaiTienSu = loaiTienSu;
    if (daTungPhanUngTruocDay !== undefined) out.daTungPhanUngTruocDay = daTungPhanUngTruocDay;
    if (thoiGianTiepXucDenKhoiPhat !== undefined) out.thoiGianTiepXucDenKhoiPhat = thoiGianTiepXucDenKhoiPhat;
    if (thoiGianKeoDaiTb !== undefined) out.thoiGianKeoDaiTb = thoiGianKeoDaiTb;
    if (dotGanNhatCach !== undefined) out.dotGanNhatCach = dotGanNhatCach;
    if (tienSuPhanVeGhiRo !== undefined) out.tienSuPhanVeGhiRo = tienSuPhanVeGhiRo;
    if (tienSuDiUngGhiRo !== undefined) out.tienSuDiUngGhiRo = tienSuDiUngGhiRo;
    if (daDieuTriBenhDotNay !== undefined) out.daDieuTriBenhDotNay = daDieuTriBenhDotNay;
    if (tuoiLanDauBiBenh !== undefined) out.tuoiLanDauBiBenh = tuoiLanDauBiBenh;
    if (soLanMayDayCapTruoc !== undefined) out.soLanMayDayCapTruoc = soLanMayDayCapTruoc;
    if (benhPhu !== undefined) out.benhPhu = benhPhu;
    return out;
  }

  const out: ChronicDiagnosis = { recordId, loaiBenhAn: 'MAN' };
  const chanDoanChinh = optionalString((cached ? raw.chanDoanChinh : raw.primary_diagnosis ?? raw.chan_doan_chinh));
  if (chanDoanChinh !== undefined) {
    if (!isPrimaryDiagnosis(chanDoanChinh)) throw new DiagnosesError('data');
    out.chanDoanChinh = chanDoanChinh;
  }
  const phanNhomCsu = optionalString((cached ? raw.phanNhomCsu : raw.csu_subtype ?? raw.phan_nhom_csu));
  if (phanNhomCsu !== undefined) {
    if (!isCsuSubtype(phanNhomCsu)) throw new DiagnosesError('data');
    out.phanNhomCsu = phanNhomCsu;
  }
  const chungDaVeNoi = optionalBool((cached ? raw.chungDaVeNoi : raw.dermographism ?? raw.chung_da_ve_noi));
  const mayDayCholinergic = optionalBool((cached ? raw.mayDayCholinergic : raw.cholinergic_urticaria ?? raw.may_day_cholinergic));
  const mayDayDoLanh = optionalBool((cached ? raw.mayDayDoLanh : raw.cold_urticaria ?? raw.may_day_do_lanh));
  const mayDayDoNong = optionalBool(raw[cached ? 'mayDayDoNong' : 'may_day_do_nong']);
  const mayDayAdrenergic = optionalBool((cached ? raw.mayDayAdrenergic : raw.adrenergic_urticaria ?? raw.may_day_adrenergic));
  const mayDayDoNuoc = optionalBool((cached ? raw.mayDayDoNuoc : raw.aquagenic_urticaria ?? raw.may_day_do_nuoc));
  const mayDayDoAnhSang = optionalBool((cached ? raw.mayDayDoAnhSang : raw.solar_urticaria ?? raw.may_day_do_anh_sang));
  const mayDayCamUngKhac = optionalBool((cached ? raw.mayDayCamUngKhac : raw.other_inducible_urticaria ?? raw.may_day_cam_ung_khac));
  const mayDayCamUngKhacGhiRo = optionalString((cached ? raw.mayDayCamUngKhacGhiRo : raw.other_inducible_urticaria_details ?? raw.may_day_cam_ung_khac_ghi_ro));
  const bieuHienQuaTrinhBenh = optionalString((cached ? raw.bieuHienQuaTrinhBenh : raw.disease_course_manifestation ?? raw.bieu_hien_qua_trinh_benh));
  if (bieuHienQuaTrinhBenh !== undefined) {
    if (!isDiseaseCourse(bieuHienQuaTrinhBenh)) throw new DiagnosesError('data');
    out.bieuHienQuaTrinhBenh = bieuHienQuaTrinhBenh;
  }

  if (chungDaVeNoi !== undefined) out.chungDaVeNoi = chungDaVeNoi;
  if (mayDayCholinergic !== undefined) out.mayDayCholinergic = mayDayCholinergic;
  if (mayDayDoLanh !== undefined) out.mayDayDoLanh = mayDayDoLanh;
  if (mayDayDoNong !== undefined) out.mayDayDoNong = mayDayDoNong;
  if (mayDayAdrenergic !== undefined) out.mayDayAdrenergic = mayDayAdrenergic;
  if (mayDayDoNuoc !== undefined) out.mayDayDoNuoc = mayDayDoNuoc;
  if (mayDayDoAnhSang !== undefined) out.mayDayDoAnhSang = mayDayDoAnhSang;
  if (mayDayCamUngKhac !== undefined) out.mayDayCamUngKhac = mayDayCamUngKhac;
  if (mayDayCamUngKhacGhiRo !== undefined) out.mayDayCamUngKhacGhiRo = mayDayCamUngKhacGhiRo;
  return out;
}

export type LoadedRecordDiagnosis = {
  recordId: string;
  loaiBenhAn: DiagnosisRecordType;
  diagnosis?: DiagnosisRecord;
};

export class DiagnosesRepository {
  private readonly source: DiagnosesSource;

  constructor(source: DiagnosesSource) {
    this.source = source;
  }

  async loadRecordDiagnosis(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<LoadedRecordDiagnosis> {
    const reply = await this.source.getRecordDetail(access, scope, recordId, signal);
    const data = checkReply(reply);
    if (!isObject(data)) throw new DiagnosesError('data');
    const record = isObject(data.record) ? data.record : data;
    const resolvedId = normalizeId(record.record_id);
    const loaiBenhAn = record.record_type ?? record.loai_benh_an;
    if (!isDiagnosisRecordType(loaiBenhAn)) throw new DiagnosesError('data');

    let diagnosis: DiagnosisRecord | undefined;
    if (data.diagnosis !== undefined && data.diagnosis !== null) {
      diagnosis = readDiagnosis(data.diagnosis, loaiBenhAn, false);
    }
    return { recordId: resolvedId, loaiBenhAn, ...(diagnosis ? { diagnosis } : {}) };
  }

  async saveAcuteDiagnosis(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    body: UpsertAcuteDiagnosisWireBody,
    signal: AbortSignal,
  ): Promise<AcuteDiagnosis> {
    const reply = await this.source.upsertAcuteDiagnosis(access, scope, body, signal);
    const data = checkReply(reply);
    return readDiagnosis(data, 'CAP', false) as AcuteDiagnosis;
  }

  async saveChronicDiagnosis(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    body: UpsertChronicDiagnosisWireBody,
    signal: AbortSignal,
  ): Promise<ChronicDiagnosis> {
    const reply = await this.source.upsertChronicDiagnosis(access, scope, body, signal);
    const data = checkReply(reply);
    return readDiagnosis(data, 'MAN', false) as ChronicDiagnosis;
  }

  async loadDecisionSupport(
    access: DiagnosesAccess,
    scope: DiagnosesScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<DecisionSupportResult> {
    const reply = await this.source.getDecisionSupport(access, scope, examId, signal);
    const data = checkReply(reply);
    if (!isObject(data) || typeof data.exam_id !== 'string' || typeof data.status !== 'string' ||
        typeof data.phan_nhom_csu !== 'string') {
      throw new DiagnosesError('data');
    }
    return {
      examId: data.exam_id,
      status: data.status,
      phanNhomCsu: data.phan_nhom_csu,
    };
  }
}
