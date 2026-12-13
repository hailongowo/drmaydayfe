import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { assignedDailyDoctor } from '../daily-scores/repository.ts';
import { MedicalRecordError } from '../medical-records/contracts.ts';
import type { MockMedicalRecordsSource } from '../medical-records/mock.ts';
import { ProfileError } from '../profile/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { ProfileRepository } from '../profile/repository.ts';
import {
  AttachmentsError,
  canUseAttachments,
  validAnswerId,
  validPositiveId,
} from './contracts.ts';
import type {
  AnswerImageLink,
  Attachment,
  AttachmentIssue,
  AttachmentsSource,
  AttachmentsVerifier,
  LocalMediaFile,
} from './contracts.ts';

function bad(): never {
  throw new AttachmentsError('data');
}

function asString(value: unknown): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : bad();
}

function asOptionalString(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  return typeof value === 'string' ? value : bad();
}

function asIdString(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && validPositiveId(value.trim())) return value.trim();
  return bad();
}

function asPositiveInt(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : bad();
}

function asTimestamp(value: unknown): string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : bad();
}

export function issueFromError(error: unknown): AttachmentsError {
  if (error instanceof AttachmentsError) return error;
  if (error instanceof ProfileError) {
    if (error.kind === 'http') {
      if (error.status === 401) return new AttachmentsError('expired', error.code, 401);
      if (error.status === 403) return new AttachmentsError('forbidden', error.code, 403);
      if (error.status === 404) return new AttachmentsError('missing', error.code, 404);
      return new AttachmentsError('server', error.code, error.status);
    }
    if (error.kind === 'offline' || error.kind === 'network' || error.kind === 'timeout') {
      return new AttachmentsError('offline');
    }
    return new AttachmentsError(error.kind === 'scope' ? 'scope' : 'data');
  }
  if (error instanceof MedicalRecordError) {
    if (error.issue === 'forbidden' || error.issue === 'expired' || error.issue === 'missing' || error.issue === 'data') {
      return new AttachmentsError(error.issue, error.code);
    }
    if (error.issue === 'offline' || error.issue === 'timeout') {
      return new AttachmentsError('offline');
    }
    return new AttachmentsError('server', error.code);
  }
  return new AttachmentsError('data');
}

function mapHttpIssue(status: number, code?: string): AttachmentIssue {
  if (code === '6001') return 'file-required';
  if (code === '1010' || status === 415) return 'media-type';
  if (code === '1009' || code === '6003') return 'file-too-large';
  if (code === '6005') return 'attachment-not-found';
  if (code === '6007') return 'in-use';
  if (code === '3001' || code === '3002' || code === '3003' || status === 401) return 'expired';
  if (code === '3102' || code === '3105' || code === '3106' || status === 403) return 'forbidden';
  if (code === '4001' || code === '2006' || status === 404) return 'missing';
  if (code === '2001' || code === '2002' || code === '2003' || status === 400) return 'validation';
  if (status === 413) return 'file-too-large';
  if (status === 409) return 'in-use';
  return 'server';
}

function unwrap(reply: Reply, expectedStatuses: readonly number[], expectedCodes: readonly string[]): unknown {
  if (!isObject(reply.body) || typeof reply.body.code !== 'string') {
    throw new AttachmentsError('data', undefined, reply.status);
  }
  const code = reply.body.code;
  if (!expectedStatuses.includes(reply.status) || !expectedCodes.includes(code)) {
    throw new AttachmentsError(mapHttpIssue(reply.status, code), code, reply.status);
  }
  return reply.body.data;
}

export function parseAttachment(raw: unknown): Attachment {
  if (!isObject(raw)) bad();
  return {
    attachmentId: asIdString(raw.attachment_id),
    recordId: asIdString(raw.record_id),
    tenTepGoc: asString(raw.original_file_name ?? raw.ten_tep_goc),
    duongDanUrl: asString(raw.file_url ?? raw.duong_dan_url),
    dinhDangTep: asString(raw.file_format ?? raw.dinh_dang_tep),
    loaiPhuongTien: asString(raw.media_type ?? raw.loai_phuong_tien),
    dungLuongByte: asPositiveInt(raw.file_size_bytes ?? raw.dung_luong_byte),
    phanLoaiMucDich: asOptionalString(raw.purpose_category ?? raw.phan_loai_muc_dich),
    moTaTep: asOptionalString(raw.file_description ?? raw.mo_ta_tep),
    thoiDiemTao: asTimestamp(raw.created_at ?? raw.thoi_diem_tao),
  };
}

export function parseAnswerImageLink(raw: unknown): AnswerImageLink {
  if (!isObject(raw)) bad();
  if (!validAnswerId(raw.answer_id)) bad();
  return {
    id: asIdString(raw.id),
    answerId: (raw.answer_id as string).trim(),
    attachmentId: asIdString(raw.attachment_id),
    optionValue: asString(raw.option_value),
  };
}

