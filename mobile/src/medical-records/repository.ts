import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  buildCreateRecordBody, buildUpdateRecordBody, canAcceptRecord, canClassifyRecord, canCompleteRecord,
  canCreateOrEditRecord, canDeleteRecord, canListRecords, canViewMedicalRecords, isFamilyHistory,
  isRecordStatus, isRecordType, isTreatmentOutcome, MedicalRecordError, normalizeId,
  normalizeRecordQuery, parseSafeIntId,
} from './contracts.ts';
import type {
  AcceptResult, ClassifyAnswer, ClassifyQuestion, ClassifyResult, CompletionResult,
  CreateRecordInput, ExamHistoryItem, MedicalRecord, MedicalRecordDetail, MedicalRecordIssue,
  MedicalRecordsAccess, MedicalRecordsScope, MedicalRecordsSource, RecordPage, RecordQuery,
  RecordSummary, UpdateRecordInput,
} from './contracts.ts';

function mapHttpError(reply: Reply, context: 'default' | 'create' | 'delete' | 'accept' | 'complete' = 'default'): MedicalRecordError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    return new MedicalRecordError('expired', code);
  }
  if (reply.status === 403 || code === '3102' || code === '3103' || code === '3106') {
    return new MedicalRecordError('forbidden', code);
  }
  if (code === '4006') {
    return new MedicalRecordError(context === 'accept' ? 'accept-conflict' : 'active-conflict', code);
  }
  if (code === '4007') return new MedicalRecordError('child-conflict', code);
  if (code === '4003') return new MedicalRecordError('already-completed', code);
  if (reply.status === 409) {
    const issue: MedicalRecordIssue = context === 'delete'
      ? 'child-conflict'
      : context === 'accept'
        ? 'accept-conflict'
        : 'active-conflict';
    return new MedicalRecordError(issue, code);
  }
  if (reply.status === 404 || code === '2006' || code === '3007' || code === '4001') {
    return new MedicalRecordError('missing', code);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    return new MedicalRecordError('validation', code);
  }
  return new MedicalRecordError('server', code);
}

function envelope(
  reply: Reply,
  expectedStatus: number,
  expectedCode: string,
  context: 'default' | 'create' | 'delete' | 'accept' | 'complete' = 'default',
) {
  if (reply.status !== expectedStatus) throw mapHttpError(reply, context);
  if (!isObject(reply.body) || reply.body.code !== expectedCode) {
    throw new MedicalRecordError('data');
  }
  return reply.body;
}

function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') throw new MedicalRecordError('data');
  return value;
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new MedicalRecordError('data');
  return value;
}

function optionalBoolean(value: unknown): boolean | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') throw new MedicalRecordError('data');
  return value;
}

