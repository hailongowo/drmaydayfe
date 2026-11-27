import type { Reply } from '../auth/contracts.ts';
import {
  familyHistoryValues, isFamilyHistory, isRecordType, recordTypes,
} from '../medical-records/contracts.ts';
import type { FamilyHistory, RecordType } from '../medical-records/contracts.ts';

export { familyHistoryValues, isFamilyHistory, isRecordType, recordTypes };
export type { FamilyHistory, RecordType };

export const triStateValues = ['CO', 'KHONG', 'KHONG_RO'] as const;
export type TriState = typeof triStateValues[number];

export const allergyHistoryTypes = ['Khong', 'Phan ve', 'Di ung'] as const;
export type AllergyHistoryType = typeof allergyHistoryTypes[number];

export const episodeCourseTypes = [
  'Lien tuc, hau nhu khong co giai doan het trieu chung',
  'Tung dot, giua cac dot het hoan toan',
  'Khong ro',
] as const;
export type EpisodeCourseType = typeof episodeCourseTypes[number];

export const episodeManifestationTypes = [
  'San phu',
  'Phu mach',
  'San phu + phu mach',
  'Khac',
] as const;
export type EpisodeManifestationType = typeof episodeManifestationTypes[number];

export const medicationAdherenceValues = ['Deu', 'Khong deu', 'Khong ro'] as const;
export type MedicationAdherence = typeof medicationAdherenceValues[number];

export const medicationResponseValues = ['Hoan toan', 'Mot phan', 'Khong dap ung', 'Khong ro'] as const;
export type MedicationResponse = typeof medicationResponseValues[number];

export const clinicalHistorySteps = ['overview', 'subtype', 'allergy-meds', 'personal-family', 'review'] as const;
export type ClinicalHistoryStep = typeof clinicalHistorySteps[number];

export type ClinicalHistoryGroup =
  | 'selfHistory'
  | 'allergyContext'
  | 'previousEpisodes'
  | 'infectionStatus'
  | 'familyHistory';

export type ClinicalHistorySourceMode = 'mock' | 'remote';
export type ClinicalHistoryConfigMode = ClinicalHistorySourceMode | 'off';

export const freshness = 5 * 60 * 1000;
export const retention = 24 * 60 * 60 * 1000;
export const validationMessage = 'Bổ sung mô tả hoặc sửa số đợt.';

export function resolveClinicalHistorySource(
  authSource: ClinicalHistorySourceMode,
  override?: string,
): ClinicalHistoryConfigMode {
  if (override === 'off' || override === 'mock' || override === 'remote') return override;
  return authSource;
}

export const canViewClinicalHistory = (role: string) =>
  role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
export const canEditClinicalHistory = (role: string) => role === 'bac_si' || role === 'admin';
export const canEditMockOnlyGroup = (role: string, source: ClinicalHistorySourceMode) =>
  source === 'mock' && canEditClinicalHistory(role);

export const isTriState = (value: unknown): value is TriState =>
  triStateValues.some((item) => item === value);
export const isAllergyHistoryType = (value: unknown): value is AllergyHistoryType =>
  allergyHistoryTypes.some((item) => item === value);
export const isEpisodeCourseType = (value: unknown): value is EpisodeCourseType =>
  episodeCourseTypes.some((item) => item === value);
export const isEpisodeManifestationType = (value: unknown): value is EpisodeManifestationType =>
  episodeManifestationTypes.some((item) => item === value);
export const isMedicationAdherence = (value: unknown): value is MedicationAdherence =>
  medicationAdherenceValues.some((item) => item === value);
export const isMedicationResponse = (value: unknown): value is MedicationResponse =>
  medicationResponseValues.some((item) => item === value);

export type ClinicalHistoryIssue =
  | 'validation'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'type-mismatch'
  | 'server'
  | 'uncertain'
  | 'unsupported'
  | 'storage'
  | 'timeout';

export class ClinicalHistoryError extends Error {
  readonly issue: ClinicalHistoryIssue;
  readonly code?: string;

