import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  EncounterError, isAdherenceOption, isExamType, isRecordType, isResponseOption,
  normalizeId, sanitizeExamDetailForRole, sanitizeListItemForRole, validIsoDate,
} from './contracts.ts';
import type {
  CreateExamWireBody, EncountersScope, EncountersSource, ExamDetail, ExamListItem,
  PatientFollowUp, PatientFollowUpWireBody, UpdateExamWireBody,
} from './contracts.ts';

function readEnvelope(reply: Reply, okCodes: readonly string[] = ['1000']) {
  if (!isObject(reply.body) || typeof reply.body.code !== 'string') {
    throw new EncounterError(reply.status >= 500 ? 'server' : 'data');
  }
  const code = reply.body.code;
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    throw new EncounterError('expired', code);
  }
  if (reply.status === 403 || code === '3102' || code === '3106') {
    throw new EncounterError('forbidden', code);
  }
  if (reply.status === 409 || code === '4009') {
    throw new EncounterError('duplicate-sequence', code);
  }
  if (reply.status === 404 || code === '2006' || code === '4001' || code === '5008') {
    throw new EncounterError('missing', code);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    throw new EncounterError('validation', code);
  }
  if (reply.status >= 500 || code === '9999') {
    throw new EncounterError('server', code);
  }
  if ((reply.status !== 200 && reply.status !== 201) || !okCodes.includes(code)) {
    throw new EncounterError('data', code);
  }
  return reply.body.data;
}

function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new EncounterError('data');
  return value;
}

function optionalDate(value: unknown): string | undefined {
  const text = optionalString(value);
  if (text === undefined) return undefined;
  if (!validIsoDate(text)) throw new EncounterError('data');
  return text;
}

function optionalPositiveNumber(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new EncounterError('data');
  return value;
}

function readActor(value: unknown, fallbackId?: unknown) {
  if (isObject(value)) {
    const maBacSi = normalizeId(value.doctor_id ?? value.ma_bac_si ?? value.maBacSi);
    const name = value.doctor_name ?? value.ho_ten_bac_si ?? value.ho_ten ?? value.hoTen;
    if (typeof name !== 'string' || !name.trim()) throw new EncounterError('data');
    return { maBacSi, hoTen: name };
  }
  if (fallbackId !== undefined) {
    const maBacSi = normalizeId(fallbackId);
    return { maBacSi, hoTen: `Bác sĩ #${maBacSi}` };
  }
  throw new EncounterError('data');
}

function readRoom(value: unknown, fallbackId?: unknown) {
  if (isObject(value)) {
    const maPhongKham = normalizeId(value.clinic_id ?? value.ma_phong_kham ?? value.maPhongKham);
    const name = value.clinic_name ?? value.ten_phong_kham ?? value.tenPhongKham;
    if (typeof name !== 'string' || !name.trim()) throw new EncounterError('data');
    return { maPhongKham, tenPhongKham: name };
  }
  if (fallbackId != null) {
    const maPhongKham = normalizeId(fallbackId);
    return { maPhongKham, tenPhongKham: `Phòng #${maPhongKham}` };
  }
  if (value != null) throw new EncounterError('data');
  return undefined;
}

export function readExamListItem(raw: unknown, camel = false): ExamListItem {
  if (!isObject(raw)) throw new EncounterError('data');
  const examId = normalizeId(camel ? raw.examId : raw.exam_id);
  const recordId = normalizeId(camel ? raw.recordId : raw.record_id);
  const lanKhamThu = camel ? raw.lanKhamThu : (raw.visit_number ?? raw.lan_kham_thu);
  const ngayKham = camel ? raw.ngayKham : (raw.exam_date ?? raw.ngay_kham);
  const loaiPhienKham = camel ? raw.loaiPhienKham : (raw.exam_session_type ?? raw.loai_phien_kham);
  const luuHuyetThanh = camel ? raw.luuHuyetThanh : (raw.serum_sample_collected ?? raw.luu_huyet_thanh ?? false);
  const sot = camel ? raw.sot : (raw.has_fever ?? raw.sot ?? false);

  if (typeof lanKhamThu !== 'number' || !Number.isSafeInteger(lanKhamThu) || lanKhamThu <= 0) {
    throw new EncounterError('data');
  }
  if (typeof ngayKham !== 'string' || !validIsoDate(ngayKham)) throw new EncounterError('data');
  if (loaiPhienKham != null && !isExamType(loaiPhienKham)) throw new EncounterError('data');
  if (typeof luuHuyetThanh !== 'boolean' || typeof sot !== 'boolean') throw new EncounterError('data');

  const sotNhietDoC = optionalPositiveNumber(camel ? raw.sotNhietDoC : (raw.fever_temperature_c ?? raw.sot_nhiet_do_c));
  const ngayHenTaiKham = optionalDate(camel ? raw.ngayHenTaiKham : (raw.follow_up_date ?? raw.ngay_hen_tai_kham));
  const tomTatBuoiKham = optionalString(camel ? raw.tomTatBuoiKham : (raw.visit_summary ?? raw.tom_tat_buoi_kham));

  return {
    examId,
    recordId,
    lanKhamThu,
    ngayKham,
    loaiPhienKham: loaiPhienKham ?? undefined,
    bacSi: readActor(camel ? raw.bacSi : raw.doctor ?? raw.bac_si, camel ? undefined : raw.doctor_id ?? raw.ma_bac_si),
    phongKham: readRoom(camel ? raw.phongKham : raw.clinic ?? raw.phong_kham, camel ? undefined : raw.clinic_id ?? raw.ma_phong_kham),
    luuHuyetThanh,
    sot,
    ...(sotNhietDoC !== undefined ? { sotNhietDoC } : {}),
    ...(ngayHenTaiKham !== undefined ? { ngayHenTaiKham } : {}),
    ...(tomTatBuoiKham !== undefined ? { tomTatBuoiKham } : {}),
  };
}

