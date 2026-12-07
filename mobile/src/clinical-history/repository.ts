import { isObject } from '../auth/contracts.ts';
import { allergyFields, fromClinicalWire, infectionFields, previousEpisodeFields } from './wire.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  buildAllergyContextBody, buildFamilyHistoryBody, buildInfectionStatusBody,
  buildPreviousEpisodesBody, buildSelfHistoryBody, canEditClinicalHistory, canViewClinicalHistory,
  ClinicalHistoryError, isAllergyHistoryType, isEpisodeCourseType, isEpisodeManifestationType,
  isFamilyHistory, isMedicationAdherence, isMedicationResponse, isRecordType, isTriState,
  normalizeId, parseSafeIntId,
} from './contracts.ts';
import type {
  AllergyContext, AllergyContextInput, ClinicalHistoryAccess, ClinicalHistoryBundle,
  ClinicalHistoryScope, ClinicalHistorySource, FamilyHistoryGroup, FamilyHistoryInput,
  InfectionStatus, InfectionStatusInput, PreviousEpisodes, PreviousEpisodesInput,
  PriorMedicationRow, SelfHistory, SelfHistoryInput,
} from './contracts.ts';

function mapHttpError(reply: Reply): ClinicalHistoryError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    return new ClinicalHistoryError('expired', code);
  }
  if (reply.status === 403 || code === '3102' || code === '3103' || code === '3106') {
    return new ClinicalHistoryError('forbidden', code);
  }
  if (reply.status === 409 || code === '4008') {
    return new ClinicalHistoryError('type-mismatch', code);
  }
  if (reply.status === 404 || code === '2006' || code === '4001') {
    return new ClinicalHistoryError('missing', code);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    return new ClinicalHistoryError('validation', code);
  }
  return new ClinicalHistoryError('server', code);
}

function envelope(reply: Reply, allowCreated = false) {
  const ok200 = reply.status === 200;
  const ok201 = allowCreated && reply.status === 201;
  if (!ok200 && !ok201) throw mapHttpError(reply);
  if (!isObject(reply.body)) throw new ClinicalHistoryError('data');
  const expectedCode = ok201 ? '1001' : '1000';
  if (reply.body.code !== expectedCode) throw new ClinicalHistoryError('data');
  return { body: reply.body, created: ok201 };
}

function optString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new ClinicalHistoryError('data');
  return value;
}

function optNumber(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new ClinicalHistoryError('data');
  return value;
}

function optBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') throw new ClinicalHistoryError('data');
  return value;
}

function optId(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  return normalizeId(value);
}