  constructor(issue: ClinicalHistoryIssue, code?: string) {
    super(issue);
    this.issue = issue;
    this.code = code;
  }
}

export function parseSafeIntId(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) throw new ClinicalHistoryError('validation');
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw new ClinicalHistoryError('validation');
  return parsed;
}

export function normalizeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim()) && Number(value.trim()) > 0) return value.trim();
  throw new ClinicalHistoryError('data');
}

export type SelfHistory = {
  recordId: string;
  maTienSuBanThan?: string;
  tienSuCoDia?: TriState;
  coDiaViemDaCoDia?: boolean;
  coDiaHen?: boolean;
  coDiaViemMuiDiUng?: boolean;
  coDiaKhac?: boolean;
  coDiaKhacGhiRo?: string;
  tienSuTuyenGiap?: boolean;
  tienSuTuyenGiapGhiRo?: string;
  tienSuTuMien?: boolean;
  tienSuTuMienGhiRo?: string;
  tienSuDiUng?: TriState;
  diUngThuoc?: boolean;
  diUngThuocGhiRo?: string;
  diUngThucAn?: boolean;
  diUngThucAnGhiRo?: string;
  diUngDiNguyenKhac?: boolean;
  diUngDiNguyenKhacGhiRo?: string;
  tienSuPhanVe?: boolean;
  tienSuPhanVeGhiRo?: string;
  tienSuViemNhiemMan?: boolean;
  tienSuViemNhiemManGhiRo?: string;
  tienSuBenhKhac?: boolean;
  tienSuBenhKhacGhiRo?: string;
};

export type SelfHistoryInput = Omit<SelfHistory, 'recordId' | 'maTienSuBanThan'>;

export type UpsertSelfHistoryWireBody = {
  tien_su_co_dia?: TriState;
  co_dia_viem_da_co_dia?: boolean;
  co_dia_hen?: boolean;
  co_dia_viem_mui_di_ung?: boolean;
  co_dia_khac?: boolean;
  co_dia_khac_ghi_ro?: string;
  tien_su_tuyen_giap?: boolean;
  tien_su_tuyen_giap_ghi_ro?: string;
  tien_su_tu_mien?: boolean;
  tien_su_tu_mien_ghi_ro?: string;
  tien_su_di_ung?: TriState;
  di_ung_thuoc?: boolean;
  di_ung_thuoc_ghi_ro?: string;
  di_ung_thuc_an?: boolean;
  di_ung_thuc_an_ghi_ro?: string;
  di_ung_di_nguyen_khac?: boolean;
  di_ung_di_nguyen_khac_ghi_ro?: string;
  tien_su_phan_ve?: boolean;
  tien_su_phan_ve_ghi_ro?: string;
  tien_su_viem_nhiem_man?: boolean;
  tien_su_viem_nhiem_man_ghi_ro?: string;
  tien_su_benh_khac?: boolean;
  tien_su_benh_khac_ghi_ro?: string;
};

export type AllergyContext = {
  recordId: string;
  maHoanCanhKhoiPhat?: string;
  thucAnNghiNgo?: string;
  thucAnThoiGian?: number;
  thucAnTungBi?: boolean;
  thucAnLoaiTienSu?: AllergyHistoryType;
  thucAnTienSuGhiRo?: string;
  thuocNghiNgo?: string;
  thuocThoiGian?: number;
  thuocTungBi?: boolean;
  thuocLoaiTienSu?: AllergyHistoryType;
  thuocTienSuGhiRo?: string;
  conTrungNghiNgo?: string;
  conTrungThoiGian?: number;
  conTrungTungBi?: boolean;
  conTrungLoaiTienSu?: AllergyHistoryType;
  conTrungTienSuGhiRo?: string;
  khacNghiNgo?: string;
  khacThoiGian?: number;
  khacTungBi?: boolean;
  khacLoaiTienSu?: AllergyHistoryType;
  khacTienSuGhiRo?: string;
};

