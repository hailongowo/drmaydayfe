import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt, toOffsetIso } from '@/shared/utils/dates';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

export const OTHER_OCCURRENCE_CONTEXT = 'Khac';

export const EPISODE_CONTEXT_OPTIONS = [
  { id: '', label: 'Không chọn' },
  { id: 'Sau an', label: 'Sau ăn' },
  { id: 'Sau dung thuoc', label: 'Sau dùng thuốc' },
  { id: 'Khi gang suc', label: 'Khi gắng sức' },
  { id: 'Khi gap lanh/nong', label: 'Khi gặp lạnh/nóng' },
  { id: 'Khi cang thang', label: 'Khi căng thẳng' },
  { id: OTHER_OCCURRENCE_CONTEXT, label: 'Khác' },
] as const;

export const EPISODE_TIME_UNIT_OPTIONS = [
  { id: 'hour', label: 'Giờ' },
  { id: 'day', label: 'Ngày' },
] as const;

export const PROGRESSION_STAGE_OPTIONS = [
  { id: '', label: 'Không chọn' },
  { id: 'start', label: 'Khởi phát' },
  { id: 'peak', label: 'Đỉnh điểm' },
  { id: 'normal', label: 'Bình thường' },
] as const;

export function progressionStageLabel(stage: string | null | undefined): string {
  if (!stage) return '';
  const trimmed = stage.trim();
  const found = PROGRESSION_STAGE_OPTIONS.find(o => o.id && o.id === trimmed.toLowerCase());
  return found ? found.label : trimmed;
}

export function occurrenceContextLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const found = EPISODE_CONTEXT_OPTIONS.find(o => o.id === value);
  return found ? found.label : value;
}

export type LesionEpisode = {
  episodeId: number;
  patientId: number;
  chronicRecordId: number;
  name: string;
  onsetAt: string | null;
  occurrenceContext: string | null;
  otherOccurrenceContext: string | null;
  medicationUsedNearOnset: string | null;
  medicationDurationBeforeOnset: string | null;
  timeUnit: 'hour' | 'day' | null;
  details: string | null;
};

export type EpisodeDraft = {
  name: string;
  onsetAt: string;
  occurrenceContext: string;
  otherOccurrenceContext: string;
  medicationUsedNearOnset: string;
  medicationDurationBeforeOnset: string;
  timeUnit: '' | 'hour' | 'day';
  details: string;
};

export type LesionLocation = {
  locationId: number;
  episodeId: number;
  bodyLocation: string;
  onsetAt: string | null;
};

export type AttachmentItem = {
  attachmentId: number;
  recordId: number;
  fileUrl: string;
  originalFileName: string | null;
  mediaType: string | null;
  fileSizeBytes: number | null;
  purposeCategory?: string | null;
  description?: string | null;
  uploadedAt?: string | null;
};