export function readMedicalRecord(raw: unknown, cached = false): MedicalRecord {
  if (!isObject(raw)) throw new MedicalRecordError('data');
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const patientId = normalizeId(raw[cached ? 'patientId' : 'patient_id']);
  const loaiBenhAn = (cached ? raw.loaiBenhAn : raw.record_type ?? raw.loai_benh_an);
  const trangThai = (cached ? raw.trangThai : raw.status ?? raw.trang_thai);
  if (!isRecordType(loaiBenhAn) || !isRecordStatus(trangThai)) throw new MedicalRecordError('data');

  const outcome = optionalString((cached ? raw.ketQuaDieuTriBaoHiem : raw.insurance_treatment_outcome ?? raw.ket_qua_dieu_tri_bao_hiem));
  if (outcome !== undefined && !isTreatmentOutcome(outcome)) throw new MedicalRecordError('data');
  const family = optionalString((cached ? raw.tienSuGiaDinh : raw.family_history ?? raw.tien_su_gia_dinh));
  if (family !== undefined && !isFamilyHistory(family)) throw new MedicalRecordError('data');

  const hoTen = optionalString((cached ? raw.hoTen : raw.full_name ?? raw.ho_ten));
  const chanDoanTuyenTruoc = optionalString((cached ? raw.chanDoanTuyenTruoc : raw.referral_diagnosis ?? raw.chan_doan_tuyen_truoc));
  const chanDoanBanDauPhongKham = optionalString((cached ? raw.chanDoanBanDauPhongKham : raw.initial_clinic_diagnosis ?? raw.chan_doan_ban_dau_phong_kham));
  const thoiGianKhoiPhatTuan = optionalNumber((cached ? raw.thoiGianKhoiPhatTuan : raw.onset_duration_weeks ?? raw.thoi_gian_khoi_phat_tuan));
  const thoiDiemKhamLanDau = optionalString((cached ? raw.thoiDiemKhamLanDau : raw.first_examination_at ?? raw.thoi_diem_kham_lan_dau));
  const ngayBatDauDieuTriNgoaiTru = optionalString((cached ? raw.ngayBatDauDieuTriNgoaiTru : raw.outpatient_treatment_start_date ?? raw.ngay_bat_dau_dieu_tri_ngoai_tru));
  const ngayKetThucDieuTriNgoaiTru = optionalString((cached ? raw.ngayKetThucDieuTriNgoaiTru : raw.outpatient_treatment_end_date ?? raw.ngay_ket_thuc_dieu_tri_ngoai_tru));
  const tienSuGiaDinhGhiRo = optionalString((cached ? raw.tienSuGiaDinhGhiRo : raw.family_history_details ?? raw.tien_su_gia_dinh_ghi_ro));
  const daDieuTriTruocKham = optionalBoolean((cached ? raw.daDieuTriTruocKham : raw.treated_before_first_visit ?? raw.da_dieu_tri_truoc_kham));
  const assignedDoctorRaw = raw[cached ? 'assignedDoctorId' : 'assigned_doctor_id'];
  const assignedDoctorId = assignedDoctorRaw === undefined || assignedDoctorRaw === null
    ? undefined
    : normalizeId(assignedDoctorRaw);
  const completedAt = optionalString(raw[cached ? 'completedAt' : 'completed_at']);
  const instructions = optionalString(raw.instructions);

  return {
    recordId,
    patientId,
    loaiBenhAn,
    trangThai,
    ...(hoTen !== undefined && { hoTen }),
    ...(chanDoanTuyenTruoc !== undefined && { chanDoanTuyenTruoc }),
    ...(chanDoanBanDauPhongKham !== undefined && { chanDoanBanDauPhongKham }),
    ...(thoiGianKhoiPhatTuan !== undefined && { thoiGianKhoiPhatTuan }),
    ...(thoiDiemKhamLanDau !== undefined && { thoiDiemKhamLanDau }),
    ...(ngayBatDauDieuTriNgoaiTru !== undefined && { ngayBatDauDieuTriNgoaiTru }),
    ...(ngayKetThucDieuTriNgoaiTru !== undefined && { ngayKetThucDieuTriNgoaiTru }),
    ...(outcome !== undefined && { ketQuaDieuTriBaoHiem: outcome }),
    ...(family !== undefined && { tienSuGiaDinh: family }),
    ...(tienSuGiaDinhGhiRo !== undefined && { tienSuGiaDinhGhiRo }),
    ...(daDieuTriTruocKham !== undefined && { daDieuTriTruocKham }),
    ...(assignedDoctorId !== undefined && { assignedDoctorId }),
    ...(completedAt !== undefined && { completedAt }),
    ...(instructions !== undefined && { instructions }),
  };
}

export function readMedicalRecordDetail(raw: unknown, cached = false): MedicalRecordDetail {
  if (!isObject(raw)) throw new MedicalRecordError('data');
  const record = readMedicalRecord(raw.record ?? raw, cached);
  const optionalObj = (value: unknown) => {
    if (value === undefined || value === null) return undefined;
    if (!isObject(value)) throw new MedicalRecordError('data');
    return value;
  };
  const diagnosis = optionalObj(raw.diagnosis);
  const selfHistory = optionalObj(raw[cached ? 'selfHistory' : 'self_history']);
  const allergyContext = optionalObj(raw[cached ? 'allergyContext' : 'allergy_context']);
  const previousEpisodes = optionalObj(raw[cached ? 'previousEpisodes' : 'previous_episodes']);
  const infectionStatus = optionalObj(raw[cached ? 'infectionStatus' : 'infection_status']);
  return {
    record,
    ...(diagnosis && { diagnosis }),
    ...(selfHistory && { selfHistory }),
    ...(allergyContext && { allergyContext }),
    ...(previousEpisodes && { previousEpisodes }),
    ...(infectionStatus && { infectionStatus }),
  };
}