export type AllergyContextInput = {
  thucAnNghiNgo?: string;
  thucAnThoiGian?: string;
  thucAnTungBi?: boolean;
  thucAnLoaiTienSu?: AllergyHistoryType | '';
  thucAnTienSuGhiRo?: string;
  thuocNghiNgo?: string;
  thuocThoiGian?: string;
  thuocTungBi?: boolean;
  thuocLoaiTienSu?: AllergyHistoryType | '';
  thuocTienSuGhiRo?: string;
  conTrungNghiNgo?: string;
  conTrungThoiGian?: string;
  conTrungTungBi?: boolean;
  conTrungLoaiTienSu?: AllergyHistoryType | '';
  conTrungTienSuGhiRo?: string;
  khacNghiNgo?: string;
  khacThoiGian?: string;
  khacTungBi?: boolean;
  khacLoaiTienSu?: AllergyHistoryType | '';
  khacTienSuGhiRo?: string;
};

export type UpsertAllergyContextWireBody = {
  record_id: string;
  thuc_an_nghi_ngo?: string;
  thuc_an_thoi_gian?: number;
  thuc_an_tung_bi?: boolean;
  thuc_an_loai_tien_su?: AllergyHistoryType;
  thuc_an_tien_su_ghi_ro?: string;
  thuoc_nghi_ngo?: string;
  thuoc_thoi_gian?: number;
  thuoc_tung_bi?: boolean;
  thuoc_loai_tien_su?: AllergyHistoryType;
  thuoc_tien_su_ghi_ro?: string;
  con_trung_nghi_ngo?: string;
  con_trung_thoi_gian?: number;
  con_trung_tung_bi?: boolean;
  con_trung_loai_tien_su?: AllergyHistoryType;
  con_trung_tien_su_ghi_ro?: string;
  khac_nghi_ngo?: string;
  khac_thoi_gian?: number;
  khac_tung_bi?: boolean;
  khac_loai_tien_su?: AllergyHistoryType;
  khac_tien_su_ghi_ro?: string;
};

export type PriorMedicationRow = {
  tenThuoc: string;
  lieuDung: string;
  thoiGianDung: string;
  tuanThu: MedicationAdherence;
  dapUng: MedicationResponse;
};

export type PriorMedicationWireRow = {
  ten_thuoc: string;
  lieu_dung: string;
  thoi_gian_dung: string;
  tuan_thu: MedicationAdherence;
  dap_ung: MedicationResponse;
};

export type PreviousEpisodes = {
  recordId: string;
  maTienSu?: string;
  tungCoDotTuongTu?: boolean;
  tuoiKhoiPhat?: number;
  soDotTruoc?: number;
  kieuDienBien?: EpisodeCourseType;
  bieuHienDotTruoc?: EpisodeManifestationType;
  daTungNhapVien?: boolean;
  soLanNhapVien?: number;
  thoiGianTuDotGanNhat?: number;
  dienBienCacDotTruoc?: string;
  /** QA mock extension for STT 113 pending BE DTO support. */
  dieuTriTruocDo?: PriorMedicationRow[];
};

export type PreviousEpisodesInput = {
  tungCoDotTuongTu?: boolean;
  tuoiKhoiPhat?: string;
  soDotTruoc?: string;
  kieuDienBien?: EpisodeCourseType | '';
  bieuHienDotTruoc?: EpisodeManifestationType | '';
  daTungNhapVien?: boolean;
  soLanNhapVien?: string;
  thoiGianTuDotGanNhat?: string;
  dienBienCacDotTruoc?: string;
  dieuTriTruocDo?: PriorMedicationRow[];
};

export type UpsertPreviousEpisodesWireBody = {
  record_id: string;
  tung_co_dot_tuong_tu?: boolean;
  tuoi_khoi_phat?: number;
  so_dot_truoc?: number;
  kieu_dien_bien?: EpisodeCourseType;
  bieu_hien_dot_truoc?: EpisodeManifestationType;
  da_tung_nhap_vien?: boolean;
  so_lan_nhap_vien?: number;
  thoi_gian_tu_dot_gan_nhat?: number;
  dien_bien_cac_dot_truoc?: string;
  dieu_tri_truoc_do?: PriorMedicationWireRow[];
};

