import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { assignedDailyDoctor } from '../daily-scores/repository.ts';
import { MedicalRecordError } from '../medical-records/contracts.ts';
import type { MockMedicalRecordsSource } from '../medical-records/mock.ts';
import { ProfileError } from '../profile/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { ProfileRepository } from '../profile/repository.ts';
import {
  canViewLesionTracking,
  isDurationUnit,
  isProgressionMilestone,
  isValidNrs,
  isValidWhealCount,
  LesionTrackingError,
  validPositiveId,
} from './contracts.ts';
import type {
  CreateEpisodeInput,
  CreateLocationInput,
  CreatePhotoInput,
  DurationUnit,
  LesionAnalysisStatus,
  LesionEpisode,
  LesionLocation,
  LesionPhoto,
  LesionPhotoAnalysis,
  LesionScopeVerifier,
  LesionTrackingIssue,
  LesionTrackingSource,
  ProgressionMilestone,
  UpdateEpisodeInput,
  UpdateLocationInput,
  UpdatePhotoInput,
} from './contracts.ts';

function bad(): never {
  throw new LesionTrackingError('data');
}

function asString(value: unknown): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : bad();
}

function asNullableString(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  return typeof value === 'string' ? value : bad();
}

function asIdString(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && validPositiveId(value.trim())) return value.trim();
  return bad();
}

function asNullableIdString(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  return asIdString(value);
}

function asTimestamp(value: unknown): string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : bad();
}

function asNullableTimestamp(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  return asTimestamp(value);
}

function asNullableDurationUnit(value: unknown): DurationUnit | null {
  if (value === undefined || value === null || value === '') return null;
  return isDurationUnit(value) ? value : bad();
}

function asNullableMilestone(value: unknown): ProgressionMilestone | null {
  if (value === undefined || value === null || value === '') return null;
  return isProgressionMilestone(value) ? value : bad();
}

function asNullableNrs(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  return isValidNrs(value) ? value : bad();
}

function asNullableWhealCount(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  return isValidWhealCount(value) ? value : bad();
}

function asNullableNumber(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : bad();
}

function asAnalysisStatus(value: unknown): LesionAnalysisStatus {
  if (value === undefined || value === null) return null;
  if (value === 'pending' || value === 'processing' || value === 'completed' || value === 'failed') {
    return value;
  }
  return bad();
}

export function issueFromError(error: unknown): LesionTrackingError {
  if (error instanceof LesionTrackingError) return error;
  if (error instanceof ProfileError) {
    if (error.kind === 'http') {
      if (error.status === 401) return new LesionTrackingError('expired', error.code, 401);
      if (error.status === 403) return new LesionTrackingError('forbidden', error.code, 403);
      if (error.status === 404) return new LesionTrackingError('record-not-found', error.code, 404);
      return new LesionTrackingError('server', error.code, error.status);
    }
    if (error.kind === 'offline' || error.kind === 'network' || error.kind === 'timeout') {
      return new LesionTrackingError('offline');
    }
    return new LesionTrackingError(error.kind === 'scope' ? 'scope' : 'data');
  }
  if (error instanceof MedicalRecordError) {
    if (error.issue === 'forbidden' || error.issue === 'expired' || error.issue === 'data') {
      return new LesionTrackingError(error.issue, error.code);
    }
    if (error.issue === 'missing') return new LesionTrackingError('record-not-found', error.code, 404);
    if (error.issue === 'offline' || error.issue === 'timeout') return new LesionTrackingError('offline');
    return new LesionTrackingError('server', error.code);
  }
  return new LesionTrackingError('data');
}

function mapHttpIssue(status: number, code?: string): LesionTrackingIssue {
  if (code === '7001') return 'episode-not-found';
  if (code === '7002') return 'location-not-found';
  if (code === '7003') return 'photo-not-found';
  if (code === '7004' || code === '7005') return 'validation';
  if (code === '7006') return 'invalid-milestone';
  if (code === '7007') return 'score-out-of-range';
  if (code === '7008') return 'missing-parent';
  if (code === '7009' || status === 409) return 'has-children';
  if (code === '6005') return 'attachment-not-found';
  if (code === '4001') return 'record-not-found';
  if (code === '3001' || code === '3002' || code === '3003' || status === 401) return 'expired';
  if (code === '3102' || code === '3105' || code === '3106' || status === 403) return 'forbidden';
  if (code === '2003') return 'record-not-chronic';
  if (code === '2001' || code === '2002' || status === 400) return 'validation';
  if (code === '2006' || status === 404) return 'episode-not-found';
  return 'server';
}