export type LesionPhoto = {
  photoId: number;
  attachmentId: number;
  episodeId: number;
  locationId: number;
  capturedAt: string | null;
  progressionStage: string | null;
  itchNrs?: number | null;
  painNrs?: number | null;
  burningNrs?: number | null;
  fileUrl?: string;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

export function decodeEpisode(expectedRecordId?: number) {
  return (data: unknown): LesionEpisode => {
    if (!object(data)) throw new RequestError('malformed');
    const episodeId = positiveInt(data.episode_id);
    const patientId = positiveInt(data.patient_id);
    const chronicRecordId = positiveInt(data.chronic_record_id);
    if (
      !episodeId ||
      !patientId ||
      !chronicRecordId ||
      (expectedRecordId !== undefined && chronicRecordId !== expectedRecordId) ||
      typeof data.lesion_episode_name !== 'string' || !data.lesion_episode_name.trim()
    ) {
      throw new RequestError('malformed');
    }
    const rawUnit = optStr(data.time_unit);
    const timeUnit = rawUnit === 'hour' || rawUnit === 'day' ? rawUnit : null;
    return {
      episodeId,
      patientId,
      chronicRecordId,
      name: data.lesion_episode_name.trim(),
      onsetAt: optStr(data.onset_at),
      occurrenceContext: optStr(data.occurrence_context),
      otherOccurrenceContext: optStr(data.other_occurrence_context),
      medicationUsedNearOnset: optStr(data.medication_used_near_onset),
      medicationDurationBeforeOnset: optStr(data.medication_duration_before_onset),
      timeUnit,
      details: optStr(data.episode_details),
    };
  };
}

export function decodeEpisodeList(expectedRecordId: number) {
  const one = decodeEpisode(expectedRecordId);
  return (data: unknown): LesionEpisode[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

export function decodeLocation(expectedEpisodeId?: number) {
  return (data: unknown): LesionLocation => {
    if (!object(data)) throw new RequestError('malformed');
    const locationId = positiveInt(data.location_id);
    const episodeId = positiveInt(data.episode_id);
    if (
      !locationId ||
      !episodeId ||
      (expectedEpisodeId !== undefined && episodeId !== expectedEpisodeId) ||
      typeof data.body_location !== 'string' || !data.body_location.trim()
    ) {
      throw new RequestError('malformed');
    }
    return {
      locationId,
      episodeId,
      bodyLocation: data.body_location.trim(),
      onsetAt: optStr(data.onset_at),
    };
  };
}

export function decodeLocationList(expectedEpisodeId: number) {
  const one = decodeLocation(expectedEpisodeId);
  return (data: unknown): LesionLocation[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

export function decodeAttachment(expectedRecordId?: number) {
  return (data: unknown): AttachmentItem => {
    if (!object(data)) throw new RequestError('malformed');
    const attachmentId = positiveInt(data.attachment_id);
    const recordId = positiveInt(data.record_id);
    if (
      !attachmentId ||
      !recordId ||
      (expectedRecordId !== undefined && recordId !== expectedRecordId) ||
      typeof data.file_url !== 'string' || !/^https?:\/\//i.test(data.file_url.trim())
    ) {
      throw new RequestError('malformed');
    }
    return {
      attachmentId,
      recordId,
      fileUrl: data.file_url.trim(),
      originalFileName: optStr(data.original_file_name),
      mediaType: optStr(data.media_type),
      fileSizeBytes: typeof data.file_size_bytes === 'number' ? data.file_size_bytes : null,
      purposeCategory: optStr(data.purpose_category),
      description: optStr(data.file_description ?? data.description),
      uploadedAt: optStr(data.uploaded_at ?? data.created_at),
    };
  };
}

export function decodeAttachmentList(expectedRecordId: number) {
  const one = decodeAttachment(expectedRecordId);
  return (data: unknown): AttachmentItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

export function decodeLesionPhoto(expectedLocationId?: number) {
  return (data: unknown): LesionPhoto => {
    if (!object(data)) throw new RequestError('malformed');
    const photoId = positiveInt(data.photo_id);
    const attachmentId = positiveInt(data.attachment_id);
    const episodeId = positiveInt(data.episode_id);
    const locationId = positiveInt(data.location_id);
    if (
      !photoId ||
      !attachmentId ||
      !episodeId ||
      !locationId ||
      (expectedLocationId !== undefined && locationId !== expectedLocationId)
    ) {
      throw new RequestError('malformed');
    }
    return {
      photoId,
      attachmentId,
      episodeId,
      locationId,
      capturedAt: optStr(data.captured_at),
      progressionStage: optStr(data.progression_stage),
      itchNrs: typeof data.diem_ngua_nrs === 'number' ? data.diem_ngua_nrs : null,
      painNrs: typeof data.diem_dau_nrs === 'number' ? data.diem_dau_nrs : null,
      burningNrs: typeof data.diem_bong_rat_nrs === 'number' ? data.diem_bong_rat_nrs : null,
    };
  };
}

export function decodeLesionPhotoList(expectedLocationId: number) {
  const one = decodeLesionPhoto(expectedLocationId);
  return (data: unknown): LesionPhoto[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(one);
  };
}

export function bindPhotoUrls(photos: readonly LesionPhoto[], attachments: readonly AttachmentItem[]): LesionPhoto[] {
  const map = new Map<number, AttachmentItem>();
  for (const att of attachments) {
    map.set(att.attachmentId, att);
  }
  const bound: LesionPhoto[] = [];
  for (const p of photos) {
    const att = map.get(p.attachmentId);
    if (att) bound.push({ ...p, fileUrl: att.fileUrl });
  }
  return bound;
}

export function validateComparisonPair(first: LesionPhoto, second: LesionPhoto) {
  if (first.photoId === second.photoId) {
    return { valid: false as const, error: 'Chọn hai ảnh khác nhau để so sánh.' };
  }
  if (first.locationId !== second.locationId) {
    return { valid: false as const, error: 'Chỉ so sánh hai ảnh thuộc cùng một vị trí tổn thương.' };
  }
  if (!first.capturedAt || !second.capturedAt) {
    return { valid: false as const, error: 'Ảnh thiếu thời điểm chụp không thể xếp thứ tự trước/sau.' };
  }
  const t1 = Date.parse(first.capturedAt);
  const t2 = Date.parse(second.capturedAt);
  if (Number.isNaN(t1) || Number.isNaN(t2)) {
    return { valid: false as const, error: 'Thời điểm chụp không hợp lệ.' };
  }
  const [before, after] = t1 <= t2 ? [first, second] : [second, first];
  return { valid: true as const, before, after };
}

export function findFirstAndLatestPhotos(
  photos: readonly LesionPhoto[],
): { first: LesionPhoto; latest: LesionPhoto } | null {
  const dated = photos
    .filter(p => Boolean(p.capturedAt && p.fileUrl) && !Number.isNaN(Date.parse(p.capturedAt!)))
    .sort((a, b) => Date.parse(a.capturedAt!) - Date.parse(b.capturedAt!));
  if (dated.length < 2) return null;
  const first = dated[0];
  const latest = dated[dated.length - 1];
  if (first.photoId === latest.photoId || first.locationId !== latest.locationId) return null;
  return { first, latest };
}

export function validateEpisodeName(name: string, chronicRecordId: number) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 150) {
    return { valid: false as const, error: 'Nhập tên đợt tổn thương (1–150 ký tự).' };
  }
  return {
    valid: true as const,
    body: {
      chronic_record_id: String(chronicRecordId),
      lesion_episode_name: trimmed,
      onset_at: toOffsetIso(),
    },
  };
}

export function validateLocationName(bodyLocation: string, episodeId: number) {
  const trimmed = bodyLocation.trim();
  if (!trimmed || trimmed.length > 150) {
    return { valid: false as const, error: 'Nhập tên vị trí tổn thương (1–150 ký tự).' };
  }
  return {
    valid: true as const,
    body: {
      episode_id: String(episodeId),
      body_location: trimmed,
      onset_at: toOffsetIso(),
    },
  };
}

export function validateEpisodeRename(name: string) {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 150) {
    return { valid: false as const, error: 'Nhập tên đợt tổn thương (1–150 ký tự).' };
  }
  return { valid: true as const, body: { lesion_episode_name: trimmed } };
}

export function validateEpisodeDraft(
  draft: EpisodeDraft,
  mode: 'create' | 'edit',
  chronicRecordId?: number,
) {
  const name = draft.name.trim();
  if (!name || name.length > 255) {
    return { valid: false as const, error: 'Nhập tên đợt tổn thương (1–255 ký tự).' };
  }
  const ctx = draft.occurrenceContext.trim();
  const otherCtx = draft.otherOccurrenceContext.trim();
  if (ctx === OTHER_OCCURRENCE_CONTEXT && !otherCtx) {
    return { valid: false as const, error: 'Vui lòng mô tả hoàn cảnh xuất hiện khác.' };
  }
  const med = draft.medicationUsedNearOnset.trim();
  if (med.length > 255) {
    return { valid: false as const, error: 'Tên thuốc tối đa 255 ký tự.' };
  }
  const duration = draft.medicationDurationBeforeOnset.trim();
  if (duration.length > 100) {
    return { valid: false as const, error: 'Thời gian dùng thuốc tối đa 100 ký tự.' };
  }
  const onsetRaw = draft.onsetAt.trim();
  const onsetIso = onsetRaw
    ? (/^\d{4}-\d{2}-\d{2}$/.test(onsetRaw) ? `${onsetRaw}T00:00:00Z` : onsetRaw)
    : mode === 'create'
      ? toOffsetIso()
      : undefined;

  const body: Record<string, unknown> = {
    ...(mode === 'create' && chronicRecordId !== undefined ? { chronic_record_id: String(chronicRecordId) } : {}),
    lesion_episode_name: name,
    ...(onsetIso ? { onset_at: onsetIso } : {}),
    ...(ctx ? { occurrence_context: ctx } : {}),
    ...(ctx === OTHER_OCCURRENCE_CONTEXT ? { other_occurrence_context: otherCtx } : {}),
    ...(med ? { medication_used_near_onset: med } : {}),
    ...(duration ? { medication_duration_before_onset: duration } : {}),
    ...(duration && (draft.timeUnit === 'hour' || draft.timeUnit === 'day') ? { time_unit: draft.timeUnit } : {}),
    ...(draft.details.trim() ? { episode_details: draft.details.trim() } : {}),
  };
  return { valid: true as const, body };
}

export function hasDuplicateBodyLocation(
  candidate: string,
  locations: readonly LesionLocation[],
  excludeLocationId?: number,
): boolean {
  const norm = candidate.trim().toLowerCase();
  if (!norm) return false;
  return locations.some(
    loc => loc.locationId !== excludeLocationId && loc.bodyLocation.trim().toLowerCase() === norm,
  );
}

export function validateLocationRename(bodyLocation: string) {
  const trimmed = bodyLocation.trim();
  if (!trimmed || trimmed.length > 150) {
    return { valid: false as const, error: 'Nhập tên vị trí tổn thương (1–150 ký tự).' };
  }
  return { valid: true as const, body: { body_location: trimmed } };
}

export function validatePhotoUpdate(draft: {
  progressionStage: string;
  itchNrs: string;
  painNrs: string;
  burningNrs: string;
}) {
  const body: Record<string, unknown> = {};
  const stage = draft.progressionStage.trim();
  if (stage) body.progression_stage = stage;

  const checkNrs = (raw: string, label: string, key: string): string | null => {
    const s = raw.trim();
    if (!s) return null;
    if (!/^\d+$/.test(s)) return `${label} phải là số nguyên 0–10.`;
    const n = Number(s);
    if (n < 0 || n > 10) return `${label} phải nằm trong khoảng 0–10.`;
    body[key] = n;
    return null;
  };

  const err =
    checkNrs(draft.itchNrs, 'Mức độ ngứa', 'diem_ngua_nrs') ??
    checkNrs(draft.painNrs, 'Mức độ đau', 'diem_dau_nrs') ??
    checkNrs(draft.burningNrs, 'Mức độ bỏng rát', 'diem_bong_rat_nrs');
  if (err) return { valid: false as const, error: err };
  if (Object.keys(body).length === 0) {
    return { valid: false as const, error: 'Nhập ít nhất một thông tin cần cập nhật.' };
  }
  return { valid: true as const, body };
}

export function validateImageAsset(asset: { mimeType?: string | null; fileSize?: number | null }) {
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (mime && !ALLOWED_IMAGE_MIME.has(mime)) {
    return { valid: false as const, error: 'Định dạng ảnh chưa được hỗ trợ. Vui lòng chọn ảnh thông thường (JPG, PNG).' };
  }
  if (asset.fileSize != null && (asset.fileSize <= 0 || asset.fileSize > MAX_IMAGE_BYTES)) {
    return { valid: false as const, error: 'Dung lượng ảnh không hợp lệ (tối đa 5 MB).' };
  }
  return { valid: true as const };
}