export type InfectionStatus = {
  recordId: string;
  maTinhTrangNhiemTrung?: string;
  hoHapHo?: boolean;
  hoHapDauHong?: boolean;
  hoHapHatHoi?: boolean;
  hoHapSoMui?: boolean;
  hoHapThoiGian?: number;
  hoHapKhoangCach?: number;
  tietNieuTieuRat?: boolean;
  tietNieuTieuBuot?: boolean;
  tietNieuThoiGian?: number;
  tietNieuKhoangCach?: number;
  daMun?: boolean;
  daNhot?: boolean;
  daThoiGian?: number;
  daKhoangCach?: number;
  khacGhiRo?: string;
  khacThoiGian?: number;
  khacKhoangCach?: number;
};

export type InfectionStatusInput = {
  hoHapHo?: boolean;
  hoHapDauHong?: boolean;
  hoHapHatHoi?: boolean;
  hoHapSoMui?: boolean;
  hoHapThoiGian?: string;
  hoHapKhoangCach?: string;
  tietNieuTieuRat?: boolean;
  tietNieuTieuBuot?: boolean;
  tietNieuThoiGian?: string;
  tietNieuKhoangCach?: string;
  daMun?: boolean;
  daNhot?: boolean;
  daThoiGian?: string;
  daKhoangCach?: string;
  hasKhac?: boolean;
  khacGhiRo?: string;
  khacThoiGian?: string;
  khacKhoangCach?: string;
};

export type UpsertInfectionStatusWireBody = {
  record_id: string;
  ho_hap_ho?: boolean;
  ho_hap_dau_hong?: boolean;
  ho_hap_hat_hoi?: boolean;
  ho_hap_so_mui?: boolean;
  ho_hap_thoi_gian?: number;
  ho_hap_khoang_cach?: number;
  tiet_nieu_tieu_rat?: boolean;
  tiet_nieu_tieu_buot?: boolean;
  tiet_nieu_thoi_gian?: number;
  tiet_nieu_khoang_cach?: number;
  da_mun?: boolean;
  da_nhot?: boolean;
  da_thoi_gian?: number;
  da_khoang_cach?: number;
  khac_ghi_ro?: string;
  khac_thoi_gian?: number;
  khac_khoang_cach?: number;
};

export type FamilyHistoryGroup = {
  recordId: string;
  tienSuGiaDinh?: FamilyHistory;
  tienSuGiaDinhGhiRo?: string;
  daDieuTriTruocKham?: boolean;
};

export type FamilyHistoryInput = {
  tienSuGiaDinh?: FamilyHistory | '';
  tienSuGiaDinhGhiRo?: string;
  daDieuTriTruocKham?: boolean;
};

export type UpdateFamilyHistoryWireBody = {
  tien_su_gia_dinh?: FamilyHistory;
  tien_su_gia_dinh_ghi_ro?: string;
  da_dieu_tri_truoc_kham?: boolean;
};

export type ClinicalHistoryBundle = {
  recordId: string;
  patientId: string;
  loaiBenhAn: RecordType;
  hoTen?: string;
  selfHistory?: SelfHistory;
  allergyContext?: AllergyContext;
  previousEpisodes?: PreviousEpisodes;
  infectionStatus?: InfectionStatus;
  familyHistory: FamilyHistoryGroup;
};

export type ClinicalHistoryScope = {
  accountId: string;
  role: string;
  environment: string;
  source: ClinicalHistorySourceMode;
  personId?: string;
};

export type ClinicalHistoryAccess = {
  owner: { accountId: string; role: string };
  now(): number | undefined;
  invalidate(issue: 'expired' | 'storage' | 'clock'): void;
  authorize(send: (token: string) => Promise<Reply>, signal: AbortSignal): Promise<Reply>;
};

