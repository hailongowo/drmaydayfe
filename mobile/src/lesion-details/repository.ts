import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  buildAddLesionDetailsBulkBody, buildUpdateLesionDetailBody, buildWhealCharacteristicBody,
  LesionDetailsError, normalizeExamIdInput, normalizeSubtype,
} from './contracts.ts';
import type {
  LesionDetailEntry, LesionDetailRowInput, LesionDetailsAccess, LesionDetailsScope,
  LesionDetailsSource, LesionSubtype, WhealCharacteristic, WhealCharacteristicInput,
} from './contracts.ts';

export function normalizeId(raw: unknown): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length > 0) return trimmed;
  }
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) {
    return String(raw);
  }
  throw new LesionDetailsError('data');
}

function optionalString(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') throw new LesionDetailsError('data');
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function optionalId(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  return normalizeId(raw);
}

function optionalNumber(raw: unknown, allowZero: boolean): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const num = typeof raw === 'string' && /^-?\d+(?:\.\d+)?$/.test(raw.trim())
    ? Number(raw.trim())
    : raw;
  if (typeof num !== 'number' || !Number.isFinite(num)) throw new LesionDetailsError('data');
  if (allowZero ? num < 0 : num <= 0) throw new LesionDetailsError('data');
  return num;
}

export function readLesionDetail(raw: unknown, cached = false): LesionDetailEntry {
  if (!isObject(raw)) throw new LesionDetailsError('data');
  const lesionDetailId = normalizeId(cached ? raw.lesionDetailId : raw.lesion_detail_id);
  const examId = normalizeId(cached ? raw.examId : raw.exam_id);
  const subtypeRaw = cached ? raw.loaiBenhAn : raw.record_type ?? raw.loai_benh_an;
  if (typeof subtypeRaw !== 'string') throw new LesionDetailsError('data');
  const upper = subtypeRaw.trim().toUpperCase();
  if (upper !== 'CAP' && upper !== 'MAN') throw new LesionDetailsError('data');
  const loaiBenhAn: LesionSubtype = upper;

  const viTriTonThuong = optionalString(cached ? raw.viTriTonThuong : raw.location ?? raw.vi_tri_ton_thuong);
  const loaiTonThuong = optionalString(cached ? raw.loaiTonThuong : raw.lesion_type ?? raw.loai_ton_thuong);
  const kichThuocMm = optionalNumber(cached ? raw.kichThuocMm : raw.maximum_size_mm ?? raw.kich_thuoc_mm, false);
  const mauSac = optionalString(cached ? raw.mauSac : raw.other_lesion_type ?? raw.mau_sac);
  const thoiGianTonTaiGio = optionalNumber(cached ? raw.thoiGianTonTaiGio : raw.average_duration ?? raw.thoi_gian_ton_tai_gio, true);
  const moTaChiTiet = optionalString(cached ? raw.moTaChiTiet : raw.special_location_details ?? raw.mo_ta_chi_tiet);

  const maDacDiemSanPhu = optionalId(cached ? raw.maDacDiemSanPhu : raw.wheal_characteristic_id ?? raw.ma_dac_diem_san_phu);
  const tenDacDiem = optionalString(cached ? raw.tenDacDiem : raw.wheal_characteristic_name ?? raw.ten_dac_diem);
  const giaTriGhiNhan = optionalString(cached ? raw.giaTriGhiNhan : raw.gia_tri_ghi_nhan);
  const viTriGhiNhan = optionalString(cached ? raw.viTriGhiNhan : raw.vi_tri_ghi_nhan);
  const ghiChu = optionalString(cached ? raw.ghiChu : raw.ghi_chu);

  return {
    lesionDetailId,
    examId,
    loaiBenhAn,
    ...(viTriTonThuong !== undefined ? { viTriTonThuong } : {}),
    ...(loaiTonThuong !== undefined ? { loaiTonThuong } : {}),
    ...(kichThuocMm !== undefined ? { kichThuocMm } : {}),
    ...(mauSac !== undefined ? { mauSac } : {}),
    ...(thoiGianTonTaiGio !== undefined ? { thoiGianTonTaiGio } : {}),
    ...(moTaChiTiet !== undefined ? { moTaChiTiet } : {}),
    ...(maDacDiemSanPhu !== undefined ? { maDacDiemSanPhu } : {}),
    ...(tenDacDiem !== undefined ? { tenDacDiem } : {}),
    ...(giaTriGhiNhan !== undefined ? { giaTriGhiNhan } : {}),
    ...(viTriGhiNhan !== undefined ? { viTriGhiNhan } : {}),
    ...(ghiChu !== undefined ? { ghiChu } : {}),
  };
}

export function readWhealCharacteristic(raw: unknown, cached = false): WhealCharacteristic {
  if (!isObject(raw)) throw new LesionDetailsError('data');
  const maDacDiemSanPhu = normalizeId(cached ? raw.maDacDiemSanPhu : raw.wheal_characteristic_id ?? raw.ma_dac_diem_san_phu);
  const tenRaw = cached ? raw.tenDacDiem : raw.characteristic_name ?? raw.ten_dac_diem;
  if (typeof tenRaw !== 'string' || !tenRaw.trim()) throw new LesionDetailsError('data');
  const moTa = optionalString(cached ? raw.moTa : raw.description ?? raw.mo_ta);
  return {
    maDacDiemSanPhu,
    tenDacDiem: tenRaw.trim(),
    ...(moTa !== undefined ? { moTa } : {}),
  };
}