export function readExamHistoryItem(raw: unknown, cached = false): ExamHistoryItem {
  if (!isObject(raw)) throw new MedicalRecordError('data');
  const recordId = normalizeId(raw[cached ? 'recordId' : 'record_id']);
  const examId = normalizeId(raw[cached ? 'examId' : 'exam_id']);
  const loaiBenhAn = (cached ? raw.loaiBenhAn : raw.record_type ?? raw.loai_benh_an);
  const lanKhamThu = (cached ? raw.lanKhamThu : raw.visit_number ?? raw.lan_kham_thu);
  if (!isRecordType(loaiBenhAn) || typeof lanKhamThu !== 'number' || !Number.isSafeInteger(lanKhamThu) || lanKhamThu <= 0) {
    throw new MedicalRecordError('data');
  }
  const maBacSiRaw = (cached ? raw.maBacSi : raw.doctor_id ?? raw.ma_bac_si);
  const maBacSi = maBacSiRaw === undefined || maBacSiRaw === null ? undefined : normalizeId(maBacSiRaw);
  const ngayKham = optionalString((cached ? raw.ngayKham : raw.exam_date ?? raw.ngay_kham));
  const loaiPhienKham = optionalString((cached ? raw.loaiPhienKham : raw.exam_session_type ?? raw.loai_phien_kham));
  const ngayHenTaiKham = optionalString((cached ? raw.ngayHenTaiKham : raw.follow_up_date ?? raw.ngay_hen_tai_kham));
  return {
    recordId,
    loaiBenhAn,
    examId,
    lanKhamThu,
    ...(ngayKham !== undefined && { ngayKham }),
    ...(maBacSi !== undefined && { maBacSi }),
    ...(loaiPhienKham !== undefined && { loaiPhienKham }),
    ...(ngayHenTaiKham !== undefined && { ngayHenTaiKham }),
  };
}

export class MedicalRecordsRepository {
  private readonly source: MedicalRecordsSource;

  constructor(source: MedicalRecordsSource) {
    this.source = source;
  }

  async list(access: MedicalRecordsAccess, scope: MedicalRecordsScope, input: RecordQuery, signal: AbortSignal): Promise<RecordPage> {
    if (!canListRecords(scope.role)) throw new MedicalRecordError('forbidden');
    const query = normalizeRecordQuery(input);
    const body = envelope(await this.source.list(access, scope, query, signal), 200, '1000');
    const pageData = body.data;
    if (!isObject(pageData) || !Array.isArray(pageData.content) ||
        typeof pageData.number !== 'number' || !Number.isSafeInteger(pageData.number) || pageData.number < 0 ||
        typeof pageData.totalElements !== 'number' || !Number.isSafeInteger(pageData.totalElements) || pageData.totalElements < 0 ||
        typeof pageData.totalPages !== 'number' || !Number.isSafeInteger(pageData.totalPages) || pageData.totalPages < 0) {
      throw new MedicalRecordError('data');
    }
    const rows = pageData.content.map((item) => readMedicalRecord(item));
    return {
      rows,
      page: pageData.number + 1,
      totalElements: pageData.totalElements,
      totalPages: pageData.totalPages,
    };
  }

