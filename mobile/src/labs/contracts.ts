import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export type LabsSourceMode = 'remote' | 'mock' | 'off';
export type LabSubtype = 'CAP' | 'MAN';
export type TriStateLabValue = 'Duong tinh' | 'Am tinh' | 'Chua lam';
export type BinaryLabValue = 'Duong tinh' | 'Am tinh';

export const labSubtypes: readonly LabSubtype[] = ['CAP', 'MAN'];
export const triStateLabValues: readonly TriStateLabValue[] = ['Duong tinh', 'Am tinh', 'Chua lam'];
export const binaryLabValues: readonly BinaryLabValue[] = ['Duong tinh', 'Am tinh'];

export const triStateLabels: Record<TriStateLabValue, string> = {
  'Duong tinh': 'Dương tính',
  'Am tinh': 'Âm tính',
  'Chua lam': 'Chưa làm',
};

export const binaryLabels: Record<BinaryLabValue, string> = {
  'Duong tinh': 'Dương tính',
  'Am tinh': 'Âm tính',
};

export const validationErrorMessage = 'Kiểm tra giá trị ASST và loại phiên.';
export const labsFreshness = 5 * 60 * 1000;
export const labsRetention = 24 * 60 * 60 * 1000;

export function resolveLabsSource(authSource: 'remote' | 'mock', explicit?: string): LabsSourceMode {
  const normalized = explicit?.trim().toLowerCase();
  if (normalized === 'off') return 'off';
  if (normalized === 'remote' || normalized === 'mock') return normalized;
  return authSource;
}

export function canReadLabs(role: string): boolean {
  return role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
}

export function canWriteLabResults(role: string): boolean {
  return role === 'bac_si' || role === 'admin';
}

export function validPositiveId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return false;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0;
}

export function normalizeId(value: unknown): string | undefined {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) return undefined;
    return String(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return validPositiveId(trimmed) ? trimmed : undefined;
  }
  return undefined;
}

export function toSafeIntId(id: string): number {
  if (!validPositiveId(id)) throw new LabsError('validation', '2003');
  return Number(id);
}

export type LabIssue =
  | 'validation'
  | 'subtype-mismatch'
  | 'asst-invalid'
  | 'not-found-result'
  | 'missing'
  | 'forbidden'
  | 'expired'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'uncertain'
  | 'timeout'
  | 'server'
  | 'data'
  | 'unsupported'
  | 'storage'
  | 'scope';