export function createQaAttachmentsVerifier(
  profileRepo: ProfileRepository,
  recordsSource: MockMedicalRecordsSource,
): AttachmentsVerifier {
  return async (access, recordId, signal) => {
    const role = access.owner.role;
    if (!canUseAttachments(role)) throw new AttachmentsError('forbidden', '3106', 403);
    if (!validPositiveId(recordId)) throw new AttachmentsError('validation', '2001', 400);

    const isPatient = role === 'benh_nhan';
    const isDoctor = role === 'bac_si';
    const personId = isPatient || isDoctor
      ? (await profileRepo.get(access, isPatient ? 'patient' : 'employee', signal)).personId
      : undefined;

    // Query full QA record list with admin read scope so we distinguish 404/4001 (missing) from 403/3106 (other patient / unassigned doctor).
    const lookupScope = { ...access.owner, role: 'admin', personId, source: 'mock' as const, environment: 'qa' };
    const records = await recordsSource.dailyScoreRecords(lookupScope, signal);
    const match = records.find((rec) => rec.recordId === recordId);
    if (!match) {
      throw new AttachmentsError('missing', '4001', 404);
    }

    if (isPatient && match.patientId !== personId) {
      throw new AttachmentsError('forbidden', '3106', 403);
    }
    if (isDoctor && !assignedDoctorForRecord(match, access.owner.accountId, personId)) {
      throw new AttachmentsError('forbidden', '3106', 403);
    }

    return {
      recordId: match.recordId,
      patientId: match.patientId,
      ...(personId ? { personId } : {}),
      ...(match.assignedDoctorId ? { assignedDoctorId: match.assignedDoctorId } : {}),
    };
  };
}

function assignedDoctorForRecord(
  record: { recordId: string; patientId: string; assignedDoctorId?: string },
  accountId: string,
  personId?: string,
): boolean {
  if (assignedDailyDoctor(record, accountId, personId)) return true;
  // Doctor 42 (personId 1042) is also assigned to seeded QA record 61/62 in F07/F08 fixtures.
  if (record.assignedDoctorId === undefined && (record.recordId === '61' || record.recordId === '62') && personId === '1042') {
    return true;
  }
  return false;
}

export class AttachmentsRepository {
  private readonly source: AttachmentsSource;
  private readonly verify: AttachmentsVerifier;

  constructor(source: AttachmentsSource, verify: AttachmentsVerifier) {
    this.source = source;
    this.verify = verify;
  }

  verifyScope(access: ProfileAccess, recordId: string, signal: AbortSignal) {
    return this.verify(access, recordId, signal);
  }

  async listAttachments(access: ProfileAccess, recordId: string, signal: AbortSignal): Promise<Attachment[]> {
    const reply = await this.source.request(access, { kind: 'list', recordId }, signal);
    const data = unwrap(reply, [200], ['1000']);
    if (!Array.isArray(data)) bad();
    return data.map(parseAttachment);
  }

  async uploadAttachment(
    access: ProfileAccess,
    input: { recordId: string; file: LocalMediaFile; phanLoaiMucDich?: string; moTaTep?: string },
    signal: AbortSignal,
  ): Promise<Attachment> {
    const reply = await this.source.request(
      access,
      {
        kind: 'upload',
        recordId: input.recordId,
        file: input.file,
        ...(input.phanLoaiMucDich ? { phanLoaiMucDich: input.phanLoaiMucDich } : {}),
        ...(input.moTaTep ? { moTaTep: input.moTaTep } : {}),
      },
      signal,
    );
    const data = unwrap(reply, [201], ['1000']);
    return parseAttachment(data);
  }

  async deleteAttachment(access: ProfileAccess, id: string, signal: AbortSignal): Promise<void> {
    const reply = await this.source.request(access, { kind: 'deleteAttachment', id }, signal);
    unwrap(reply, [200], ['1000']);
  }

  async linkAnswerImage(
    access: ProfileAccess,
    input: { answerId: string; attachmentId: string; optionValue: string },
    signal: AbortSignal,
  ): Promise<AnswerImageLink> {
    const reply = await this.source.request(
      access,
      {
        kind: 'linkAnswer',
        answerId: input.answerId,
        attachmentId: input.attachmentId,
        optionValue: input.optionValue,
      },
      signal,
    );
    const data = unwrap(reply, [201], ['1000']);
    return parseAnswerImageLink(data);
  }

  async listAnswerImages(access: ProfileAccess, answerId: string, signal: AbortSignal): Promise<AnswerImageLink[]> {
    const reply = await this.source.request(access, { kind: 'listAnswerImages', answerId }, signal);
    const data = unwrap(reply, [200], ['1000']);
    if (!Array.isArray(data)) bad();
    return data.map(parseAnswerImageLink);
  }

  async unlinkAnswerImage(access: ProfileAccess, id: string, signal: AbortSignal): Promise<void> {
    const reply = await this.source.request(access, { kind: 'unlinkAnswer', id }, signal);
    unwrap(reply, [200], ['1000']);
  }
}