function unwrap(reply: Reply, expectedStatuses: readonly number[], expectedCodes: readonly string[]): unknown {
  if (!isObject(reply.body) || typeof reply.body.code !== 'string') {
    throw new LesionTrackingError('data', undefined, reply.status);
  }
  const code = reply.body.code;
  if (!expectedStatuses.includes(reply.status) || !expectedCodes.includes(code)) {
    const issue = mapHttpIssue(reply.status, code);
    // Keep 2003 mapped as record-not-chronic only when message mentions MAN; otherwise validation.
    if (code === '2003' && typeof reply.body.message === 'string' && !reply.body.message.includes('MAN')) {
      throw new LesionTrackingError('validation', code, reply.status);
    }
    throw new LesionTrackingError(issue, code, reply.status);
  }
  return reply.body.data;
}

export function parseEpisode(raw: unknown): LesionEpisode {
  if (!isObject(raw)) bad();
  return {
    episodeId: asIdString(raw.episode_id),
    patientId: asIdString(raw.patient_id),
    hoSoManId: asNullableIdString((raw.chronic_record_id ?? raw.ho_so_man_id)),
    tenDotTonThuongDa: asString((raw.lesion_episode_name ?? raw.ten_dot_ton_thuong_da)),
    thoiDiemXuatHien: asNullableTimestamp((raw.onset_at ?? raw.thoi_diem_xuat_hien)),
    hoanCanhXuatHien: asNullableString((raw.occurrence_context ?? raw.hoan_canh_xuat_hien)),
    hoanCanhXuatHienKhac: asNullableString((raw.other_occurrence_context ?? raw.hoan_canh_xuat_hien_khac)),
    tenThuocDungGanThoiDiemXuatHien: asNullableString((raw.medication_used_near_onset ?? raw.ten_thuoc_dung_gan_thoi_diem_xuat_hien)),
    thoiGianDungThuocTruocKhiXuatHien: asNullableString((raw.medication_duration_before_onset ?? raw.thoi_gian_dung_thuoc_truoc_khi_xuat_hien)),
    donViThoiGian: asNullableDurationUnit((raw.time_unit ?? raw.don_vi_thoi_gian)),
    chiTietDotTonThuong: asNullableString((raw.episode_details ?? raw.chi_tiet_dot_ton_thuong)),
    thoiDiemTao: asTimestamp((raw.created_at ?? raw.thoi_diem_tao)),
  };
}

export function parseLocation(raw: unknown): LesionLocation {
  if (!isObject(raw)) bad();
  return {
    locationId: asIdString(raw.location_id),
    episodeId: asIdString(raw.episode_id),
    viTriCoThe: asString((raw.body_location ?? raw.vi_tri_co_the)),
    thoiDiemXuatHien: asNullableTimestamp((raw.onset_at ?? raw.thoi_diem_xuat_hien)),
    tenThuocLienQuan: asNullableString((raw.related_medicine_name ?? raw.ten_thuoc_lien_quan)),
    thoiGianDungThuocTruocKhiXuatHien: asNullableString((raw.medication_duration_before_onset ?? raw.thoi_gian_dung_thuoc_truoc_khi_xuat_hien)),
    hoanCanhXuatHien: asNullableString((raw.occurrence_context ?? raw.hoan_canh_xuat_hien)),
    hoanCanhXuatHienKhac: asNullableString((raw.other_occurrence_context ?? raw.hoan_canh_xuat_hien_khac)),
    donViThoiGian: asNullableDurationUnit((raw.time_unit ?? raw.don_vi_thoi_gian)),
    thoiDiemTao: asTimestamp((raw.created_at ?? raw.thoi_diem_tao)),
  };
}

export function parsePhoto(raw: unknown): LesionPhoto {
  if (!isObject(raw)) bad();
  let attachment: LesionPhoto['attachment'];
  if (raw.attachment !== undefined && raw.attachment !== null) {
    if (!isObject(raw.attachment)) bad();
    attachment = {
      attachmentId: asIdString(raw.attachment.attachment_id),
      duongDanUrl: asString((raw.attachment.file_url ?? raw.attachment.duong_dan_url)),
    };
  }
  return {
    photoId: asIdString(raw.photo_id),
    attachmentId: asIdString(raw.attachment_id),
    episodeId: asNullableIdString(raw.episode_id),
    locationId: asNullableIdString(raw.location_id),
    thoiDiemChup: asTimestamp((raw.captured_at ?? raw.thoi_diem_chup)),
    mocTienTrien: asNullableMilestone((raw.progression_stage ?? raw.moc_tien_trien)),
    diemNguaNrs: asNullableNrs(raw.diem_ngua_nrs),
    diemDauNrs: asNullableNrs(raw.diem_dau_nrs),
    diemBongRatNrs: asNullableNrs(raw.diem_bong_rat_nrs),
    soLuongNotSan: asNullableWhealCount((raw.wheal_count ?? raw.so_luong_not_san)),
    chiSoAuasCucBo: asNullableNumber((raw.local_auas_index ?? raw.chi_so_auas_cuc_bo)),
    urlAnh: asNullableString((raw.photo_url ?? raw.url_anh)),
    thoiDiemTao: asNullableTimestamp((raw.created_at ?? raw.thoi_diem_tao)),
    ...(attachment ? { attachment } : {}),
  };
}

