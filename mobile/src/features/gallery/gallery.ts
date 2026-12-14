import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt, toOffsetIso } from '@/shared/utils/dates';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

export type LesionEpisode = {
  episodeId: number;
  patientId: number;
  chronicRecordId: number;
  name: string;
  onsetAt: string | null;
  details: string | null;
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
};

export type LesionPhoto = {
  photoId: number;
  attachmentId: number;
  episodeId: number;
  locationId: number;
  capturedAt: string | null;
  progressionStage: string | null;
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
    return {
      episodeId,
      patientId,
      chronicRecordId,
      name: data.lesion_episode_name.trim(),
      onsetAt: optStr(data.onset_at),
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

export function validateImageAsset(asset: { mimeType?: string | null; fileSize?: number | null }) {
  const mime = (asset.mimeType ?? '').toLowerCase();
  if (mime && !ALLOWED_IMAGE_MIME.has(mime)) {
    return { valid: false as const, error: 'Định dạng ảnh chưa được hỗ trợ. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.' };
  }
  if (asset.fileSize != null && (asset.fileSize <= 0 || asset.fileSize > MAX_IMAGE_BYTES)) {
    return { valid: false as const, error: 'Kích thước ảnh phải lớn hơn 0 và không vượt quá 5 MiB.' };
  }
  return { valid: true as const };
}