export class LabsError extends Error {
  readonly issue: LabIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: LabIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export type LabFieldSpec = {
  key: keyof LabResult;
  wireKey: string;
  stt?: number;
  label: string;
  unit?: string;
  group: 'common' | 'CAP' | 'MAN';
  inputType: 'number' | 'triState' | 'binary' | 'text' | 'multiline';
  hisReadOnly?: boolean;
  computedReadOnly?: boolean;
};

/** Complete clinical metadata for STT 137–156 plus CAP DTO fields & DB-computed ratios. */
export const labFields: readonly LabFieldSpec[] = [
  // Doctor-editable MAN fields (STT 137–141)
  { key: 'testHuyetThanhTuThan', wireKey: 'autologous_serum_skin_test_result', stt: 137, label: 'Test huyết thanh tự thân (ASST)', group: 'MAN', inputType: 'triState' },
  { key: 'asstDuongKinhMm', wireKey: 'asst_wheal_diameter_mm', stt: 138, label: 'Đường kính sẩn phù ASST', unit: 'mm', group: 'MAN', inputType: 'number' },
  { key: 'batKetQua', wireKey: 'basophil_activation_test_result', stt: 139, label: 'Basophil Activation Test (BAT)', group: 'MAN', inputType: 'triState' },
  { key: 'igeKhangTpoKetQua', wireKey: 'anti_tpo_ige_result', stt: 140, label: 'IgE kháng TPO (định tính)', group: 'MAN', inputType: 'triState' },
  { key: 'igeKhangIl24KetQua', wireKey: 'anti_il24_ige_result', stt: 141, label: 'IgE kháng IL-24', group: 'MAN', inputType: 'triState' },
  // Common doctor-editable fields (STT 142, 156)
  { key: 'canLamSangKhacGhiChu', wireKey: 'other_lab_notes', stt: 142, label: '5.2. Cận lâm sàng khác (ghi chú tự do)', group: 'common', inputType: 'multiline' },
  { key: 'xetNghiemKhac', wireKey: 'other_tests', stt: 156, label: 'Xét nghiệm khác', group: 'common', inputType: 'text' },
  // HIS read-only common fields (STT 143, 146, 152)
  { key: 'wbc', wireKey: 'wbc', stt: 143, label: 'WBC', unit: 'G/L', group: 'common', inputType: 'number', hisReadOnly: true },
  { key: 'crp', wireKey: 'crp', stt: 146, label: 'CRP', unit: 'mg/L', group: 'common', inputType: 'number', hisReadOnly: true },
  { key: 'igeToanPhan', wireKey: 'total_ige', stt: 152, label: 'IgE toàn phần', unit: 'IU/mL', group: 'common', inputType: 'number', hisReadOnly: true },
  // HIS read-only MAN fields (STT 144, 145, 147–151, 153–155)
  { key: 'eo', wireKey: 'eosinophils', stt: 144, label: 'EO', unit: 'G/L', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'baBachCau', wireKey: 'basophils', stt: 145, label: 'BA', unit: 'G/L', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'mauLang1h', wireKey: 'esr_1h', stt: 147, label: 'Máu lắng - 1h', unit: 'mm', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'mauLang2h', wireKey: 'esr_2h', stt: 148, label: 'Máu lắng - 2h', unit: 'mm', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'ft3', wireKey: 'ft3', stt: 149, label: 'FT3', unit: 'pmol/L', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'ft4', wireKey: 'ft4', stt: 150, label: 'FT4', unit: 'pmol/L', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'tsh', wireKey: 'tsh', stt: 151, label: 'TSH', unit: 'μU/mL', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'antiTpo', wireKey: 'anti_tpo', stt: 153, label: 'Anti-TPO định lượng', unit: 'IU/mL', group: 'MAN', inputType: 'number', hisReadOnly: true },
  { key: 'anaHep2', wireKey: 'ana_hep2_result', stt: 154, label: 'ANA Hep2', group: 'MAN', inputType: 'binary', hisReadOnly: true },
  { key: 'sieuAmTuyenGiap', wireKey: 'thyroid_ultrasound', stt: 155, label: 'Siêu âm tuyến giáp (mô tả)', group: 'MAN', inputType: 'text', hisReadOnly: true },
  // CAP-only DTO fields (doctor-editable) + computed ratios (read-only)
  { key: 'lym', wireKey: 'lymphocytes', label: 'Lymphocytes (LYM)', unit: 'G/L', group: 'CAP', inputType: 'number' },
  { key: 'neu', wireKey: 'neutrophils', label: 'Neutrophils (NEU)', unit: 'G/L', group: 'CAP', inputType: 'number' },
  { key: 'plt', wireKey: 'platelets', label: 'Platelets (PLT)', unit: 'G/L', group: 'CAP', inputType: 'number' },
  { key: 'tryptaseCap', wireKey: 'acute_tryptase', label: 'Tryptase cấp', unit: 'μg/L', group: 'CAP', inputType: 'number' },
  { key: 'tryptaseNen', wireKey: 'baseline_tryptase', label: 'Tryptase nền', unit: 'μg/L', group: 'CAP', inputType: 'number' },
  { key: 'nlr', wireKey: 'nlr', label: 'Tỷ lệ NLR (NEU/LYM)', group: 'CAP', inputType: 'number', computedReadOnly: true },
  { key: 'plr', wireKey: 'plr', label: 'Tỷ lệ PLR (PLT/LYM)', group: 'CAP', inputType: 'number', computedReadOnly: true },
];

export type LabResult = {
  labResultId: string;
  recordId: string | null;
  phienKhamId: string;
  loai: LabSubtype;
  // Common
  wbc: number | null;
  crp: number | null;
  igeToanPhan: number | null;
  xetNghiemKhac: string | null;
  canLamSangKhacGhiChu: string | null;
  thoiDiemThucHien: string | null;
  // CAP
  lym: number | null;
  neu: number | null;
  plt: number | null;
  tryptaseCap: number | null;
  tryptaseNen: number | null;
  nlr: number | null;
  plr: number | null;
  // MAN
  testHuyetThanhTuThan: TriStateLabValue | null;
  igeKhangTpoKetQua: TriStateLabValue | null;
  batKetQua: TriStateLabValue | null;
  igeKhangIl24KetQua: TriStateLabValue | null;
  anaHep2: BinaryLabValue | null;
  asstDuongKinhMm: number | null;
  eo: number | null;
  baBachCau: number | null;
  antiTpo: number | null;
  tsh: number | null;
  ft4: number | null;
  ft3: number | null;
  mauLang2h: number | null;
  mauLang1h: number | null;
  sieuAmTuyenGiap: string | null;
};

export type LabDraft = {
  // Common editable
  canLamSangKhacGhiChu: string;
  xetNghiemKhac: string;
  // MAN editable
  testHuyetThanhTuThan: TriStateLabValue | '';
  asstDuongKinhMm: string;
  batKetQua: TriStateLabValue | '';
  igeKhangTpoKetQua: TriStateLabValue | '';
  igeKhangIl24KetQua: TriStateLabValue | '';
  // CAP editable
  lym: string;
  neu: string;
  plt: string;
  tryptaseCap: string;
  tryptaseNen: string;
};

export const emptyLabDraft = (): LabDraft => ({
  canLamSangKhacGhiChu: '',
  xetNghiemKhac: '',
  testHuyetThanhTuThan: '',
  asstDuongKinhMm: '',
  batKetQua: '',
  igeKhangTpoKetQua: '',
  igeKhangIl24KetQua: '',
  lym: '',
  neu: '',
  plt: '',
  tryptaseCap: '',
  tryptaseNen: '',
});

export function draftFromResult(result: LabResult | null | undefined): LabDraft {
  if (!result) return emptyLabDraft();
  const numStr = (value: number | null) => (value === null ? '' : String(value));
  return {
    canLamSangKhacGhiChu: result.canLamSangKhacGhiChu ?? '',
    xetNghiemKhac: result.xetNghiemKhac ?? '',
    testHuyetThanhTuThan: result.testHuyetThanhTuThan ?? '',
    asstDuongKinhMm: result.testHuyetThanhTuThan === 'Duong tinh' ? numStr(result.asstDuongKinhMm) : '',
    batKetQua: result.batKetQua ?? '',
    igeKhangTpoKetQua: result.igeKhangTpoKetQua ?? '',
    igeKhangIl24KetQua: result.igeKhangIl24KetQua ?? '',
    lym: numStr(result.lym),
    neu: numStr(result.neu),
    plt: numStr(result.plt),
    tryptaseCap: numStr(result.tryptaseCap),
    tryptaseNen: numStr(result.tryptaseNen),
  };
}

export type UpsertLabWireBody = {
  record_id: number;
  exam_id: number;
  wbc?: number;
  crp?: number;
  total_ige?: number;
  other_tests?: string;
  other_lab_notes?: string;
  performed_at?: string;
  // CAP
  lymphocytes?: number;
  neutrophils?: number;
  platelets?: number;
  acute_tryptase?: number;
  baseline_tryptase?: number;
  // MAN
  autologous_serum_skin_test_result?: TriStateLabValue;
  anti_tpo_ige_result?: TriStateLabValue;
  basophil_activation_test_result?: TriStateLabValue;
  anti_il24_ige_result?: TriStateLabValue;
  ana_hep2_result?: BinaryLabValue;
  asst_wheal_diameter_mm?: number;
  eosinophils?: number;
  basophils?: number;
  anti_tpo?: number;
  tsh?: number;
  ft4?: number;
  ft3?: number;
  esr_2h?: number;
  esr_1h?: number;
  thyroid_ultrasound?: string;
};

export type LabTarget = {
  examId: string;
  recordId?: string;
  subtype?: LabSubtype;
  patientId?: string;
  assignedDoctorId?: string;
  origin?: 'encounters' | 'medical-records' | 'link';
};

export type LabProof = {
  examId: string;
  recordId?: string;
  subtype?: LabSubtype;
  patientId?: string;
  personId?: string;
  assignedDoctorId?: string;
  verifiedAt: number;
};

export type LabsScope = {
  accountId: string;
  role: string;
  personId?: string;
  source: 'remote' | 'mock';
  environment: string;
};

export type LabsAccess = ProfileAccess;

export interface LabsSource {
  getLabResults(access: LabsAccess, scope: LabsScope, examId: string, signal: AbortSignal): Promise<Reply>;
  upsertLabResults(access: LabsAccess, scope: LabsScope, body: UpsertLabWireBody, signal: AbortSignal): Promise<Reply>;
}

export function isTriStateLabValue(value: unknown): value is TriStateLabValue {
  return typeof value === 'string' && (triStateLabValues as readonly string[]).includes(value);
}

export function isBinaryLabValue(value: unknown): value is BinaryLabValue {
  return typeof value === 'string' && (binaryLabValues as readonly string[]).includes(value);
}

export function isLabSubtype(value: unknown): value is LabSubtype {
  return value === 'CAP' || value === 'MAN';
}

function parseNonNegativeInput(raw: string): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const normalized = trimmed.replace(',', '.');
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return { ok: false };
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return { ok: false };
  return { ok: true, value: num };
}