export function readSelfHistory(raw: unknown, cached = false): SelfHistory {
  if (!isObject(raw)) throw new ClinicalHistoryError('data');
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const maTienSuBanThan = optId((cached ? raw.maTienSuBanThan : raw.personal_history_id ?? raw.ma_tien_su_ban_than));
  const tienSuCoDia = optString((cached ? raw.tienSuCoDia : raw.atopic_history ?? raw.tien_su_co_dia));
  if (tienSuCoDia !== undefined && !isTriState(tienSuCoDia)) throw new ClinicalHistoryError('data');
  const tienSuDiUng = optString((cached ? raw.tienSuDiUng : raw.allergy_history ?? raw.tien_su_di_ung));
  if (tienSuDiUng !== undefined && !isTriState(tienSuDiUng)) throw new ClinicalHistoryError('data');

  const coDiaViemDaCoDia = optBoolean((cached ? raw.coDiaViemDaCoDia : raw.atopic_dermatitis ?? raw.co_dia_viem_da_co_dia));
  const coDiaHen = optBoolean((cached ? raw.coDiaHen : raw.asthma ?? raw.co_dia_hen));
  const coDiaViemMuiDiUng = optBoolean((cached ? raw.coDiaViemMuiDiUng : raw.allergic_rhinitis ?? raw.co_dia_viem_mui_di_ung));
  const coDiaKhac = optBoolean((cached ? raw.coDiaKhac : raw.other_atopic_condition ?? raw.co_dia_khac));
  const coDiaKhacGhiRo = optString((cached ? raw.coDiaKhacGhiRo : raw.other_atopic_condition_details ?? raw.co_dia_khac_ghi_ro));

  const tienSuTuyenGiap = optBoolean((cached ? raw.tienSuTuyenGiap : raw.thyroid_disease_history ?? raw.tien_su_tuyen_giap));
  const tienSuTuyenGiapGhiRo = optString((cached ? raw.tienSuTuyenGiapGhiRo : raw.thyroid_disease_details ?? raw.tien_su_tuyen_giap_ghi_ro));
  const tienSuTuMien = optBoolean((cached ? raw.tienSuTuMien : raw.autoimmune_disease_history ?? raw.tien_su_tu_mien));
  const tienSuTuMienGhiRo = optString((cached ? raw.tienSuTuMienGhiRo : raw.autoimmune_disease_details ?? raw.tien_su_tu_mien_ghi_ro));

  const diUngThuoc = optBoolean((cached ? raw.diUngThuoc : raw.drug_allergy ?? raw.di_ung_thuoc));
  const diUngThuocGhiRo = optString((cached ? raw.diUngThuocGhiRo : raw.drug_allergy_details ?? raw.di_ung_thuoc_ghi_ro));
  const diUngThucAn = optBoolean((cached ? raw.diUngThucAn : raw.food_allergy ?? raw.di_ung_thuc_an));
  const diUngThucAnGhiRo = optString((cached ? raw.diUngThucAnGhiRo : raw.food_allergy_details ?? raw.di_ung_thuc_an_ghi_ro));
  const diUngDiNguyenKhac = optBoolean((cached ? raw.diUngDiNguyenKhac : raw.other_allergen_allergy ?? raw.di_ung_di_nguyen_khac));
  const diUngDiNguyenKhacGhiRo = optString((cached ? raw.diUngDiNguyenKhacGhiRo : raw.other_allergen_allergy_details ?? raw.di_ung_di_nguyen_khac_ghi_ro));

  const tienSuPhanVe = optBoolean((cached ? raw.tienSuPhanVe : raw.anaphylaxis_history ?? raw.tien_su_phan_ve));
  const tienSuPhanVeGhiRo = optString((cached ? raw.tienSuPhanVeGhiRo : raw.anaphylaxis_history_details ?? raw.tien_su_phan_ve_ghi_ro));
  const tienSuViemNhiemMan = optBoolean((cached ? raw.tienSuViemNhiemMan : raw.chronic_infection_history ?? raw.tien_su_viem_nhiem_man));
  const tienSuViemNhiemManGhiRo = optString((cached ? raw.tienSuViemNhiemManGhiRo : raw.chronic_infection_history_details ?? raw.tien_su_viem_nhiem_man_ghi_ro));
  const tienSuBenhKhac = optBoolean((cached ? raw.tienSuBenhKhac : raw.other_disease_history ?? raw.tien_su_benh_khac));
  const tienSuBenhKhacGhiRo = optString((cached ? raw.tienSuBenhKhacGhiRo : raw.other_disease_history_details ?? raw.tien_su_benh_khac_ghi_ro));

  return {
    recordId,
    ...(maTienSuBanThan !== undefined && { maTienSuBanThan }),
    ...(tienSuCoDia !== undefined && { tienSuCoDia }),
    ...(coDiaViemDaCoDia !== undefined && { coDiaViemDaCoDia }),
    ...(coDiaHen !== undefined && { coDiaHen }),
    ...(coDiaViemMuiDiUng !== undefined && { coDiaViemMuiDiUng }),
    ...(coDiaKhac !== undefined && { coDiaKhac }),
    ...(coDiaKhacGhiRo !== undefined && { coDiaKhacGhiRo }),
    ...(tienSuTuyenGiap !== undefined && { tienSuTuyenGiap }),
    ...(tienSuTuyenGiapGhiRo !== undefined && { tienSuTuyenGiapGhiRo }),
    ...(tienSuTuMien !== undefined && { tienSuTuMien }),
    ...(tienSuTuMienGhiRo !== undefined && { tienSuTuMienGhiRo }),
    ...(tienSuDiUng !== undefined && { tienSuDiUng }),
    ...(diUngThuoc !== undefined && { diUngThuoc }),
    ...(diUngThuocGhiRo !== undefined && { diUngThuocGhiRo }),
    ...(diUngThucAn !== undefined && { diUngThucAn }),
    ...(diUngThucAnGhiRo !== undefined && { diUngThucAnGhiRo }),
    ...(diUngDiNguyenKhac !== undefined && { diUngDiNguyenKhac }),
    ...(diUngDiNguyenKhacGhiRo !== undefined && { diUngDiNguyenKhacGhiRo }),
    ...(tienSuPhanVe !== undefined && { tienSuPhanVe }),
    ...(tienSuPhanVeGhiRo !== undefined && { tienSuPhanVeGhiRo }),
    ...(tienSuViemNhiemMan !== undefined && { tienSuViemNhiemMan }),
    ...(tienSuViemNhiemManGhiRo !== undefined && { tienSuViemNhiemManGhiRo }),
    ...(tienSuBenhKhac !== undefined && { tienSuBenhKhac }),
    ...(tienSuBenhKhacGhiRo !== undefined && { tienSuBenhKhacGhiRo }),
  };
}