  async getDetail(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<MedicalRecordDetail> {
    if (!canViewMedicalRecords(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(recordId);
    const body = envelope(await this.source.getDetail(access, scope, recordId.trim(), signal), 200, '1000');
    return readMedicalRecordDetail(body.data);
  }

  async create(access: MedicalRecordsAccess, scope: MedicalRecordsScope, input: CreateRecordInput, signal: AbortSignal): Promise<MedicalRecord> {
    if (!canCreateOrEditRecord(scope.role)) throw new MedicalRecordError('forbidden');
    const wireBody = buildCreateRecordBody(input);
    const body = envelope(await this.source.create(access, scope, wireBody, signal), 201, '1001', 'create');
    return readMedicalRecord(body.data);
  }

  async update(
    access: MedicalRecordsAccess,
    scope: MedicalRecordsScope,
    recordId: string,
    input: UpdateRecordInput,
    signal: AbortSignal,
  ): Promise<MedicalRecord> {
    if (!canCreateOrEditRecord(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(recordId);
    const wireBody = buildUpdateRecordBody(input);
    const body = envelope(await this.source.update(access, scope, recordId.trim(), wireBody, signal), 200, '1000');
    return readMedicalRecord(body.data);
  }

  async remove(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<void> {
    if (!canDeleteRecord(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(recordId);
    envelope(await this.source.remove(access, scope, recordId.trim(), signal), 200, '1000', 'delete');
  }

  async history(access: MedicalRecordsAccess, scope: MedicalRecordsScope, patientId: string, signal: AbortSignal): Promise<ExamHistoryItem[]> {
    if (!canViewMedicalRecords(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(patientId);
    const body = envelope(await this.source.history(access, scope, patientId.trim(), signal), 200, '1000');
    if (!Array.isArray(body.data)) throw new MedicalRecordError('data');
    return body.data.map((item) => readExamHistoryItem(item));
  }

  async classifyQuestions(access: MedicalRecordsAccess, scope: MedicalRecordsScope, signal: AbortSignal): Promise<ClassifyQuestion[]> {
    if (!canClassifyRecord(scope.role)) throw new MedicalRecordError('forbidden');
    const body = envelope(await this.source.classifyQuestions(access, scope, signal), 200, '1000');
    if (!Array.isArray(body.data)) throw new MedicalRecordError('data');
    return body.data.map((item) => {
      if (!isObject(item) || typeof item.question_id !== 'string' || typeof item.question_text !== 'string' ||
          typeof item.type_question !== 'string' || !Array.isArray(item.options)) {
        throw new MedicalRecordError('data');
      }
      const options = item.options.map((opt) => {
        if (!isObject(opt) || typeof opt.id !== 'number' || typeof opt.option_text !== 'string' || typeof opt.option_value !== 'string') {
          throw new MedicalRecordError('data');
        }
        return { id: opt.id, optionText: opt.option_text, optionValue: opt.option_value };
      });
      return { questionId: item.question_id, questionText: item.question_text, typeQuestion: item.type_question, options };
    });
  }

  async classify(
    access: MedicalRecordsAccess,
    scope: MedicalRecordsScope,
    answers: ClassifyAnswer[],
    signal: AbortSignal,
  ): Promise<ClassifyResult> {
    if (!canClassifyRecord(scope.role)) throw new MedicalRecordError('forbidden');
    if (!answers.length) throw new MedicalRecordError('validation');
    const body = envelope(await this.source.classify(access, scope, answers, signal), 200, '1000');
    if (!isObject(body.data) || typeof body.data.template_id !== 'string' || typeof body.data.template_name !== 'string') {
      throw new MedicalRecordError('data');
    }
    return { templateId: body.data.template_id, templateName: body.data.template_name };
  }

  async summary(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<RecordSummary> {
    if (!canViewMedicalRecords(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(recordId);
    const body = envelope(await this.source.summary(access, scope, recordId.trim(), signal), 200, '1000');
    if (!isObject(body.data) || typeof body.data.status !== 'string' ||
        typeof body.data.patient_name !== 'string' ||
        (body.data.created_at != null && typeof body.data.created_at !== 'string')) {
      throw new MedicalRecordError('data');
    }
    return {
      medicalRecordId: normalizeId(body.data.medical_record_id),
      status: body.data.status,
      patientName: body.data.patient_name,
      ...(typeof body.data.created_at === 'string' && { createdAt: body.data.created_at }),
    };
  }

  async accept(access: MedicalRecordsAccess, scope: MedicalRecordsScope, recordId: string, signal: AbortSignal): Promise<AcceptResult> {
    if (!canAcceptRecord(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(recordId);
    const body = envelope(await this.source.accept(access, scope, recordId.trim(), signal), 200, '1000', 'accept');
    if (!isObject(body.data) || !isRecordStatus(body.data.trang_thai)) throw new MedicalRecordError('data');
    return {
      recordId: normalizeId(body.data.record_id),
      assignedDoctorId: normalizeId(body.data.assigned_doctor_id),
      trangThai: body.data.trang_thai,
    };
  }

  async complete(
    access: MedicalRecordsAccess,
    scope: MedicalRecordsScope,
    recordId: string,
    instructions: string,
    signal: AbortSignal,
  ): Promise<CompletionResult> {
    if (!canCompleteRecord(scope.role)) throw new MedicalRecordError('forbidden');
    parseSafeIntId(recordId);
    const trimmed = instructions.trim();
    if (!trimmed) throw new MedicalRecordError('validation');
    const body = envelope(await this.source.complete(access, scope, recordId.trim(), trimmed, signal), 200, '1000', 'complete');
    if (!isObject(body.data) || !isRecordStatus(body.data.trang_thai) ||
        typeof body.data.completed_at !== 'string' || typeof body.data.instructions !== 'string') {
      throw new MedicalRecordError('data');
    }
    return {
      recordId: normalizeId(body.data.record_id),
      trangThai: body.data.trang_thai,
      completedAt: body.data.completed_at,
      instructions: body.data.instructions,
    };
  }
}