export type LabValidationResult =
  | {
      ok: true;
      parsed: {
        canLamSangKhacGhiChu: string | null;
        xetNghiemKhac: string | null;
        testHuyetThanhTuThan: TriStateLabValue | null;
        asstDuongKinhMm: number | null;
        batKetQua: TriStateLabValue | null;
        igeKhangTpoKetQua: TriStateLabValue | null;
        igeKhangIl24KetQua: TriStateLabValue | null;
        lym: number | null;
        neu: number | null;
        plt: number | null;
        tryptaseCap: number | null;
        tryptaseNen: number | null;
      };
    }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

export function validateLabDraft(subtype: LabSubtype, draft: LabDraft): LabValidationResult {
  const fieldErrors: Record<string, string> = {};
  const textOrNull = (value: string) => {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  };

  let testHuyetThanhTuThan: TriStateLabValue | null = null;
  let asstDuongKinhMm: number | null = null;
  let batKetQua: TriStateLabValue | null = null;
  let igeKhangTpoKetQua: TriStateLabValue | null = null;
  let igeKhangIl24KetQua: TriStateLabValue | null = null;
  let lym: number | null = null;
  let neu: number | null = null;
  let plt: number | null = null;
  let tryptaseCap: number | null = null;
  let tryptaseNen: number | null = null;

  if (subtype === 'MAN') {
    const checkTri = (key: string, value: string): TriStateLabValue | null => {
      if (!value) return null;
      if (!isTriStateLabValue(value)) {
        fieldErrors[key] = 'Giá trị lựa chọn không hợp lệ.';
        return null;
      }
      return value;
    };
    testHuyetThanhTuThan = checkTri('testHuyetThanhTuThan', draft.testHuyetThanhTuThan);
    batKetQua = checkTri('batKetQua', draft.batKetQua);
    igeKhangTpoKetQua = checkTri('igeKhangTpoKetQua', draft.igeKhangTpoKetQua);
    igeKhangIl24KetQua = checkTri('igeKhangIl24KetQua', draft.igeKhangIl24KetQua);

    const parsedAsst = parseNonNegativeInput(draft.asstDuongKinhMm);
    if (!parsedAsst.ok) {
      fieldErrors.asstDuongKinhMm = 'Đường kính ASST phải là số không âm.';
    } else if (parsedAsst.value !== null && testHuyetThanhTuThan !== 'Duong tinh') {
      fieldErrors.asstDuongKinhMm = 'Chỉ nhập đường kính ASST khi test huyết thanh dương tính.';
    } else {
      asstDuongKinhMm = parsedAsst.value;
    }
  } else {
    const capNums: [keyof LabDraft, (v: number | null) => void][] = [
      ['lym', (v) => { lym = v; }],
      ['neu', (v) => { neu = v; }],
      ['plt', (v) => { plt = v; }],
      ['tryptaseCap', (v) => { tryptaseCap = v; }],
      ['tryptaseNen', (v) => { tryptaseNen = v; }],
    ];
    for (const [key, assign] of capNums) {
      const res = parseNonNegativeInput(draft[key]);
      if (!res.ok) fieldErrors[key] = 'Giá trị phải là số không âm.';
      else assign(res.value);
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: validationErrorMessage, fieldErrors };
  }

  return {
    ok: true,
    parsed: {
      canLamSangKhacGhiChu: textOrNull(draft.canLamSangKhacGhiChu),
      xetNghiemKhac: textOrNull(draft.xetNghiemKhac),
      testHuyetThanhTuThan,
      asstDuongKinhMm,
      batKetQua,
      igeKhangTpoKetQua,
      igeKhangIl24KetQua,
      lym,
      neu,
      plt,
      tryptaseCap,
      tryptaseNen,
    },
  };
}