export function readAllergyContext(input: unknown, cached = false): AllergyContext {
  if (!isObject(input)) throw new ClinicalHistoryError('data');
  let raw: Record<string, unknown> = input;
  if (!cached) raw = fromClinicalWire(raw, { ...allergyFields, ma_hoan_canh: 'allergy_context_id' });
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const maHoanCanhKhoiPhat = optId(raw[cached ? 'maHoanCanhKhoiPhat' : 'ma_hoan_canh_khoi_phat']);

  const readType = (key: string) => {
    const val = optString(raw[key]);
    if (val !== undefined && !isAllergyHistoryType(val)) throw new ClinicalHistoryError('data');
    return val;
  };

  const thucAnNghiNgo = optString(raw[cached ? 'thucAnNghiNgo' : 'thuc_an_nghi_ngo']);
  const thucAnThoiGian = optNumber(raw[cached ? 'thucAnThoiGian' : 'thuc_an_thoi_gian']);
  const thucAnTungBi = optBoolean(raw[cached ? 'thucAnTungBi' : 'thuc_an_tung_bi']);
  const thucAnLoaiTienSu = readType(cached ? 'thucAnLoaiTienSu' : 'thuc_an_loai_tien_su');
  const thucAnTienSuGhiRo = optString(raw[cached ? 'thucAnTienSuGhiRo' : 'thuc_an_tien_su_ghi_ro']);

  const thuocNghiNgo = optString(raw[cached ? 'thuocNghiNgo' : 'thuoc_nghi_ngo']);
  const thuocThoiGian = optNumber(raw[cached ? 'thuocThoiGian' : 'thuoc_thoi_gian']);
  const thuocTungBi = optBoolean(raw[cached ? 'thuocTungBi' : 'thuoc_tung_bi']);
  const thuocLoaiTienSu = readType(cached ? 'thuocLoaiTienSu' : 'thuoc_loai_tien_su');
  const thuocTienSuGhiRo = optString(raw[cached ? 'thuocTienSuGhiRo' : 'thuoc_tien_su_ghi_ro']);

  const conTrungNghiNgo = optString(raw[cached ? 'conTrungNghiNgo' : 'con_trung_nghi_ngo']);
  const conTrungThoiGian = optNumber(raw[cached ? 'conTrungThoiGian' : 'con_trung_thoi_gian']);
  const conTrungTungBi = optBoolean(raw[cached ? 'conTrungTungBi' : 'con_trung_tung_bi']);
  const conTrungLoaiTienSu = readType(cached ? 'conTrungLoaiTienSu' : 'con_trung_loai_tien_su');
  const conTrungTienSuGhiRo = optString(raw[cached ? 'conTrungTienSuGhiRo' : 'con_trung_tien_su_ghi_ro']);

  const khacNghiNgo = optString(raw[cached ? 'khacNghiNgo' : 'khac_nghi_ngo']);
  const khacThoiGian = optNumber(raw[cached ? 'khacThoiGian' : 'khac_thoi_gian']);
  const khacTungBi = optBoolean(raw[cached ? 'khacTungBi' : 'khac_tung_bi']);
  const khacLoaiTienSu = readType(cached ? 'khacLoaiTienSu' : 'khac_loai_tien_su');
  const khacTienSuGhiRo = optString(raw[cached ? 'khacTienSuGhiRo' : 'khac_tien_su_ghi_ro']);

  return {
    recordId,
    ...(maHoanCanhKhoiPhat !== undefined && { maHoanCanhKhoiPhat }),
    ...(thucAnNghiNgo !== undefined && { thucAnNghiNgo }),
    ...(thucAnThoiGian !== undefined && { thucAnThoiGian }),
    ...(thucAnTungBi !== undefined && { thucAnTungBi }),
    ...(thucAnLoaiTienSu !== undefined && { thucAnLoaiTienSu }),
    ...(thucAnTienSuGhiRo !== undefined && { thucAnTienSuGhiRo }),
    ...(thuocNghiNgo !== undefined && { thuocNghiNgo }),
    ...(thuocThoiGian !== undefined && { thuocThoiGian }),
    ...(thuocTungBi !== undefined && { thuocTungBi }),
    ...(thuocLoaiTienSu !== undefined && { thuocLoaiTienSu }),
    ...(thuocTienSuGhiRo !== undefined && { thuocTienSuGhiRo }),
    ...(conTrungNghiNgo !== undefined && { conTrungNghiNgo }),
    ...(conTrungThoiGian !== undefined && { conTrungThoiGian }),
    ...(conTrungTungBi !== undefined && { conTrungTungBi }),
    ...(conTrungLoaiTienSu !== undefined && { conTrungLoaiTienSu }),
    ...(conTrungTienSuGhiRo !== undefined && { conTrungTienSuGhiRo }),
    ...(khacNghiNgo !== undefined && { khacNghiNgo }),
    ...(khacThoiGian !== undefined && { khacThoiGian }),
    ...(khacTungBi !== undefined && { khacTungBi }),
    ...(khacLoaiTienSu !== undefined && { khacLoaiTienSu }),
    ...(khacTienSuGhiRo !== undefined && { khacTienSuGhiRo }),
  };
}