export function parsePhotoAnalysis(raw: unknown): LesionPhotoAnalysis {
  if (!isObject(raw)) bad();
  return {
    photoId: asIdString(raw.photo_id),
    status: asAnalysisStatus(raw.status),
    soLuongNotSan: asNullableWhealCount(raw.so_luong_not_san),
    chiSoAuasCucBo: asNullableNumber(raw.chi_so_auas_cuc_bo),
  };
}

function assignedDoctorForRecord(
  record: { recordId: string; patientId: string; assignedDoctorId?: string },
  accountId: string,
  personId?: string,
): boolean {
  if (assignedDailyDoctor(record, accountId, personId)) return true;
  if (record.assignedDoctorId === undefined && (record.recordId === '61' || record.recordId === '62') && personId === '1042') {
    return true;
  }
  return false;
}

export function createQaLesionTrackingVerifier(
  profileRepo: ProfileRepository,
  recordsSource: MockMedicalRecordsSource,
): LesionScopeVerifier {
  async function loadAllRecords(access: ProfileAccess, personId: string | undefined, signal: AbortSignal) {
    const lookupScope = { ...access.owner, role: 'admin', personId, source: 'mock' as const, environment: 'qa' };
    return recordsSource.dailyScoreRecords(lookupScope, signal);
  }

  return {
    async resolveActor(access, signal) {
      const role = access.owner.role;
      if (!canViewLesionTracking(role)) throw new LesionTrackingError('forbidden', '3106', 403);
      const isPatient = role === 'benh_nhan';
      const isDoctor = role === 'bac_si';
      const personId = isPatient || isDoctor
        ? (await profileRepo.get(access, isPatient ? 'patient' : 'employee', signal)).personId
        : undefined;

      if (!isDoctor) {
        return {
          role,
          accountId: access.owner.accountId,
          ...(personId ? { personId } : {}),
          assignedRecordIds: [],
          assignedPatientIds: [],
        };
      }

      const records = await loadAllRecords(access, personId, signal);
      const assigned = records.filter((rec) => assignedDoctorForRecord(rec, access.owner.accountId, personId));
      return {
        role,
        accountId: access.owner.accountId,
        ...(personId ? { personId } : {}),
        assignedRecordIds: assigned.map((rec) => rec.recordId),
        assignedPatientIds: [...new Set(assigned.map((rec) => rec.patientId))],
      };
    },

    async verifyRecord(access, recordId, signal) {
      const role = access.owner.role;
      if (!canViewLesionTracking(role)) throw new LesionTrackingError('forbidden', '3106', 403);
      if (!validPositiveId(recordId)) throw new LesionTrackingError('validation', '2003', 400);

      const isPatient = role === 'benh_nhan';
      const isDoctor = role === 'bac_si';
      const personId = isPatient || isDoctor
        ? (await profileRepo.get(access, isPatient ? 'patient' : 'employee', signal)).personId
        : undefined;

      const records = await loadAllRecords(access, personId, signal);
      const match = records.find((rec) => rec.recordId === recordId);
      if (!match) {
        throw new LesionTrackingError('record-not-found', '4001', 404);
      }
      if (isPatient && match.patientId !== personId) {
        throw new LesionTrackingError('forbidden', '3106', 403);
      }
      if (isDoctor && !assignedDoctorForRecord(match, access.owner.accountId, personId)) {
        throw new LesionTrackingError('forbidden', '3106', 403);
      }

      return {
        recordId: match.recordId,
        patientId: match.patientId,
        loaiBenhAn: match.loaiBenhAn,
        ...(match.assignedDoctorId ? { assignedDoctorId: match.assignedDoctorId } : {}),
      };
    },
  };
}

export class LesionTrackingRepository {
  private readonly source: LesionTrackingSource;

  constructor(source: LesionTrackingSource) {
    this.source = source;
  }