/**
 * Builds PUT /api/v1/lab-results payload.
 * Preserves confirmed HIS read-only fields because LabResultServiceImpl.upsertLabResults replaces the entire row.
 * Never sends lab_result_id, loai, nlr, plr, or foreign-subtype fields.
 */
export function buildUpsertWireBody(
  recordId: string,
  examId: string,
  subtype: LabSubtype,
  draft: LabDraft,
  confirmed?: LabResult | null,
): UpsertLabWireBody {
  const checked = validateLabDraft(subtype, draft);
  if (!checked.ok) throw new LabsError('validation', '2003');
  const { parsed } = checked;

  const body: UpsertLabWireBody = {
    record_id: toSafeIntId(recordId),
    exam_id: toSafeIntId(examId),
  };

  // Preserve confirmed common HIS fields & performed timestamp
  if (confirmed) {
    if (confirmed.wbc !== null) body.wbc = confirmed.wbc;
    if (confirmed.crp !== null) body.crp = confirmed.crp;
    if (confirmed.igeToanPhan !== null) body.total_ige = confirmed.igeToanPhan;
    if (confirmed.thoiDiemThucHien !== null) body.performed_at = confirmed.thoiDiemThucHien;
  }

  if (parsed.canLamSangKhacGhiChu !== null) body.other_lab_notes = parsed.canLamSangKhacGhiChu;
  if (parsed.xetNghiemKhac !== null) body.other_tests = parsed.xetNghiemKhac;

  if (subtype === 'CAP') {
    if (parsed.lym !== null) body.lymphocytes = parsed.lym;
    if (parsed.neu !== null) body.neutrophils = parsed.neu;
    if (parsed.plt !== null) body.platelets = parsed.plt;
    if (parsed.tryptaseCap !== null) body.acute_tryptase = parsed.tryptaseCap;
    if (parsed.tryptaseNen !== null) body.baseline_tryptase = parsed.tryptaseNen;
  } else {
    // Preserve confirmed MAN HIS fields
    if (confirmed && confirmed.loai === 'MAN') {
      if (confirmed.eo !== null) body.eosinophils = confirmed.eo;
      if (confirmed.baBachCau !== null) body.basophils = confirmed.baBachCau;
      if (confirmed.mauLang1h !== null) body.esr_1h = confirmed.mauLang1h;
      if (confirmed.mauLang2h !== null) body.esr_2h = confirmed.mauLang2h;
      if (confirmed.ft3 !== null) body.ft3 = confirmed.ft3;
      if (confirmed.ft4 !== null) body.ft4 = confirmed.ft4;
      if (confirmed.tsh !== null) body.tsh = confirmed.tsh;
      if (confirmed.antiTpo !== null) body.anti_tpo = confirmed.antiTpo;
      if (confirmed.anaHep2 !== null) body.ana_hep2_result = confirmed.anaHep2;
      if (confirmed.sieuAmTuyenGiap !== null) body.thyroid_ultrasound = confirmed.sieuAmTuyenGiap;
    }
    if (parsed.testHuyetThanhTuThan !== null) body.autologous_serum_skin_test_result = parsed.testHuyetThanhTuThan;
    if (parsed.testHuyetThanhTuThan === 'Duong tinh' && parsed.asstDuongKinhMm !== null) {
      body.asst_wheal_diameter_mm = parsed.asstDuongKinhMm;
    }
    if (parsed.batKetQua !== null) body.basophil_activation_test_result = parsed.batKetQua;
    if (parsed.igeKhangTpoKetQua !== null) body.anti_tpo_ige_result = parsed.igeKhangTpoKetQua;
    if (parsed.igeKhangIl24KetQua !== null) body.anti_il24_ige_result = parsed.igeKhangIl24KetQua;
  }

  return body;
}

function optionalNonNegativeNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) throw new LabsError('data');
  return raw;
}

function optionalString(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') throw new LabsError('data');
  return raw;
}

function optionalTriState(raw: unknown): TriStateLabValue | null {
  if (raw === undefined || raw === null) return null;
  if (!isTriStateLabValue(raw)) throw new LabsError('data');
  return raw;
}

function optionalBinary(raw: unknown): BinaryLabValue | null {
  if (raw === undefined || raw === null) return null;
  if (!isBinaryLabValue(raw)) throw new LabsError('data');
  return raw;
}

export function parseLabResult(raw: unknown): LabResult {
  if (!isObject(raw)) throw new LabsError('data');
  const labResultId = normalizeId(raw.lab_result_id);
  const phienKhamId = normalizeId((raw.exam_id ?? raw.phien_kham_id));
  const recordId = raw.record_id === undefined || raw.record_id === null ? null : normalizeId(raw.record_id);
  const loai = raw.loai;
  if (!labResultId || !phienKhamId || (raw.record_id != null && !recordId) || !isLabSubtype(loai)) {
    throw new LabsError('data');
  }
  const thoiDiemThucHien = optionalString((raw.performed_at ?? raw.thoi_diem_thuc_hien));
  if (thoiDiemThucHien !== null && !Number.isFinite(Date.parse(thoiDiemThucHien))) {
    throw new LabsError('data');
  }

  return {
    labResultId,
    recordId: recordId ?? null,
    phienKhamId,
    loai,
    wbc: optionalNonNegativeNumber(raw.wbc),
    crp: optionalNonNegativeNumber(raw.crp),
    igeToanPhan: optionalNonNegativeNumber((raw.total_ige ?? raw.ige_toan_phan)),
    xetNghiemKhac: optionalString((raw.other_tests ?? raw.xet_nghiem_khac)),
    canLamSangKhacGhiChu: optionalString((raw.other_lab_notes ?? raw.can_lam_sang_khac_ghi_chu)),
    thoiDiemThucHien,
    lym: optionalNonNegativeNumber((raw.lymphocytes ?? raw.lym)),
    neu: optionalNonNegativeNumber((raw.neutrophils ?? raw.neu)),
    plt: optionalNonNegativeNumber((raw.platelets ?? raw.plt)),
    tryptaseCap: optionalNonNegativeNumber((raw.acute_tryptase ?? raw.tryptase_cap)),
    tryptaseNen: optionalNonNegativeNumber((raw.baseline_tryptase ?? raw.tryptase_nen)),
    nlr: optionalNonNegativeNumber(raw.nlr),
    plr: optionalNonNegativeNumber(raw.plr),
    testHuyetThanhTuThan: optionalTriState((raw.autologous_serum_skin_test_result ?? raw.test_huyet_thanh_tu_than)),
    igeKhangTpoKetQua: optionalTriState((raw.anti_tpo_ige_result ?? raw.ige_khang_tpo_ket_qua)),
    batKetQua: optionalTriState((raw.basophil_activation_test_result ?? raw.bat_ket_qua)),
    igeKhangIl24KetQua: optionalTriState((raw.anti_il24_ige_result ?? raw.ige_khang_il24_ket_qua)),
    anaHep2: optionalBinary((raw.ana_hep2_result ?? raw.ana_hep2)),
    asstDuongKinhMm: optionalNonNegativeNumber((raw.asst_wheal_diameter_mm ?? raw.asst_duong_kinh_mm)),
    eo: optionalNonNegativeNumber((raw.eosinophils ?? raw.eo)),
    baBachCau: optionalNonNegativeNumber((raw.basophils ?? raw.ba_bach_cau)),
    antiTpo: optionalNonNegativeNumber(raw.anti_tpo),
    tsh: optionalNonNegativeNumber(raw.tsh),
    ft4: optionalNonNegativeNumber(raw.ft4),
    ft3: optionalNonNegativeNumber(raw.ft3),
    mauLang2h: optionalNonNegativeNumber((raw.esr_2h ?? raw.mau_lang_2h)),
    mauLang1h: optionalNonNegativeNumber((raw.esr_1h ?? raw.mau_lang_1h)),
    sieuAmTuyenGiap: optionalString((raw.thyroid_ultrasound ?? raw.sieu_am_tuyen_giap)),
  };
}

export function formatLabValue(spec: LabFieldSpec, result: LabResult | null | undefined): string {
  if (!result) return 'Chưa có dữ liệu';
  const raw = result[spec.key];
  if (raw === null || raw === undefined || raw === '') return 'Chưa có dữ liệu';
  if (spec.inputType === 'triState' && isTriStateLabValue(raw)) return triStateLabels[raw];
  if (spec.inputType === 'binary' && isBinaryLabValue(raw)) return binaryLabels[raw];
  if (typeof raw === 'number') return spec.unit ? `${raw} ${spec.unit}` : String(raw);
  return String(raw);
}