function readPriorMedicationRows(raw: unknown, cached: boolean): PriorMedicationRow[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new ClinicalHistoryError('data');
  return raw.map((item) => {
    if (!isObject(item)) throw new ClinicalHistoryError('data');
    const tenThuoc = optString(item[cached ? 'tenThuoc' : 'ten_thuoc']);
    const lieuDung = optString(item[cached ? 'lieuDung' : 'lieu_dung']) ?? '';
    const thoiGianDung = optString(item[cached ? 'thoiGianDung' : 'thoi_gian_dung']) ?? '';
    const tuanThu = optString(item[cached ? 'tuanThu' : 'tuan_thu']);
    const dapUng = optString(item[cached ? 'dapUng' : 'dap_ung']);
    if (!tenThuoc || !isMedicationAdherence(tuanThu) || !isMedicationResponse(dapUng)) {
      throw new ClinicalHistoryError('data');
    }
    return { tenThuoc, lieuDung, thoiGianDung, tuanThu, dapUng };
  });
}

export function readPreviousEpisodes(input: unknown, cached = false): PreviousEpisodes {
  if (!isObject(input)) throw new ClinicalHistoryError('data');
  let raw: Record<string, unknown> = input;
  if (!cached) {
    const manifestation = raw.wheal_manifestation && raw.angioedema_manifestation ? 'San phu + phu mach'
      : raw.wheal_manifestation ? 'San phu' : raw.angioedema_manifestation ? 'Phu mach'
      : raw.other_manifestation_details ? 'Khac' : undefined;
    raw = {
      ...fromClinicalWire(raw, { ...previousEpisodeFields, ma_tien_su: 'previous_episode_history_id' }),
      bieu_hien_dot_truoc: manifestation ?? raw.bieu_hien_dot_truoc,
      da_tung_nhap_vien: raw.previous_hospitalization === 'Có' ? true
        : raw.previous_hospitalization === 'Không' ? false : raw.da_tung_nhap_vien,
    };
  }
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const maTienSu = optId(raw[cached ? 'maTienSu' : 'ma_tien_su']);
  const tungCoDotTuongTu = optBoolean(raw[cached ? 'tungCoDotTuongTu' : 'tung_co_dot_tuong_tu']);
  const tuoiKhoiPhat = optNumber(raw[cached ? 'tuoiKhoiPhat' : 'tuoi_khoi_phat']);
  const soDotTruoc = optNumber(raw[cached ? 'soDotTruoc' : 'so_dot_truoc']);
  const kieuDienBien = optString(raw[cached ? 'kieuDienBien' : 'kieu_dien_bien']);
  if (kieuDienBien !== undefined && !isEpisodeCourseType(kieuDienBien)) throw new ClinicalHistoryError('data');
  const bieuHienDotTruoc = optString(raw[cached ? 'bieuHienDotTruoc' : 'bieu_hien_dot_truoc']);
  if (bieuHienDotTruoc !== undefined && !isEpisodeManifestationType(bieuHienDotTruoc)) {
    throw new ClinicalHistoryError('data');
  }
  const daTungNhapVien = optBoolean(raw[cached ? 'daTungNhapVien' : 'da_tung_nhap_vien']);
  const soLanNhapVien = optNumber(raw[cached ? 'soLanNhapVien' : 'so_lan_nhap_vien']);
  const thoiGianTuDotGanNhat = optNumber(raw[cached ? 'thoiGianTuDotGanNhat' : 'thoi_gian_tu_dot_gan_nhat']);
  const dienBienCacDotTruoc = optString(raw[cached ? 'dienBienCacDotTruoc' : 'dien_bien_cac_dot_truoc']);
  const dieuTriTruocDo = readPriorMedicationRows(raw[cached ? 'dieuTriTruocDo' : 'dieu_tri_truoc_do'], cached);

  return {
    recordId,
    ...(maTienSu !== undefined && { maTienSu }),
    ...(tungCoDotTuongTu !== undefined && { tungCoDotTuongTu }),
    ...(tuoiKhoiPhat !== undefined && { tuoiKhoiPhat }),
    ...(soDotTruoc !== undefined && { soDotTruoc }),
    ...(kieuDienBien !== undefined && { kieuDienBien }),
    ...(bieuHienDotTruoc !== undefined && { bieuHienDotTruoc }),
    ...(daTungNhapVien !== undefined && { daTungNhapVien }),
    ...(soLanNhapVien !== undefined && { soLanNhapVien }),
    ...(thoiGianTuDotGanNhat !== undefined && { thoiGianTuDotGanNhat }),
    ...(dienBienCacDotTruoc !== undefined && { dienBienCacDotTruoc }),
    ...(dieuTriTruocDo !== undefined && { dieuTriTruocDo }),
  };
}