export interface ClinicalHistorySource {
  getRecordDetail(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertSelfHistory(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    body: UpsertSelfHistoryWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  updateFamilyHistory(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    recordId: string,
    body: UpdateFamilyHistoryWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertAllergyContext(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    body: UpsertAllergyContextWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertPreviousEpisodes(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    body: UpsertPreviousEpisodesWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertInfectionStatus(
    access: ClinicalHistoryAccess,
    scope: ClinicalHistoryScope,
    body: UpsertInfectionStatusWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
}

function parseNonNegativeNumber(raw?: string): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const num = Number(raw.trim());
  if (!Number.isFinite(num) || num < 0) throw new ClinicalHistoryError('validation');
  return num;
}

function parseNonNegativeInt(raw?: string): number | undefined {
  const num = parseNonNegativeNumber(raw);
  if (num === undefined) return undefined;
  if (!Number.isSafeInteger(num)) throw new ClinicalHistoryError('validation');
  return num;
}

export function buildSelfHistoryBody(input: SelfHistoryInput): UpsertSelfHistoryWireBody {
  const body: UpsertSelfHistoryWireBody = {};

  if (input.tienSuCoDia !== undefined) {
    if (!isTriState(input.tienSuCoDia)) throw new ClinicalHistoryError('validation');
    body.tien_su_co_dia = input.tienSuCoDia;
    if (input.tienSuCoDia === 'CO') {
      if (typeof input.coDiaViemDaCoDia === 'boolean') body.co_dia_viem_da_co_dia = input.coDiaViemDaCoDia;
      if (typeof input.coDiaHen === 'boolean') body.co_dia_hen = input.coDiaHen;
      if (typeof input.coDiaViemMuiDiUng === 'boolean') body.co_dia_viem_mui_di_ung = input.coDiaViemMuiDiUng;
      if (typeof input.coDiaKhac === 'boolean') {
        body.co_dia_khac = input.coDiaKhac;
        if (input.coDiaKhac) {
          const detail = input.coDiaKhacGhiRo?.trim();
          if (!detail) throw new ClinicalHistoryError('validation');
          body.co_dia_khac_ghi_ro = detail;
        }
      }
    }
  }

  const booleanPairs: readonly [
    boolean | undefined,
    string | undefined,
    keyof UpsertSelfHistoryWireBody,
    keyof UpsertSelfHistoryWireBody,
  ][] = [
    [input.tienSuTuyenGiap, input.tienSuTuyenGiapGhiRo, 'tien_su_tuyen_giap', 'tien_su_tuyen_giap_ghi_ro'],
    [input.tienSuTuMien, input.tienSuTuMienGhiRo, 'tien_su_tu_mien', 'tien_su_tu_mien_ghi_ro'],
    [input.tienSuPhanVe, input.tienSuPhanVeGhiRo, 'tien_su_phan_ve', 'tien_su_phan_ve_ghi_ro'],
    [input.tienSuViemNhiemMan, input.tienSuViemNhiemManGhiRo, 'tien_su_viem_nhiem_man', 'tien_su_viem_nhiem_man_ghi_ro'],
    [input.tienSuBenhKhac, input.tienSuBenhKhacGhiRo, 'tien_su_benh_khac', 'tien_su_benh_khac_ghi_ro'],
  ];

  for (const [flag, detailRaw, flagKey, detailKey] of booleanPairs) {
    if (typeof flag !== 'boolean') continue;
    (body as Record<string, unknown>)[flagKey] = flag;
    if (flag) {
      const detail = detailRaw?.trim();
      if (!detail) throw new ClinicalHistoryError('validation');
      (body as Record<string, unknown>)[detailKey] = detail;
    }
  }

  if (input.tienSuDiUng !== undefined) {
    if (!isTriState(input.tienSuDiUng)) throw new ClinicalHistoryError('validation');
    body.tien_su_di_ung = input.tienSuDiUng;
    if (input.tienSuDiUng === 'CO') {
      const allergyPairs: readonly [
        boolean | undefined,
        string | undefined,
        keyof UpsertSelfHistoryWireBody,
        keyof UpsertSelfHistoryWireBody,
      ][] = [
        [input.diUngThuoc, input.diUngThuocGhiRo, 'di_ung_thuoc', 'di_ung_thuoc_ghi_ro'],
        [input.diUngThucAn, input.diUngThucAnGhiRo, 'di_ung_thuc_an', 'di_ung_thuc_an_ghi_ro'],
        [input.diUngDiNguyenKhac, input.diUngDiNguyenKhacGhiRo, 'di_ung_di_nguyen_khac', 'di_ung_di_nguyen_khac_ghi_ro'],
      ];
      for (const [flag, detailRaw, flagKey, detailKey] of allergyPairs) {
        if (typeof flag !== 'boolean') continue;
        (body as Record<string, unknown>)[flagKey] = flag;
        if (flag) {
          const detail = detailRaw?.trim();
          if (!detail) throw new ClinicalHistoryError('validation');
          (body as Record<string, unknown>)[detailKey] = detail;
        }
      }
    }
  }

  if (Object.keys(body).length === 0) throw new ClinicalHistoryError('validation');
  return body;
}

export function buildAllergyContextBody(recordId: string, input: AllergyContextInput): UpsertAllergyContextWireBody {
  const normalizedRecordId = String(parseSafeIntId(recordId));
  const body: UpsertAllergyContextWireBody = { record_id: normalizedRecordId };

  const groups: readonly {
    nghiNgo?: string;
    thoiGian?: string;
    tungBi?: boolean;
    loaiTienSu?: AllergyHistoryType | '';
    tienSuGhiRo?: string;
    prefix: 'thuc_an' | 'thuoc' | 'con_trung' | 'khac';
  }[] = [
    {
      nghiNgo: input.thucAnNghiNgo, thoiGian: input.thucAnThoiGian, tungBi: input.thucAnTungBi,
      loaiTienSu: input.thucAnLoaiTienSu, tienSuGhiRo: input.thucAnTienSuGhiRo, prefix: 'thuc_an',
    },
    {
      nghiNgo: input.thuocNghiNgo, thoiGian: input.thuocThoiGian, tungBi: input.thuocTungBi,
      loaiTienSu: input.thuocLoaiTienSu, tienSuGhiRo: input.thuocTienSuGhiRo, prefix: 'thuoc',
    },
    {
      nghiNgo: input.conTrungNghiNgo, thoiGian: input.conTrungThoiGian, tungBi: input.conTrungTungBi,
      loaiTienSu: input.conTrungLoaiTienSu, tienSuGhiRo: input.conTrungTienSuGhiRo, prefix: 'con_trung',
    },
    {
      nghiNgo: input.khacNghiNgo, thoiGian: input.khacThoiGian, tungBi: input.khacTungBi,
      loaiTienSu: input.khacLoaiTienSu, tienSuGhiRo: input.khacTienSuGhiRo, prefix: 'khac',
    },
  ];

  const out = body as Record<string, unknown>;
  for (const g of groups) {
    const nghiNgo = g.nghiNgo?.trim();
    if (nghiNgo) out[`${g.prefix}_nghi_ngo`] = nghiNgo;
    const time = parseNonNegativeNumber(g.thoiGian);
    if (time !== undefined) out[`${g.prefix}_thoi_gian`] = time;
    if (typeof g.tungBi === 'boolean') {
      out[`${g.prefix}_tung_bi`] = g.tungBi;
      if (g.tungBi) {
        const detail = g.tienSuGhiRo?.trim();
        if (!detail) throw new ClinicalHistoryError('validation');
        out[`${g.prefix}_tien_su_ghi_ro`] = detail;
        if (g.loaiTienSu) {
          if (!isAllergyHistoryType(g.loaiTienSu)) throw new ClinicalHistoryError('validation');
          out[`${g.prefix}_loai_tien_su`] = g.loaiTienSu;
        }
      }
    }
  }

  return body;
}

export function buildPreviousEpisodesBody(
  recordId: string,
  input: PreviousEpisodesInput,
  includePriorMedications = true,
): UpsertPreviousEpisodesWireBody {
  const normalizedRecordId = String(parseSafeIntId(recordId));
  const body: UpsertPreviousEpisodesWireBody = { record_id: normalizedRecordId };

  if (typeof input.tungCoDotTuongTu === 'boolean') {
    body.tung_co_dot_tuong_tu = input.tungCoDotTuongTu;
  }

  if (input.tungCoDotTuongTu !== false) {
    const tuoiKhoiPhat = parseNonNegativeInt(input.tuoiKhoiPhat);
    if (tuoiKhoiPhat !== undefined) body.tuoi_khoi_phat = tuoiKhoiPhat;
    const soDotTruoc = parseNonNegativeInt(input.soDotTruoc);
    if (soDotTruoc !== undefined) body.so_dot_truoc = soDotTruoc;
    if (input.kieuDienBien) {
      if (!isEpisodeCourseType(input.kieuDienBien)) throw new ClinicalHistoryError('validation');
      body.kieu_dien_bien = input.kieuDienBien;
    }
    if (input.bieuHienDotTruoc) {
      if (!isEpisodeManifestationType(input.bieuHienDotTruoc)) throw new ClinicalHistoryError('validation');
      body.bieu_hien_dot_truoc = input.bieuHienDotTruoc;
    }
    const timeSinceLast = parseNonNegativeNumber(input.thoiGianTuDotGanNhat);
    if (timeSinceLast !== undefined) body.thoi_gian_tu_dot_gan_nhat = timeSinceLast;
    const notes = input.dienBienCacDotTruoc?.trim();
    if (notes) body.dien_bien_cac_dot_truoc = notes;
  }

  if (typeof input.daTungNhapVien === 'boolean') {
    body.da_tung_nhap_vien = input.daTungNhapVien;
    if (input.daTungNhapVien) {
      const count = parseNonNegativeInt(input.soLanNhapVien);
      if (count !== undefined) body.so_lan_nhap_vien = count;
    }
  } else {
    const count = parseNonNegativeInt(input.soLanNhapVien);
    if (count !== undefined) body.so_lan_nhap_vien = count;
  }

  if (includePriorMedications && Array.isArray(input.dieuTriTruocDo)) {
    const rows: PriorMedicationWireRow[] = [];
    for (const row of input.dieuTriTruocDo) {
      const tenThuoc = row.tenThuoc.trim();
      const lieuDung = row.lieuDung.trim();
      const thoiGianDung = row.thoiGianDung.trim();
      if (!tenThuoc && !lieuDung && !thoiGianDung) continue;
      if (!tenThuoc) throw new ClinicalHistoryError('validation');
      if (!isMedicationAdherence(row.tuanThu) || !isMedicationResponse(row.dapUng)) {
        throw new ClinicalHistoryError('validation');
      }
      rows.push({
        ten_thuoc: tenThuoc,
        lieu_dung: lieuDung,
        thoi_gian_dung: thoiGianDung,
        tuan_thu: row.tuanThu,
        dap_ung: row.dapUng,
      });
    }
    body.dieu_tri_truoc_do = rows;
  }

  return body;
}

export function buildInfectionStatusBody(recordId: string, input: InfectionStatusInput): UpsertInfectionStatusWireBody {
  const normalizedRecordId = String(parseSafeIntId(recordId));
  const body: UpsertInfectionStatusWireBody = { record_id: normalizedRecordId };

  if (typeof input.hoHapHo === 'boolean') body.ho_hap_ho = input.hoHapHo;
  if (typeof input.hoHapDauHong === 'boolean') body.ho_hap_dau_hong = input.hoHapDauHong;
  if (typeof input.hoHapHatHoi === 'boolean') body.ho_hap_hat_hoi = input.hoHapHatHoi;
  if (typeof input.hoHapSoMui === 'boolean') body.ho_hap_so_mui = input.hoHapSoMui;
  const hoHapAnyOff = input.hoHapHo === false && input.hoHapDauHong === false &&
    input.hoHapHatHoi === false && input.hoHapSoMui === false;
  if (!hoHapAnyOff) {
    const t = parseNonNegativeNumber(input.hoHapThoiGian);
    if (t !== undefined) body.ho_hap_thoi_gian = t;
    const d = parseNonNegativeNumber(input.hoHapKhoangCach);
    if (d !== undefined) body.ho_hap_khoang_cach = d;
  }

  if (typeof input.tietNieuTieuRat === 'boolean') body.tiet_nieu_tieu_rat = input.tietNieuTieuRat;
  if (typeof input.tietNieuTieuBuot === 'boolean') body.tiet_nieu_tieu_buot = input.tietNieuTieuBuot;
  const tietNieuAllOff = input.tietNieuTieuRat === false && input.tietNieuTieuBuot === false;
  if (!tietNieuAllOff) {
    const t = parseNonNegativeNumber(input.tietNieuThoiGian);
    if (t !== undefined) body.tiet_nieu_thoi_gian = t;
    const d = parseNonNegativeNumber(input.tietNieuKhoangCach);
    if (d !== undefined) body.tiet_nieu_khoang_cach = d;
  }

  if (typeof input.daMun === 'boolean') body.da_mun = input.daMun;
  if (typeof input.daNhot === 'boolean') body.da_nhot = input.daNhot;
  const daAllOff = input.daMun === false && input.daNhot === false;
  if (!daAllOff) {
    const t = parseNonNegativeNumber(input.daThoiGian);
    if (t !== undefined) body.da_thoi_gian = t;
    const d = parseNonNegativeNumber(input.daKhoangCach);
    if (d !== undefined) body.da_khoang_cach = d;
  }

  if (input.hasKhac === true) {
    const detail = input.khacGhiRo?.trim();
    if (!detail) throw new ClinicalHistoryError('validation');
    body.khac_ghi_ro = detail;
    const t = parseNonNegativeNumber(input.khacThoiGian);
    if (t !== undefined) body.khac_thoi_gian = t;
    const d = parseNonNegativeNumber(input.khacKhoangCach);
    if (d !== undefined) body.khac_khoang_cach = d;
  } else if (input.hasKhac === undefined) {
    if (input.khacGhiRo !== undefined) {
      const detail = input.khacGhiRo.trim();
      if (!detail) throw new ClinicalHistoryError('validation');
      body.khac_ghi_ro = detail;
    }
    const t = parseNonNegativeNumber(input.khacThoiGian);
    if (t !== undefined) body.khac_thoi_gian = t;
    const d = parseNonNegativeNumber(input.khacKhoangCach);
    if (d !== undefined) body.khac_khoang_cach = d;
  }

  return body;
}

export function buildFamilyHistoryBody(input: FamilyHistoryInput): UpdateFamilyHistoryWireBody {
  const body: UpdateFamilyHistoryWireBody = {};
  if (input.tienSuGiaDinh !== undefined && input.tienSuGiaDinh !== '') {
    if (!isFamilyHistory(input.tienSuGiaDinh)) throw new ClinicalHistoryError('validation');
    body.tien_su_gia_dinh = input.tienSuGiaDinh;
    if (input.tienSuGiaDinh === 'Co') {
      const detail = input.tienSuGiaDinhGhiRo?.trim();
      if (!detail) throw new ClinicalHistoryError('validation');
      body.tien_su_gia_dinh_ghi_ro = detail;
    }
  }
  if (typeof input.daDieuTriTruocKham === 'boolean') {
    body.da_dieu_tri_truoc_kham = input.daDieuTriTruocKham;
  }
  if (Object.keys(body).length === 0) throw new ClinicalHistoryError('validation');
  return body;
}