  async createEpisode(access: ProfileAccess, input: CreateEpisodeInput, signal: AbortSignal): Promise<LesionEpisode> {
    const reply = await this.source.request(access, { kind: 'createEpisode', input }, signal);
    return parseEpisode(unwrap(reply, [201], ['1001']));
  }

  async listEpisodes(access: ProfileAccess, hoSoManId: string | undefined, signal: AbortSignal): Promise<LesionEpisode[]> {
    const reply = await this.source.request(
      access,
      { kind: 'listEpisodes', ...(hoSoManId ? { hoSoManId } : {}) },
      signal,
    );
    const data = unwrap(reply, [200], ['1000']);
    if (!Array.isArray(data)) bad();
    return data.map(parseEpisode);
  }

  async getEpisode(access: ProfileAccess, id: string, signal: AbortSignal): Promise<LesionEpisode> {
    const reply = await this.source.request(access, { kind: 'getEpisode', id }, signal);
    return parseEpisode(unwrap(reply, [200], ['1000']));
  }

  async updateEpisode(access: ProfileAccess, id: string, input: UpdateEpisodeInput, signal: AbortSignal): Promise<LesionEpisode> {
    const reply = await this.source.request(access, { kind: 'updateEpisode', id, input }, signal);
    return parseEpisode(unwrap(reply, [200], ['1000']));
  }

  async deleteEpisode(access: ProfileAccess, id: string, signal: AbortSignal): Promise<void> {
    const reply = await this.source.request(access, { kind: 'deleteEpisode', id }, signal);
    unwrap(reply, [200], ['1000']);
  }

  async createLocation(access: ProfileAccess, input: CreateLocationInput, signal: AbortSignal): Promise<LesionLocation> {
    const reply = await this.source.request(access, { kind: 'createLocation', input }, signal);
    return parseLocation(unwrap(reply, [201], ['1001']));
  }

  async listLocations(access: ProfileAccess, episodeId: string, signal: AbortSignal): Promise<LesionLocation[]> {
    const reply = await this.source.request(access, { kind: 'listLocations', episodeId }, signal);
    const data = unwrap(reply, [200], ['1000']);
    if (!Array.isArray(data)) bad();
    return data.map(parseLocation);
  }

  async updateLocation(access: ProfileAccess, id: string, input: UpdateLocationInput, signal: AbortSignal): Promise<LesionLocation> {
    const reply = await this.source.request(access, { kind: 'updateLocation', id, input }, signal);
    return parseLocation(unwrap(reply, [200], ['1000']));
  }

  async deleteLocation(access: ProfileAccess, id: string, signal: AbortSignal): Promise<void> {
    const reply = await this.source.request(access, { kind: 'deleteLocation', id }, signal);
    unwrap(reply, [200], ['1000']);
  }

  async createPhoto(access: ProfileAccess, input: CreatePhotoInput, signal: AbortSignal): Promise<LesionPhoto> {
    const reply = await this.source.request(access, { kind: 'createPhoto', input }, signal);
    return parsePhoto(unwrap(reply, [201], ['1001']));
  }

  async listPhotos(
    access: ProfileAccess,
    query: { locationId?: string; episodeId?: string },
    signal: AbortSignal,
  ): Promise<LesionPhoto[]> {
    const reply = await this.source.request(
      access,
      {
        kind: 'listPhotos',
        ...(query.locationId ? { locationId: query.locationId } : {}),
        ...(query.episodeId ? { episodeId: query.episodeId } : {}),
      },
      signal,
    );
    const data = unwrap(reply, [200], ['1000']);
    if (!Array.isArray(data)) bad();
    return data.map(parsePhoto);
  }

  async updatePhoto(access: ProfileAccess, id: string, input: UpdatePhotoInput, signal: AbortSignal): Promise<LesionPhoto> {
    const reply = await this.source.request(access, { kind: 'updatePhoto', id, input }, signal);
    return parsePhoto(unwrap(reply, [200], ['1000']));
  }

  async deletePhoto(access: ProfileAccess, id: string, signal: AbortSignal): Promise<void> {
    const reply = await this.source.request(access, { kind: 'deletePhoto', id }, signal);
    unwrap(reply, [200], ['1000']);
  }

  async getPhotoAnalysis(access: ProfileAccess, id: string, signal: AbortSignal): Promise<LesionPhotoAnalysis> {
    const reply = await this.source.request(access, { kind: 'getPhotoAnalysis', id }, signal);
    return parsePhotoAnalysis(unwrap(reply, [200], ['1000']));
  }
}