export function readInfectionStatus(input: unknown, cached = false): InfectionStatus {
  if (!isObject(input)) throw new ClinicalHistoryError('data');
  let raw: Record<string, unknown> = input;
  if (!cached) raw = fromClinicalWire(raw, { ...infectionFields, ma_tinh_trang_nhiem_trung: 'infection_status_id' });
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const maTinhTrangNhiemTrung = optId(raw[cached ? 'maTinhTrangNhiemTrung' : 'ma_tinh_trang_nhiem_trung']);

  const hoHapHo = optBoolean(raw[cached ? 'hoHapHo' : 'ho_hap_ho']);
  const hoHapDauHong = optBoolean(raw[cached ? 'hoHapDauHong' : 'ho_hap_dau_hong']);
  const hoHapHatHoi = optBoolean(raw[cached ? 'hoHapHatHoi' : 'ho_hap_hat_hoi']);
  const hoHapSoMui = optBoolean(raw[cached ? 'hoHapSoMui' : 'ho_hap_so_mui']);
  const hoHapThoiGian = optNumber(raw[cached ? 'hoHapThoiGian' : 'ho_hap_thoi_gian']);
  const hoHapKhoangCach = optNumber(raw[cached ? 'hoHapKhoangCach' : 'ho_hap_khoang_cach']);

  const tietNieuTieuRat = optBoolean(raw[cached ? 'tietNieuTieuRat' : 'tiet_nieu_tieu_rat']);
  const tietNieuTieuBuot = optBoolean(raw[cached ? 'tietNieuTieuBuot' : 'tiet_nieu_tieu_buot']);
  const tietNieuThoiGian = optNumber(raw[cached ? 'tietNieuThoiGian' : 'tiet_nieu_thoi_gian']);
  const tietNieuKhoangCach = optNumber(raw[cached ? 'tietNieuKhoangCach' : 'tiet_nieu_khoang_cach']);

  const daMun = optBoolean(raw[cached ? 'daMun' : 'da_mun']);
  const daNhot = optBoolean(raw[cached ? 'daNhot' : 'da_nhot']);
  const daThoiGian = optNumber(raw[cached ? 'daThoiGian' : 'da_thoi_gian']);
  const daKhoangCach = optNumber(raw[cached ? 'daKhoangCach' : 'da_khoang_cach']);

  const khacGhiRo = optString(raw[cached ? 'khacGhiRo' : 'khac_ghi_ro']);
  const khacThoiGian = optNumber(raw[cached ? 'khacThoiGian' : 'khac_thoi_gian']);
  const khacKhoangCach = optNumber(raw[cached ? 'khacKhoangCach' : 'khac_khoang_cach']);

  return {
    recordId,
    ...(maTinhTrangNhiemTrung !== undefined && { maTinhTrangNhiemTrung }),
    ...(hoHapHo !== undefined && { hoHapHo }),
    ...(hoHapDauHong !== undefined && { hoHapDauHong }),
    ...(hoHapHatHoi !== undefined && { hoHapHatHoi }),
    ...(hoHapSoMui !== undefined && { hoHapSoMui }),
    ...(hoHapThoiGian !== undefined && { hoHapThoiGian }),
    ...(hoHapKhoangCach !== undefined && { hoHapKhoangCach }),
    ...(tietNieuTieuRat !== undefined && { tietNieuTieuRat }),
    ...(tietNieuTieuBuot !== undefined && { tietNieuTieuBuot }),
    ...(tietNieuThoiGian !== undefined && { tietNieuThoiGian }),
    ...(tietNieuKhoangCach !== undefined && { tietNieuKhoangCach }),
    ...(daMun !== undefined && { daMun }),
    ...(daNhot !== undefined && { daNhot }),
    ...(daThoiGian !== undefined && { daThoiGian }),
    ...(daKhoangCach !== undefined && { daKhoangCach }),
    ...(khacGhiRo !== undefined && { khacGhiRo }),
    ...(khacThoiGian !== undefined && { khacThoiGian }),
    ...(khacKhoangCach !== undefined && { khacKhoangCach }),
  };
}