export function readExamDetail(raw: unknown, camel = false): ExamDetail {
  if (!isObject(raw)) throw new EncounterError('data');
  const core = readExamListItem(raw, camel);
  const loaiBenhAn = camel ? raw.loaiBenhAn : (raw.record_type ?? raw.loai_benh_an);
  if (!isRecordType(loaiBenhAn)) throw new EncounterError('data');
  const huongXuTriLanSau = optionalString(camel ? raw.huongXuTriLanSau : (raw.next_visit_plan ?? raw.huong_xu_tri_lan_sau));
  const danDo = optionalString(camel ? raw.danDo : (raw.instructions ?? raw.dan_do));
  const clinical = camel ? raw.chiTietLamSang : (raw.clinical_findings ?? raw.chi_tiet_lam_sang);
  if (clinical !== undefined && clinical !== null && !isObject(clinical)) throw new EncounterError('data');

  return {
    ...core,
    loaiBenhAn,
    ...(huongXuTriLanSau !== undefined ? { huongXuTriLanSau } : {}),
    ...(danDo !== undefined ? { danDo } : {}),
    ...(isObject(clinical) ? { chiTietLamSang: clinical } : {}),
  };
}

export function readPatientFollowUp(raw: unknown, camel = false): PatientFollowUp {
  if (!isObject(raw)) throw new EncounterError('data');
  const examId = normalizeId(camel ? raw.examId : raw.exam_id);
  const tuanThu = camel ? raw.tuanThu : raw.tuan_thu;
  const lyDo = camel ? raw.lyDo : raw.ly_do;
  const tacDungPhu = camel ? raw.tacDungPhu : raw.tac_dung_phu;
  const dapUng = camel ? raw.dapUng : raw.dap_ung;
  const cauHoi = camel ? raw.cauHoi : raw.cau_hoi;
  const attachmentIds = camel ? raw.attachmentIds : raw.attachment_ids;

  if (!isAdherenceOption(tuanThu)) throw new EncounterError('data');
  if (!Array.isArray(lyDo) || !lyDo.every((item) => typeof item === 'string')) throw new EncounterError('data');
  if (tacDungPhu !== null && typeof tacDungPhu !== 'string') throw new EncounterError('data');
  if (!isResponseOption(dapUng)) throw new EncounterError('data');
  if (typeof cauHoi !== 'string') throw new EncounterError('data');
  if (!Array.isArray(attachmentIds) || !attachmentIds.every((item) => typeof item === 'string')) {
    throw new EncounterError('data');
  }

  return {
    examId,
    tuanThu,
    lyDo: [...lyDo],
    tacDungPhu,
    dapUng,
    cauHoi,
    attachmentIds: [...attachmentIds],
  };
}

export class EncountersRepository {
  private readonly source: EncountersSource;

  constructor(source: EncountersSource) {
    this.source = source;
  }

  async listExams(scope: EncountersScope, recordId: string, signal: AbortSignal): Promise<ExamListItem[]> {
    const reply = await this.source.listExams(scope, recordId, signal);
    const data = readEnvelope(reply, ['1000']);
    if (!Array.isArray(data)) throw new EncounterError('data');
    return data.map((item) => sanitizeListItemForRole(readExamListItem(item, false), scope.role));
  }

  async getExamDetail(scope: EncountersScope, examId: string, signal: AbortSignal): Promise<ExamDetail> {
    const reply = await this.source.getExamDetail(scope, examId, signal);
    const data = readEnvelope(reply, ['1000']);
    return sanitizeExamDetailForRole(readExamDetail(data, false), scope.role);
  }

  async createExam(scope: EncountersScope, body: CreateExamWireBody, signal: AbortSignal): Promise<ExamDetail> {
    const reply = await this.source.createExam(scope, body, signal);
    const data = readEnvelope(reply, ['1001']);
    return sanitizeExamDetailForRole(readExamDetail(data, false), scope.role);
  }

  async updateExam(
    scope: EncountersScope,
    examId: string,
    body: UpdateExamWireBody,
    signal: AbortSignal,
  ): Promise<ExamDetail> {
    const reply = await this.source.updateExam(scope, examId, body, signal);
    const data = readEnvelope(reply, ['1000']);
    return sanitizeExamDetailForRole(readExamDetail(data, false), scope.role);
  }

  async getPatientFollowUp(scope: EncountersScope, examId: string, signal: AbortSignal): Promise<PatientFollowUp> {
    const reply = await this.source.getPatientFollowUp(scope, examId, signal);
    const data = readEnvelope(reply, ['1000']);
    return readPatientFollowUp(data, false);
  }

  async upsertPatientFollowUp(
    scope: EncountersScope,
    examId: string,
    body: PatientFollowUpWireBody,
    signal: AbortSignal,
  ): Promise<PatientFollowUp> {
    const reply = await this.source.upsertPatientFollowUp(scope, examId, body, signal);
    const data = readEnvelope(reply, ['1000']);
    return readPatientFollowUp(data, false);
  }
}