function readReplyError(reply: Reply): LesionDetailsError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (
    reply.status === 401
    || code === '1002' || code === '1007' || code === '1008'
    || code === '3001' || code === '3002' || code === '3003'
  ) {
    return new LesionDetailsError('expired', code);
  }
  if (reply.status === 403 || code === '1003' || code === '3102' || code === '3106') {
    return new LesionDetailsError('forbidden', code);
  }
  if (reply.status === 404 || code === '1004' || code === '2006' || code === '5008' || code === '7010') {
    return new LesionDetailsError('missing', code);
  }
  if (reply.status === 409 || code === '1005' || code === '2005' || code === '4007' || code === '4008') {
    return new LesionDetailsError('conflict', code);
  }
  if (
    reply.status === 400
    || code === '1001' || code === '1009' || code === '1010'
    || code === '2001' || code === '2002' || code === '2003'
  ) {
    return new LesionDetailsError('validation', code);
  }
  if (
    reply.status >= 500
    || code === '1006' || code === '1011' || code === '1012'
    || code === '9999'
  ) {
    return new LesionDetailsError('server', code);
  }
  return new LesionDetailsError('data', code);
}

export class LesionDetailsRepository {
  private readonly source: LesionDetailsSource;

  constructor(source: LesionDetailsSource) {
    this.source = source;
  }

  async getList(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    examId: string,
    signal: AbortSignal,
  ): Promise<LesionDetailEntry[]> {
    const normalizedExamId = normalizeExamIdInput(examId);
    const reply = await this.source.getListLesionDetails(access, scope, normalizedExamId, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    if (!Array.isArray(reply.body.data)) {
      throw new LesionDetailsError('data');
    }
    return reply.body.data.map((item) => readLesionDetail(item, false));
  }

  async addBulk(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    examId: string,
    subtype: LesionSubtype,
    rows: LesionDetailRowInput[],
    knownWhealIds: ReadonlySet<string> | undefined,
    signal: AbortSignal,
  ): Promise<LesionDetailEntry[]> {
    const body = buildAddLesionDetailsBulkBody(examId, subtype, rows, knownWhealIds);
    const reply = await this.source.addLesionDetailsBulk(access, scope, body, signal);
    if (reply.status !== 201 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    if (!Array.isArray(reply.body.data)) {
      throw new LesionDetailsError('data');
    }
    return reply.body.data.map((item) => readLesionDetail(item, false));
  }

  async update(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    subtype: LesionSubtype,
    row: LesionDetailRowInput,
    knownWhealIds: ReadonlySet<string> | undefined,
    signal: AbortSignal,
  ): Promise<LesionDetailEntry> {
    const normalizedId = normalizeId(id);
    const normalizedSubtype = normalizeSubtype(subtype);
    const body = buildUpdateLesionDetailBody(normalizedSubtype, row, knownWhealIds);
    const reply = await this.source.updateLesionDetail(
      access, scope, normalizedId, normalizedSubtype, body, signal,
    );
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    return readLesionDetail(reply.body.data, false);
  }

  async remove(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    subtype: LesionSubtype,
    signal: AbortSignal,
  ): Promise<void> {
    const normalizedId = normalizeId(id);
    const normalizedSubtype = normalizeSubtype(subtype);
    const reply = await this.source.deleteLesionDetail(
      access, scope, normalizedId, normalizedSubtype, signal,
    );
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
  }

  async listWhealCatalog(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    signal: AbortSignal,
  ): Promise<WhealCharacteristic[]> {
    const reply = await this.source.listWhealCharacteristics(access, scope, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    if (!Array.isArray(reply.body.data)) {
      throw new LesionDetailsError('data');
    }
    return reply.body.data.map((item) => readWhealCharacteristic(item, false));
  }

  async createWheal(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    input: WhealCharacteristicInput,
    signal: AbortSignal,
  ): Promise<WhealCharacteristic> {
    const body = buildWhealCharacteristicBody(input);
    const reply = await this.source.createWhealCharacteristic(access, scope, body, signal);
    if (reply.status !== 201 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    return readWhealCharacteristic(reply.body.data, false);
  }

  async updateWheal(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    input: WhealCharacteristicInput,
    signal: AbortSignal,
  ): Promise<WhealCharacteristic> {
    const normalizedId = normalizeId(id);
    const body = buildWhealCharacteristicBody(input);
    const reply = await this.source.updateWhealCharacteristic(access, scope, normalizedId, body, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
    return readWhealCharacteristic(reply.body.data, false);
  }

  async deleteWheal(
    access: LesionDetailsAccess,
    scope: LesionDetailsScope,
    id: string,
    signal: AbortSignal,
  ): Promise<void> {
    const normalizedId = normalizeId(id);
    const reply = await this.source.deleteWhealCharacteristic(access, scope, normalizedId, signal);
    if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') {
      throw readReplyError(reply);
    }
  }
}