export function readFamilyHistoryGroup(raw: unknown, cached = false): FamilyHistoryGroup {
  if (!isObject(raw)) throw new ClinicalHistoryError('data');
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const tienSuGiaDinh = optString(cached ? raw.tienSuGiaDinh : raw.family_history ?? raw.tien_su_gia_dinh);
  if (tienSuGiaDinh !== undefined && !isFamilyHistory(tienSuGiaDinh)) throw new ClinicalHistoryError('data');
  const tienSuGiaDinhGhiRo = optString(cached ? raw.tienSuGiaDinhGhiRo : raw.family_history_details ?? raw.tien_su_gia_dinh_ghi_ro);
  const daDieuTriTruocKham = optBoolean(cached ? raw.daDieuTriTruocKham : raw.treated_before_first_visit ?? raw.da_dieu_tri_truoc_kham);
  return {
    recordId,
    ...(tienSuGiaDinh !== undefined && { tienSuGiaDinh }),
    ...(tienSuGiaDinhGhiRo !== undefined && { tienSuGiaDinhGhiRo }),
    ...(daDieuTriTruocKham !== undefined && { daDieuTriTruocKham }),
  };
}

export function readClinicalHistoryBundle(raw: unknown): ClinicalHistoryBundle {
  if (!isObject(raw)) throw new ClinicalHistoryError('data');
  const rec = isObject(raw.record) ? raw.record : raw;
  const recordId = normalizeId(rec.record_id);
  const patientId = normalizeId(rec.patient_id);
  const loaiBenhAn = rec.record_type ?? rec.loai_benh_an;
  if (!isRecordType(loaiBenhAn)) throw new ClinicalHistoryError('data');
  const hoTen = optString(rec.full_name ?? rec.ho_ten);
  const familyHistory = readFamilyHistoryGroup(rec, false);

  const selfHistory = raw.self_history !== undefined && raw.self_history !== null
    ? readSelfHistory(raw.self_history, false) : undefined;
  const allergyContext = raw.allergy_context !== undefined && raw.allergy_context !== null
    ? readAllergyContext(raw.allergy_context, false) : undefined;
  const previousEpisodes = loaiBenhAn === 'MAN' && raw.previous_episodes !== undefined && raw.previous_episodes !== null
    ? readPreviousEpisodes(raw.previous_episodes, false) : undefined;
  const infectionStatus = loaiBenhAn === 'CAP' && raw.infection_status !== undefined && raw.infection_status !== null
    ? readInfectionStatus(raw.infection_status, false) : undefined;

  return {
    recordId,
    patientId,
    loaiBenhAn,
    ...(hoTen !== undefined && { hoTen }),
    familyHistory,
    ...(selfHistory !== undefined && { selfHistory }),
    ...(allergyContext !== undefined && { allergyContext }),
    ...(previousEpisodes !== undefined && { previousEpisodes }),
    ...(infectionStatus !== undefined && { infectionStatus }),
  };
}

