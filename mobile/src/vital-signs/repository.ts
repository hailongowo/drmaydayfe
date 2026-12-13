import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  buildAddVitalSignsBody, isValidIsoOffsetDateTime, normalizeExamIdInput, normalizeId,
  VitalSignsError,
} from './contracts.ts';
import type {
  AddVitalSignInput, VitalSignEntry, VitalSignsAccess, VitalSignsScope, VitalSignsSource,
} from './contracts.ts';

function optionalPositiveInt(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new VitalSignsError('data');
  }
  return value;
}

function optionalSpo2(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  const num = typeof value === 'string' && /^-?\d+(?:\.\d+)?$/.test(value.trim())
    ? Number(value.trim())
    : value;
  if (typeof num !== 'number' || !Number.isFinite(num) || num < 0 || num > 100) {
    throw new VitalSignsError('data');
  }
  return num;
}

function optionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') throw new VitalSignsError('data');
  return value;
}

function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new VitalSignsError('data');
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function readVitalSign(raw: unknown, cached = false): VitalSignEntry {
  if (!isObject(raw)) throw new VitalSignsError('data');
  const vitalSignId = normalizeId(cached ? raw.vitalSignId : raw.vital_sign_id);
  const examId = normalizeId(cached ? raw.examId : raw.exam_id);
  const timestamp = cached ? raw.thoiDiemDo : raw.measured_at ?? raw.thoi_diem_do;
  if (typeof timestamp !== 'string' || !isValidIsoOffsetDateTime(timestamp)) {
    throw new VitalSignsError('data');
  }

  const machLanPhut = optionalPositiveInt(cached ? raw.machLanPhut : raw.heart_rate ?? raw.mach_lan_phut);
  const huyetApTamThu = optionalPositiveInt(cached ? raw.huyetApTamThu : raw.systolic_blood_pressure ?? raw.huyet_ap_tam_thu);
  const huyetApTamTruong = optionalPositiveInt(cached ? raw.huyetApTamTruong : raw.diastolic_blood_pressure ?? raw.huyet_ap_tam_truong);
  const nhipThoLanPhut = optionalPositiveInt(cached ? raw.nhipThoLanPhut : raw.respiratory_rate ?? raw.nhip_tho_lan_phut);
  const spo2PhanTram = optionalSpo2(cached ? raw.spo2PhanTram : raw.oxygen_saturation ?? raw.spo2_phan_tram);
  const coBatThuongCoQuan = optionalBoolean(cached ? raw.coBatThuongCoQuan : raw.co_bat_thuong_co_quan);
  const batThuongCoQuanGhiRo = optionalString(cached ? raw.batThuongCoQuanGhiRo : raw.bat_thuong_co_quan_ghi_ro);

  return {
    vitalSignId,
    examId,
    thoiDiemDo: timestamp,
    ...(machLanPhut !== undefined ? { machLanPhut } : {}),
    ...(huyetApTamThu !== undefined ? { huyetApTamThu } : {}),
    ...(huyetApTamTruong !== undefined ? { huyetApTamTruong } : {}),
    ...(nhipThoLanPhut !== undefined ? { nhipThoLanPhut } : {}),
    ...(spo2PhanTram !== undefined ? { spo2PhanTram } : {}),
    ...(coBatThuongCoQuan !== undefined ? { coBatThuongCoQuan } : {}),
    ...(batThuongCoQuanGhiRo !== undefined ? { batThuongCoQuanGhiRo } : {}),
  };
}

function readReplyError(reply: Reply): VitalSignsError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (
    reply.status === 401
    || code === '1002' || code === '1007' || code === '1008'
    || code === '3001' || code === '3002' || code === '3003'
  ) {
    return new VitalSignsError('expired', code);
  }
  if (reply.status === 403 || code === '1003' || code === '3102' || code === '3106') {
    return new VitalSignsError('forbidden', code);
  }
  if (reply.status === 404 || code === '1004' || code === '2006' || code === '5008') {
    return new VitalSignsError('missing', code);
  }
  if (
    reply.status === 400
    || code === '1001' || code === '1005' || code === '1009' || code === '1010'
    || code === '2001' || code === '2002' || code === '2003'
  ) {
    return new VitalSignsError('validation', code);
  }
  if (
    reply.status >= 500
    || code === '1006' || code === '1011' || code === '1012'
    || code === '9999'
  ) {
    return new VitalSignsError('server', code);
  }
  return new VitalSignsError('data', code);
}

export class VitalSignsRepository {
  private readonly source: VitalSignsSource;

  constructor(source: VitalSignsSource) {
    this.source = source;
  }

  async getList(
    access: VitalSignsAccess,
    scope: VitalSignsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<VitalSignEntry[]> {
    const normalizedExamId = normalizeExamIdInput(examId);
    const reply = await this.source.getListVitalSigns(access, scope, normalizedExamId, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    if (!Array.isArray(reply.body.data)) {
      throw new VitalSignsError('data');
    }
    return reply.body.data
      .map((item) => readVitalSign(item, false))
      .sort((a, b) => Date.parse(a.thoiDiemDo) - Date.parse(b.thoiDiemDo));
  }

  async add(
    access: VitalSignsAccess,
    scope: VitalSignsScope,
    input: AddVitalSignInput,
    signal: AbortSignal,
  ): Promise<VitalSignEntry> {
    const body = buildAddVitalSignsBody(input);
    const reply = await this.source.addVitalSigns(access, scope, body, signal);
    if (reply.status !== 201 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    return readVitalSign(reply.body.data, false);
  }
}