export class ClinicalHistoryRepository {
  private readonly source: ClinicalHistorySource;

  constructor(source: ClinicalHistorySource) {
    this.source = source;
  }

  async loadBundle(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<ClinicalHistoryBundle> {
    if (!canViewClinicalHistory(scope.role)) throw new ClinicalHistoryError('forbidden');
    const id = String(parseSafeIntId(recordId));
    const reply = await this.source.getRecordDetail(access, scope, id, signal);
    const { body } = envelope(reply, false);
    return readClinicalHistoryBundle(body.data);
  }

  async upsertSelfHistory(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    input: SelfHistoryInput,
    signal: AbortSignal,
  ): Promise<{ data: SelfHistory; created: boolean }> {
    if (!canEditClinicalHistory(scope.role)) throw new ClinicalHistoryError('forbidden');
    const id = String(parseSafeIntId(recordId));
    const payload = buildSelfHistoryBody(input);
    const reply = await this.source.upsertSelfHistory(access, scope, id, payload, signal);
    const { body, created } = envelope(reply, true);
    return { data: readSelfHistory(body.data, false), created };
  }

  async updateFamilyHistory(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    input: FamilyHistoryInput,
    signal: AbortSignal,
  ): Promise<FamilyHistoryGroup> {
    if (!canEditClinicalHistory(scope.role)) throw new ClinicalHistoryError('forbidden');
    const id = String(parseSafeIntId(recordId));
    const payload = buildFamilyHistoryBody(input);
    const reply = await this.source.updateFamilyHistory(access, scope, id, payload, signal);
    const { body } = envelope(reply, false);
    return readFamilyHistoryGroup(body.data, false);
  }

  async upsertAllergyContext(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    input: AllergyContextInput,
    signal: AbortSignal,
  ): Promise<AllergyContext> {
    if (!canEditClinicalHistory(scope.role)) throw new ClinicalHistoryError('forbidden');
    const payload = buildAllergyContextBody(recordId, input);
    const reply = await this.source.upsertAllergyContext(access, scope, payload, signal);
    const { body } = envelope(reply, true);
    return readAllergyContext(body.data, false);
  }

  async upsertPreviousEpisodes(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    input: PreviousEpisodesInput,
    signal: AbortSignal,
  ): Promise<PreviousEpisodes> {
    if (!canEditClinicalHistory(scope.role)) throw new ClinicalHistoryError('forbidden');
    const payload = buildPreviousEpisodesBody(recordId, input, scope.source === 'mock');
    const reply = await this.source.upsertPreviousEpisodes(access, scope, payload, signal);
    const { body } = envelope(reply, true);
    return readPreviousEpisodes(body.data, false);
  }

  async upsertInfectionStatus(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    input: InfectionStatusInput,
    signal: AbortSignal,
  ): Promise<InfectionStatus> {
    if (!canEditClinicalHistory(scope.role)) throw new ClinicalHistoryError('forbidden');
    const payload = buildInfectionStatusBody(recordId, input);
    const reply = await this.source.upsertInfectionStatus(access, scope, payload, signal);
    const { body } = envelope(reply, true);
    return readInfectionStatus(body.data, false);
  }
}
