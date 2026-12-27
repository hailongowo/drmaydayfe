import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  type AttachmentItem,
  decodeAttachment,
  decodeAttachmentList,
  decodeLesionEpisode,
  decodeLesionEpisodes,
  decodeLesionLocation,
  decodeLesionLocations,
  decodeLesionPhoto,
  decodeLesionPhotos,
  type LesionEpisodeItem,
  type LesionLocationItem,
  type LesionPhotoItem,
} from '@/features/records/types';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { CheckMorphIcon } from '@/features/shared/MorphingIcons';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateTimeVn, formatDateVn } from '@/shared/dates';

type Props = {
  recordId: number;
  recordType: 'CAP' | 'MAN';
  recordStatus?: string;
  isClosed?: boolean;
  onTakeCharge?: () => void;
  takingCharge?: boolean;
  onZoomImage: (url: string, caption: string) => void;
};

const BODY_LOCATION_PRESETS = [
  'Mặt',
  'Cổ',
  'Ngực',
  'Bụng',
  'Lưng',
  'Cánh tay',
  'Cẳng tay',
  'Bàn tay',
  'Đùi',
  'Cẳng chân',
  'Bàn chân',
  'Toàn thân',
];

const PROGRESSION_PRESETS = ['Mới xuất hiện', 'Đang tiến triển', 'Đỉnh điểm', 'Đang thoái lui', 'Đã hết tổn thương'];

function nowDatetimeLocal(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) {
    const m = iso.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
    return m ? m[1]! : '';
  }
  const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function parseIntInRange(raw: string, min: number, max: number, label: string): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null };
  if (!/^-?\d+$/.test(trimmed)) return { value: null, error: `${label} phải là số nguyên từ ${min} đến ${max}.` };
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < min || n > max) {
    return { value: null, error: `${label} phải nằm trong khoảng ${min} đến ${max}.` };
  }
  return { value: n };
}

function formatNrsSummary(p: LesionPhotoItem): string | null {
  const parts: string[] = [];
  if (p.itchNrs != null) parts.push(`Ngứa ${p.itchNrs}/10`);
  if (p.painNrs != null) parts.push(`Đau ${p.painNrs}/10`);
  if (p.burningNrs != null) parts.push(`Bỏng rát ${p.burningNrs}/10`);
  if (p.whealCount != null) parts.push(`${p.whealCount} sẩn`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function TabGallery({
  recordId,
  recordType,
  recordStatus,
  isClosed = false,
  onTakeCharge,
  takingCharge = false,
  onZoomImage,
}: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Patient + assigned doctor lesion episodes/photos (MAN only: A103–A115)
  const [episodes, setEpisodes] = useState<LesionEpisodeItem[]>([]);
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<number | null>(null);
  const [locations, setLocations] = useState<LesionLocationItem[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<number | 'all'>('all');
  const [photos, setPhotos] = useState<LesionPhotoItem[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  // Clinic attachments (CAP & MAN: A101, A99, A100)
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [loadingAtt, setLoadingAtt] = useState(true);
  const [purpose, setPurpose] = useState('TON_THUONG_DA');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pendingDeleteAtt, setPendingDeleteAtt] = useState<AttachmentItem | null>(null);
  const [deletingAtt, setDeletingAtt] = useState(false);
  const [error, setError] = useState('');

  // Episode modal (create / edit: A103 / A109)
  const [episodeModal, setEpisodeModal] = useState<{ mode: 'create' | 'edit'; item?: LesionEpisodeItem } | null>(null);
  const [epName, setEpName] = useState('');
  const [epOnsetAt, setEpOnsetAt] = useState('');
  const [epContext, setEpContext] = useState('');
  const [epOtherContext, setEpOtherContext] = useState('');
  const [epMedName, setEpMedName] = useState('');
  const [epMedDuration, setEpMedDuration] = useState('');
  const [epTimeUnit, setEpTimeUnit] = useState<'' | 'hour' | 'day'>('');
  const [epDetails, setEpDetails] = useState('');
  const [epSaving, setEpSaving] = useState(false);
  const [epError, setEpError] = useState('');
  const [pendingDeleteEp, setPendingDeleteEp] = useState<LesionEpisodeItem | null>(null);
  const [deletingEp, setDeletingEp] = useState(false);

  // Location modal (create / edit: A104 / A110)
  const [locationModal, setLocationModal] = useState<{ mode: 'create' | 'edit'; item?: LesionLocationItem } | null>(null);
  const [locBody, setLocBody] = useState('');
  const [locOnsetAt, setLocOnsetAt] = useState('');
  const [locContext, setLocContext] = useState('');
  const [locMedName, setLocMedName] = useState('');
  const [locMedDuration, setLocMedDuration] = useState('');
  const [locTimeUnit, setLocTimeUnit] = useState<'' | 'hour' | 'day'>('');
  const [locSaving, setLocSaving] = useState(false);
  const [locError, setLocError] = useState('');
  const [pendingDeleteLoc, setPendingDeleteLoc] = useState<LesionLocationItem | null>(null);
  const [deletingLoc, setDeletingLoc] = useState(false);

  // Photo modal (create / edit: A99 + A105 / A111)
  const [photoModal, setPhotoModal] = useState<{ mode: 'create' | 'edit'; item?: LesionPhotoItem } | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoLocId, setPhotoLocId] = useState('');
  const [photoCapturedAt, setPhotoCapturedAt] = useState('');
  const [photoStage, setPhotoStage] = useState('');
  const [photoItch, setPhotoItch] = useState('');
  const [photoPain, setPhotoPain] = useState('');
  const [photoBurn, setPhotoBurn] = useState('');
  const [photoWheals, setPhotoWheals] = useState('');
  const [photoAuas, setPhotoAuas] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [pendingDeletePhoto, setPendingDeletePhoto] = useState<LesionPhotoItem | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

  const isPendingRecord = recordStatus === 'pending';
  const canEditLesions = !isClosed && !isPendingRecord;

  useEffect(() => {
    let active = true;
    setError('');
    setLoadingAtt(true);
    setAttachments([]);

    void client
      .get('A101', { query: { record_id: recordId } }, decodeAttachmentList)
      .then(list => {
        if (active) setAttachments(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAtt(false);
      });

    if (recordType !== 'MAN') {
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setEpisodes([]);
    setSelectedEpisodeId(null);
    setLocations([]);
    setPhotos([]);
    setCompareIds([]);

    void client
      .get('A115', { query: { chronic_record_id: recordId } }, decodeLesionEpisodes)
      .then(list => {
        if (!active) return;
        setEpisodes(list);
        if (list.length > 0) setSelectedEpisodeId(list[0]!.episodeId);
      })
      .catch(err => {
        if (active) setError(describeError(err, 'Không tải được danh sách đợt tổn thương.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [client, recordId, recordType]);

  useEffect(() => {
    if (!selectedEpisodeId) {
      setLocations([]);
      setPhotos([]);
      return;
    }
    let active = true;
    setSelectedLocationId('all');
    setCompareIds([]);
    void Promise.allSettled([
      client.get('A113', { query: { episode_id: selectedEpisodeId } }, decodeLesionLocations),
      client.get('A114', { query: { episode_id: selectedEpisodeId } }, decodeLesionPhotos),
    ]).then(([locRes, photoRes]) => {
      if (!active) return;
      if (locRes.status === 'fulfilled') setLocations(locRes.value);
      if (photoRes.status === 'fulfilled') setPhotos(photoRes.value);
    });
    return () => {
      active = false;
    };
  }, [client, selectedEpisodeId]);

  const locationMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const loc of locations) map.set(loc.locationId, loc.bodyPart);
    return map;
  }, [locations]);

  const selectedEpisode = useMemo(
    () => episodes.find(e => e.episodeId === selectedEpisodeId) ?? null,
    [episodes, selectedEpisodeId],
  );

  const selectedLocation = useMemo(
    () => (selectedLocationId === 'all' ? null : locations.find(l => l.locationId === selectedLocationId) ?? null),
    [locations, selectedLocationId],
  );

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading || isClosed) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Tệp vượt quá 5 MB. Hãy chọn ảnh hoặc PDF nhỏ hơn.');
      return;
    }

    const form = new FormData();
    form.append('file', file);
    form.append('record_id', String(recordId));
    form.append('purpose_category', purpose);
    if (description.trim()) form.append('file_description', description.trim());

    setUploading(true);
    setError('');
    try {
      const created = await client.write('A99', { body: form }, decodeAttachment);
      setAttachments(prev => [created, ...prev]);
      setDescription('');
      pushToast('Đã tải ảnh/tệp đính kèm lên hồ sơ.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không tải được tệp đính kèm lên hệ thống.'));
    } finally {
      setUploading(false);
    }
  }

  async function confirmDeleteAttachment() {
    if (!pendingDeleteAtt || deletingAtt || isClosed) return;
    const att = pendingDeleteAtt;
    setDeletingAtt(true);
    setError('');
    try {
      await client.write('A100', { path: { attachment_id: att.attachmentId } }, () => undefined);
      setAttachments(prev => prev.filter(a => a.attachmentId !== att.attachmentId));
      setPendingDeleteAtt(null);
      pushToast('Đã xóa tệp đính kèm.');
    } catch (err) {
      setError(describeError(err, 'Không thể xóa tệp (có thể tệp đang gắn với ảnh tổn thương).'));
    } finally {
      setDeletingAtt(false);
    }
  }

  /* -------------------- Lesion Episode CRUD (A103 / A109 / A106) -------------------- */
  function openCreateEpisode() {
    setEpName('');
    setEpOnsetAt(nowDatetimeLocal());
    setEpContext('');
    setEpOtherContext('');
    setEpMedName('');
    setEpMedDuration('');
    setEpTimeUnit('');
    setEpDetails('');
    setEpError('');
    setEpisodeModal({ mode: 'create' });
  }

  function openEditEpisode(ep: LesionEpisodeItem) {
    setEpName(ep.name ?? '');
    setEpOnsetAt(toDatetimeLocal(ep.startDate));
    setEpContext(ep.occurrenceContext ?? '');
    setEpOtherContext(ep.otherOccurrenceContext ?? '');
    setEpMedName(ep.medicationUsedNearOnset ?? '');
    setEpMedDuration(ep.medicationDurationBeforeOnset ?? '');
    setEpTimeUnit(ep.timeUnit === 'hour' || ep.timeUnit === 'day' ? ep.timeUnit : '');
    setEpDetails(ep.notes ?? '');
    setEpError('');
    setEpisodeModal({ mode: 'edit', item: ep });
  }

  async function submitEpisode(e: FormEvent) {
    e.preventDefault();
    if (!episodeModal || epSaving || !canEditLesions) return;
    const name = epName.trim();
    if (!name) {
      setEpError('Vui lòng nhập tên đợt tổn thương.');
      return;
    }
    if (!epOnsetAt) {
      setEpError('Vui lòng chọn thời điểm khởi phát.');
      return;
    }
    const onsetIso = new Date(epOnsetAt).toISOString();

    const body: Record<string, unknown> = {
      lesion_episode_name: name,
      onset_at: onsetIso,
    };
    if (episodeModal.mode === 'create') {
      body.chronic_record_id = String(recordId);
    }
    if (epContext.trim() || episodeModal.mode === 'edit') body.occurrence_context = epContext.trim();
    if (epOtherContext.trim() || episodeModal.mode === 'edit') body.other_occurrence_context = epOtherContext.trim();
    if (epMedName.trim() || episodeModal.mode === 'edit') body.medication_used_near_onset = epMedName.trim();
    if (epMedDuration.trim() || episodeModal.mode === 'edit') {
      body.medication_duration_before_onset = epMedDuration.trim();
    }
    if (epTimeUnit) body.time_unit = epTimeUnit;
    if (epDetails.trim() || episodeModal.mode === 'edit') body.episode_details = epDetails.trim();

    setEpSaving(true);
    setEpError('');
    try {
      if (episodeModal.mode === 'create') {
        const created = await client.write('A103', { body }, decodeLesionEpisode);
        setEpisodes(prev => [created, ...prev]);
        setSelectedEpisodeId(created.episodeId);
        pushToast(`Đã tạo đợt tổn thương "${created.name ?? `#${created.episodeId}`}".`, 'ok');
      } else if (episodeModal.item) {
        const updated = await client.write(
          'A109',
          { path: { lesion_episode_id: episodeModal.item.episodeId }, body },
          decodeLesionEpisode,
        );
        setEpisodes(prev => prev.map(item => (item.episodeId === updated.episodeId ? updated : item)));
        pushToast('Đã cập nhật thông tin đợt tổn thương.', 'ok');
      }
      setEpisodeModal(null);
    } catch (err) {
      setEpError(describeError(err, 'Không thể lưu đợt tổn thương.'));
    } finally {
      setEpSaving(false);
    }
  }

  async function confirmDeleteEpisode() {
    if (!pendingDeleteEp || deletingEp || !canEditLesions) return;
    const ep = pendingDeleteEp;
    setDeletingEp(true);
    setError('');
    try {
      await client.write('A106', { path: { lesion_episode_id: ep.episodeId } }, () => undefined);
      setEpisodes(prev => {
        const remaining = prev.filter(item => item.episodeId !== ep.episodeId);
        setSelectedEpisodeId(cur => (cur === ep.episodeId ? (remaining[0]?.episodeId ?? null) : cur));
        return remaining;
      });
      setPendingDeleteEp(null);
      pushToast(`Đã xóa đợt tổn thương "${ep.name ?? `#${ep.episodeId}`}".`);
    } catch (err) {
      setPendingDeleteEp(null);
      setError(describeError(err, 'Không thể xóa đợt tổn thương (hãy xóa hết vị trí và ảnh trước).'));
    } finally {
      setDeletingEp(false);
    }
  }

  /* -------------------- Lesion Location CRUD (A104 / A110 / A107) -------------------- */
  function openCreateLocation() {
    if (!selectedEpisodeId) return;
    setLocBody('');
    setLocOnsetAt('');
    setLocContext('');
    setLocMedName('');
    setLocMedDuration('');
    setLocTimeUnit('');
    setLocError('');
    setLocationModal({ mode: 'create' });
  }

  function openEditLocation(loc: LesionLocationItem) {
    setLocBody(loc.bodyPart);
    setLocOnsetAt(toDatetimeLocal(loc.onsetAt));
    setLocContext(loc.occurrenceContext ?? '');
    setLocMedName(loc.relatedMedicineName ?? '');
    setLocMedDuration(loc.medicationDurationBeforeOnset ?? '');
    setLocTimeUnit(loc.timeUnit === 'hour' || loc.timeUnit === 'day' ? loc.timeUnit : '');
    setLocError('');
    setLocationModal({ mode: 'edit', item: loc });
  }

  async function submitLocation(e: FormEvent) {
    e.preventDefault();
    if (!locationModal || !selectedEpisodeId || locSaving || !canEditLesions) return;
    const bodyLocation = locBody.trim();
    if (!bodyLocation) {
      setLocError('Vui lòng nhập hoặc chọn vị trí tổn thương trên cơ thể.');
      return;
    }
    const body: Record<string, unknown> = { body_location: bodyLocation };
    if (locationModal.mode === 'create') body.episode_id = String(selectedEpisodeId);
    if (locOnsetAt) body.onset_at = new Date(locOnsetAt).toISOString();
    if (locContext.trim() || locationModal.mode === 'edit') body.occurrence_context = locContext.trim();
    if (locMedName.trim() || locationModal.mode === 'edit') body.related_medicine_name = locMedName.trim();
    if (locMedDuration.trim() || locationModal.mode === 'edit') {
      body.medication_duration_before_onset = locMedDuration.trim();
    }
    if (locTimeUnit) body.time_unit = locTimeUnit;

    setLocSaving(true);
    setLocError('');
    try {
      if (locationModal.mode === 'create') {
        const created = await client.write('A104', { body }, decodeLesionLocation);
        setLocations(prev => [...prev, created]);
        setSelectedLocationId(created.locationId);
        pushToast(`Đã thêm vị trí "${created.bodyPart}".`, 'ok');
      } else if (locationModal.item) {
        const updated = await client.write(
          'A110',
          { path: { lesion_location_id: locationModal.item.locationId }, body },
          decodeLesionLocation,
        );
        setLocations(prev => prev.map(item => (item.locationId === updated.locationId ? updated : item)));
        pushToast('Đã cập nhật vị trí tổn thương.', 'ok');
      }
      setLocationModal(null);
    } catch (err) {
      setLocError(describeError(err, 'Không thể lưu vị trí tổn thương.'));
    } finally {
      setLocSaving(false);
    }
  }

  async function confirmDeleteLocation() {
    if (!pendingDeleteLoc || deletingLoc || !canEditLesions) return;
    const loc = pendingDeleteLoc;
    setDeletingLoc(true);
    setError('');
    try {
      await client.write('A107', { path: { lesion_location_id: loc.locationId } }, () => undefined);
      setLocations(prev => prev.filter(item => item.locationId !== loc.locationId));
      setSelectedLocationId(cur => (cur === loc.locationId ? 'all' : cur));
      setPendingDeleteLoc(null);
      pushToast(`Đã xóa vị trí "${loc.bodyPart}".`);
    } catch (err) {
      setPendingDeleteLoc(null);
      setError(describeError(err, 'Không thể xóa vị trí (vị trí vẫn còn ảnh tổn thương).'));
    } finally {
      setDeletingLoc(false);
    }
  }

  /* -------------------- Lesion Photo CRUD (A99 + A105 / A111 / A108) -------------------- */
  function openCreatePhoto() {
    if (!selectedEpisodeId) return;
    setPhotoFile(null);
    setPhotoLocId(selectedLocationId !== 'all' ? String(selectedLocationId) : '');
    setPhotoCapturedAt(nowDatetimeLocal());
    setPhotoStage('');
    setPhotoItch('');
    setPhotoPain('');
    setPhotoBurn('');
    setPhotoWheals('');
    setPhotoAuas('');
    setPhotoError('');
    setPhotoModal({ mode: 'create' });
  }

  function openEditPhoto(photo: LesionPhotoItem) {
    setPhotoFile(null);
    setPhotoLocId(photo.locationId != null ? String(photo.locationId) : '');
    setPhotoCapturedAt(toDatetimeLocal(photo.capturedAt));
    setPhotoStage(photo.progressionStage ?? '');
    setPhotoItch(photo.itchNrs != null ? String(photo.itchNrs) : '');
    setPhotoPain(photo.painNrs != null ? String(photo.painNrs) : '');
    setPhotoBurn(photo.burningNrs != null ? String(photo.burningNrs) : '');
    setPhotoWheals(photo.whealCount != null ? String(photo.whealCount) : '');
    setPhotoAuas(photo.localAuasIndex != null ? String(photo.localAuasIndex) : '');
    setPhotoError('');
    setPhotoModal({ mode: 'edit', item: photo });
  }

  async function submitPhoto(e: FormEvent) {
    e.preventDefault();
    if (!photoModal || !selectedEpisodeId || photoSaving || !canEditLesions) return;

    if (photoModal.mode === 'create') {
      if (!photoFile) {
        setPhotoError('Vui lòng chọn tệp ảnh tổn thương để tải lên.');
        return;
      }
      if (photoFile.size > 5 * 1024 * 1024) {
        setPhotoError('Ảnh vượt quá 5 MB. Hãy chọn ảnh nhỏ hơn.');
        return;
      }
    }

    const itch = parseIntInRange(photoItch, 0, 10, 'Điểm ngứa NRS');
    if (itch.error) {
      setPhotoError(itch.error);
      return;
    }
    const pain = parseIntInRange(photoPain, 0, 10, 'Điểm đau NRS');
    if (pain.error) {
      setPhotoError(pain.error);
      return;
    }
    const burn = parseIntInRange(photoBurn, 0, 10, 'Điểm bỏng rát NRS');
    if (burn.error) {
      setPhotoError(burn.error);
      return;
    }
    const wheals = parseIntInRange(photoWheals, 0, 9999, 'Số lượng sẩn');
    if (wheals.error) {
      setPhotoError(wheals.error);
      return;
    }
    const auas = parseIntInRange(photoAuas, 0, 12, 'Chỉ số AUAS tại chỗ');
    if (auas.error) {
      setPhotoError(auas.error);
      return;
    }

    setPhotoSaving(true);
    setPhotoError('');
    try {
      if (photoModal.mode === 'create' && photoFile) {
        const fd = new FormData();
        fd.append('file', photoFile);
        fd.append('record_id', String(recordId));
        fd.append('purpose_category', 'TON_THUONG_DA');
        if (photoStage.trim()) fd.append('file_description', photoStage.trim());
        const att = await client.write('A99', { body: fd }, decodeAttachment);
        setAttachments(prev => [att, ...prev]);

        const body: Record<string, unknown> = {
          attachment_id: String(att.attachmentId),
          episode_id: String(selectedEpisodeId),
        };
        if (photoLocId) body.location_id = photoLocId;
        if (photoCapturedAt) body.captured_at = new Date(photoCapturedAt).toISOString();
        if (photoStage.trim()) body.progression_stage = photoStage.trim();
        if (itch.value !== null) body.diem_ngua_nrs = itch.value;
        if (pain.value !== null) body.diem_dau_nrs = pain.value;
        if (burn.value !== null) body.diem_bong_rat_nrs = burn.value;
        if (wheals.value !== null) body.wheal_count = wheals.value;
        if (auas.value !== null) body.local_auas_index = auas.value;

        const created = await client.write('A105', { body }, decodeLesionPhoto);
        setPhotos(prev => [created, ...prev]);
        pushToast('Đã thêm ảnh tổn thương vào đợt.', 'ok');
      } else if (photoModal.mode === 'edit' && photoModal.item) {
        const body: Record<string, unknown> = {
          progression_stage: photoStage.trim(),
        };
        if (photoCapturedAt) body.captured_at = new Date(photoCapturedAt).toISOString();
        if (itch.value !== null) body.diem_ngua_nrs = itch.value;
        if (pain.value !== null) body.diem_dau_nrs = pain.value;
        if (burn.value !== null) body.diem_bong_rat_nrs = burn.value;
        if (wheals.value !== null) body.wheal_count = wheals.value;
        if (auas.value !== null) body.local_auas_index = auas.value;

        const updated = await client.write(
          'A111',
          { path: { photo_id: photoModal.item.photoId }, body },
          decodeLesionPhoto,
        );
        setPhotos(prev => prev.map(item => (item.photoId === updated.photoId ? updated : item)));
        pushToast('Đã cập nhật thông tin ảnh tổn thương.', 'ok');
      }
      setPhotoModal(null);
    } catch (err) {
      setPhotoError(describeError(err, 'Không thể lưu ảnh tổn thương.'));
    } finally {
      setPhotoSaving(false);
    }
  }

  async function confirmDeletePhoto() {
    if (!pendingDeletePhoto || deletingPhoto || !canEditLesions) return;
    const photo = pendingDeletePhoto;
    setDeletingPhoto(true);
    setError('');
    try {
      await client.write('A108', { path: { photo_id: photo.photoId } }, () => undefined);
      setPhotos(prev => prev.filter(item => item.photoId !== photo.photoId));
      setCompareIds(prev => prev.filter(id => id !== photo.photoId));
      setPendingDeletePhoto(null);
      pushToast('Đã xóa ảnh tổn thương khỏi đợt.');
    } catch (err) {
      setPendingDeletePhoto(null);
      setError(describeError(err, 'Không thể xóa ảnh tổn thương.'));
    } finally {
      setDeletingPhoto(false);
    }
  }

  const visiblePhotos =
    selectedLocationId === 'all' ? photos : photos.filter(p => p.locationId === selectedLocationId);

  const comparedPhotos = compareIds
    .map(id => photos.find(p => p.photoId === id))
    .filter((p): p is LesionPhotoItem => !!p);

  function toggleCompare(photoId: number) {
    setCompareIds(prev => {
      if (prev.includes(photoId)) return prev.filter(x => x !== photoId);
      if (prev.length >= 2) return [prev[1]!, photoId];
      return [...prev, photoId];
    });
  }

  return (
    <div className="pane">
      {isClosed && (
        <div className="alert warn" style={{ marginBottom: 12 }}>
          <Icon name="lock" size={18} />
          <div>Hồ sơ bệnh án đang ở chế độ khóa ghi. Tải lên, chỉnh sửa và xóa ảnh đã được vô hiệu hóa.</div>
        </div>
      )}

      {error && (
        <div className="alert err" role="alert">
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {/* Clinic Attachments & Photos (A101 / A99 / A100) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <Icon name="image" size={18} />
            Ảnh chụp tại phòng khám &amp; Tệp đính kèm
          </h3>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Phân loại tệp"
              style={{ width: 'auto', minHeight: 36, padding: '4px 10px' }}
              value={purpose}
              disabled={isClosed}
              onChange={e => setPurpose(e.target.value)}
            >
              <option value="TON_THUONG_DA">Tổn thương da</option>
              <option value="PHU_MACH">Phù mạch</option>
              <option value="XET_NGHIEM">Kết quả xét nghiệm</option>
              <option value="KHAC">Tài liệu khác</option>
            </select>
            <input
              type="text"
              style={{ width: 190, minHeight: 36, padding: '4px 10px' }}
              value={description}
              disabled={isClosed}
              onChange={e => setDescription(e.target.value)}
              placeholder="Mô tả ảnh/tệp…"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              hidden
              disabled={isClosed}
              onChange={e => void handleFileChange(e)}
            />
            <button
              type="button"
              className="btn sm"
              disabled={uploading || isClosed}
              onClick={() => fileInputRef.current?.click()}
            >
              <Icon name="plus" size={15} />
              {uploading ? 'Đang tải lên…' : 'Tải ảnh / PDF'}
            </button>
          </div>
        </header>

        {loadingAtt ? (
          <SkeletonPlaceholder variant="card" />
        ) : attachments.length === 0 ? (
          <div className="empty">Chưa có tệp đính kèm nào trên hồ sơ này.</div>
        ) : (
          <div className="gallery">
            {attachments.map(att => {
              const url = client.resolveMediaUrl(att.fileUrl);
              const isImg =
                (att.mediaType ?? '').startsWith('image/') ||
                /\.(png|jpe?g|webp|gif)$/i.test(att.originalFileName);
              return (
                <div key={att.attachmentId} className="gitem">
                  {url && isImg ? (
                    <img
                      src={url}
                      alt={att.fileDescription ?? att.originalFileName}
                      onClick={() =>
                        onZoomImage(
                          url,
                          `${att.fileDescription ?? att.originalFileName} · ${formatDateTimeVn(att.createdAt)}`,
                        )
                      }
                    />
                  ) : (
                    <div className="empty" style={{ border: 0, borderRadius: 0 }}>
                      {url ? (
                        <a href={url} target="_blank" rel="noreferrer" className="btn sec sm">
                          Mở tệp ({att.fileFormat ?? 'PDF/File'})
                        </a>
                      ) : (
                        att.originalFileName
                      )}
                    </div>
                  )}
                  <div className="gi">
                    <div style={{ minWidth: 0 }}>
                      <b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {att.fileDescription ?? att.originalFileName}
                      </b>
                      <div className="sm muted">{formatDateTimeVn(att.createdAt)}</div>
                    </div>
                    {!isClosed && (
                      <button
                        type="button"
                        className="btn ghost sm"
                        aria-label="Xóa tệp"
                        onClick={() => setPendingDeleteAtt(att)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* MAN lesion gallery: Patient & Assigned Doctor CRUD (A103–A115) */}
      {recordType === 'MAN' && (
        <section className="card">
          <header className="card-h">
            <h3>
              Ảnh tổn thương theo đợt <span className="src bs">BN &amp; BS phụ trách</span>
            </h3>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {compareIds.length > 0 && (
                <button type="button" className="btn sec sm" onClick={() => setCompareIds([])}>
                  Bỏ chọn so sánh ({compareIds.length}/2)
                </button>
              )}
              {canEditLesions && (
                <button type="button" className="btn sm" onClick={openCreateEpisode}>
                  <Icon name="plus" size={15} />
                  Thêm đợt mới
                </button>
              )}
            </div>
          </header>

          {!isClosed && isPendingRecord && (
            <div className="alert info" style={{ marginBottom: 12 }}>
              <Icon name="info" size={18} />
              <div style={{ flex: 1 }}>
                Hồ sơ đang ở trạng thái <b>Chờ xử lý</b>. Hãy tiếp nhận hồ sơ để thêm hoặc chỉnh sửa đợt, vị trí và ảnh
                tổn thương của bệnh nhân.
              </div>
              {onTakeCharge && (
                <button type="button" className="btn sm" disabled={takingCharge} onClick={onTakeCharge}>
                  <Icon name="check" size={14} />
                  {takingCharge ? 'Đang tiếp nhận…' : 'Tiếp nhận hồ sơ'}
                </button>
              )}
            </div>
          )}

          <p className="note">
            Theo dõi và cập nhật đợt, vị trí và ảnh tổn thương da. Chọn tối đa 2 ảnh để so sánh diễn tiến theo thời gian.
          </p>

          {loading ? (
            <SkeletonPlaceholder variant="detail" />
          ) : episodes.length === 0 ? (
            <div className="empty">
              <div>Chưa có đợt ảnh tổn thương nào cho hồ sơ mạn tính này.</div>
              {canEditLesions && (
                <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={openCreateEpisode}>
                  <Icon name="plus" size={15} />
                  Tạo đợt tổn thương đầu tiên
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="row" style={{ marginBottom: 12, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <label className="sm muted" htmlFor="gal-ep">
                    Đợt tổn thương:
                  </label>
                  <select
                    id="gal-ep"
                    style={{ width: 'auto', minHeight: 36 }}
                    value={selectedEpisodeId ?? ''}
                    onChange={e => setSelectedEpisodeId(Number(e.target.value))}
                  >
                    {episodes.map(ep => (
                      <option key={ep.episodeId} value={ep.episodeId}>
                        {ep.name ? `${ep.name} (#${ep.episodeId})` : `Đợt #${ep.episodeId}`} · Khởi phát{' '}
                        {formatDateTimeVn(ep.startDate)}
                        {ep.endDate ? ` – ${formatDateVn(ep.endDate)}` : ''}
                      </option>
                    ))}
                  </select>
                  {canEditLesions && selectedEpisode && (
                    <>
                      <button
                        type="button"
                        className="btn sec sm"
                        aria-label="Sửa đợt tổn thương"
                        title="Sửa thông tin đợt"
                        onClick={() => openEditEpisode(selectedEpisode)}
                      >
                        <Icon name="edit" size={14} />
                        Sửa đợt
                      </button>
                      <button
                        type="button"
                        className="btn ghost sm"
                        style={{ color: 'var(--err)' }}
                        aria-label="Xóa đợt tổn thương"
                        title="Xóa đợt"
                        onClick={() => setPendingDeleteEp(selectedEpisode)}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </>
                  )}
                </div>

                {canEditLesions && selectedEpisode && (
                  <button type="button" className="btn sm" onClick={openCreatePhoto}>
                    <Icon name="plus" size={15} />
                    Thêm ảnh tổn thương
                  </button>
                )}
              </div>

              <div className="row" style={{ marginBottom: 12, justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div className="chips">
                  <button
                    type="button"
                    className={`chip-btn ${selectedLocationId === 'all' ? 'on' : ''}`}
                    onClick={() => setSelectedLocationId('all')}
                  >
                    {selectedLocationId === 'all' && <CheckMorphIcon checked={true} size={14} />}
                    Tất cả vị trí ({photos.length})
                  </button>
                  {locations.map(loc => (
                    <button
                      key={loc.locationId}
                      type="button"
                      className={`chip-btn ${selectedLocationId === loc.locationId ? 'on' : ''}`}
                      onClick={() => setSelectedLocationId(loc.locationId)}
                    >
                      {selectedLocationId === loc.locationId && <CheckMorphIcon checked={true} size={14} />}
                      {loc.bodyPart}
                    </button>
                  ))}
                  {canEditLesions && selectedEpisode && (
                    <button type="button" className="chip-btn" onClick={openCreateLocation}>
                      <Icon name="plus" size={13} />
                      Thêm vị trí
                    </button>
                  )}
                </div>

                {canEditLesions && selectedLocation && (
                  <div className="row" style={{ gap: 6 }}>
                    <button
                      type="button"
                      className="btn sec sm"
                      onClick={() => openEditLocation(selectedLocation)}
                    >
                      <Icon name="edit" size={14} />
                      Sửa vị trí
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      style={{ color: 'var(--err)' }}
                      aria-label="Xóa vị trí tổn thương"
                      onClick={() => setPendingDeleteLoc(selectedLocation)}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                )}
              </div>

              {selectedEpisode && (
                <div className="card" style={{ background: 'var(--surface-tint)', marginBottom: 14, padding: '12px 14px' }}>
                  <dl className="kv">
                    <dt>Tên đợt</dt>
                    <dd>
                      <b>{selectedEpisode.name ?? `Đợt #${selectedEpisode.episodeId}`}</b>
                    </dd>
                    <dt>Khởi phát</dt>
                    <dd>{formatDateTimeVn(selectedEpisode.startDate)}</dd>
                    {selectedEpisode.occurrenceContext && (
                      <>
                        <dt>Hoàn cảnh xuất hiện</dt>
                        <dd>
                          {selectedEpisode.occurrenceContext}
                          {selectedEpisode.otherOccurrenceContext ? ` (${selectedEpisode.otherOccurrenceContext})` : ''}
                        </dd>
                      </>
                    )}
                    {selectedEpisode.medicationUsedNearOnset && (
                      <>
                        <dt>Thuốc dùng gần khởi phát</dt>
                        <dd>
                          {selectedEpisode.medicationUsedNearOnset}
                          {selectedEpisode.medicationDurationBeforeOnset
                            ? ` (${selectedEpisode.medicationDurationBeforeOnset}${
                                selectedEpisode.timeUnit === 'hour'
                                  ? ' giờ'
                                  : selectedEpisode.timeUnit === 'day'
                                    ? ' ngày'
                                    : ''
                              })`
                            : ''}
                        </dd>
                      </>
                    )}
                    {selectedEpisode.notes && (
                      <>
                        <dt>Mô tả / Ghi chú</dt>
                        <dd>{selectedEpisode.notes}</dd>
                      </>
                    )}
                  </dl>
                </div>
              )}

              {comparedPhotos.length === 2 && (
                <div className="card" style={{ background: 'var(--surface-tint)', marginBottom: 16 }}>
                  <div className="subh" style={{ marginTop: 0 }}>
                    So sánh song song 2 thời điểm
                  </div>
                  <div className="grid-2">
                    {comparedPhotos.map(p => {
                      const url = client.resolveMediaUrl(p.fileUrl);
                      const bodyPart = p.locationId ? locationMap.get(p.locationId) : undefined;
                      const nrs = formatNrsSummary(p);
                      const title = p.progressionStage ?? p.caption ?? `Ảnh #${p.photoId}`;
                      return (
                        <div key={p.photoId} className="gitem">
                          {url ? (
                            <img
                              src={url}
                              alt={title}
                              onClick={() =>
                                onZoomImage(
                                  url,
                                  `${title}${bodyPart ? ` · ${bodyPart}` : ''} · ${formatDateTimeVn(p.capturedAt)}`,
                                )
                              }
                            />
                          ) : (
                            <div className="empty">Không có URL ảnh</div>
                          )}
                          <div className="gi">
                            <div>
                              <b>{title}</b>
                              {bodyPart && (
                                <span className="src auto" style={{ marginLeft: 6 }}>
                                  {bodyPart}
                                </span>
                              )}
                              <div className="sm muted">{formatDateTimeVn(p.capturedAt)}</div>
                              {nrs && (
                                <div className="sm" style={{ marginTop: 2 }}>
                                  {nrs}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {visiblePhotos.length === 0 ? (
                <div className="empty">Không có ảnh nào ở vị trí đã chọn.</div>
              ) : (
                <div className="gallery">
                  {visiblePhotos.map(p => {
                    const url = client.resolveMediaUrl(p.fileUrl);
                    const isCmp = compareIds.includes(p.photoId);
                    const bodyPart = p.locationId ? locationMap.get(p.locationId) : undefined;
                    const nrs = formatNrsSummary(p);
                    const title = p.progressionStage ?? p.caption ?? `Ảnh #${p.photoId}`;
                    return (
                      <div
                        key={p.photoId}
                        className="gitem"
                        style={{
                          borderColor: isCmp ? 'var(--pri)' : undefined,
                          boxShadow: isCmp ? '0 0 0 2px var(--pri-50)' : undefined,
                        }}
                      >
                        {url ? (
                          <img
                            src={url}
                            alt={title}
                            onClick={() =>
                              onZoomImage(
                                url,
                                `${title}${bodyPart ? ` · ${bodyPart}` : ''} · ${formatDateTimeVn(p.capturedAt)}`,
                              )
                            }
                          />
                        ) : (
                          <div className="empty">Chưa có đường dẫn ảnh</div>
                        )}
                        <div className="gi">
                          <div style={{ minWidth: 0 }}>
                            <b>{title}</b>
                            {bodyPart && (
                              <div className="sm">
                                <span className="src auto">{bodyPart}</span>
                              </div>
                            )}
                            <div className="sm muted">{formatDateTimeVn(p.capturedAt)}</div>
                            {nrs && (
                              <div className="sm" style={{ marginTop: 2 }}>
                                {nrs}
                              </div>
                            )}
                          </div>
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className={`btn ${isCmp ? 'ok' : 'sec'} sm`}
                              onClick={() => toggleCompare(p.photoId)}
                            >
                              {isCmp ? 'Đang so sánh' : 'So sánh'}
                            </button>
                            {canEditLesions && (
                              <>
                                <button
                                  type="button"
                                  className="btn ghost sm icon-only"
                                  aria-label="Sửa thông tin ảnh"
                                  title="Sửa thông tin ảnh"
                                  onClick={() => openEditPhoto(p)}
                                >
                                  <Icon name="edit" size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn ghost sm icon-only"
                                  style={{ color: 'var(--err)' }}
                                  aria-label="Xóa ảnh tổn thương"
                                  title="Xóa ảnh"
                                  onClick={() => setPendingDeletePhoto(p)}
                                >
                                  <Icon name="trash" size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Episode Modal */}
      {episodeModal && (
        <Modal
          title={episodeModal.mode === 'create' ? 'Tạo đợt tổn thương mới' : 'Chỉnh sửa đợt tổn thương'}
          busy={epSaving}
          onClose={() => setEpisodeModal(null)}
        >
          <form onSubmit={e => void submitEpisode(e)} noValidate>
            {epError && (
              <div className="alert err" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="alert-circle" size={17} />
                <div>{epError}</div>
              </div>
            )}
            <div className="grid-2" style={{ marginBottom: 12 }}>
              <div className="fld">
                <label className="lbl" htmlFor="ep-name">
                  <span>Tên đợt tổn thương</span>
                  <b className="req">*</b>
                </label>
                <input
                  id="ep-name"
                  type="text"
                  maxLength={255}
                  value={epName}
                  onChange={e => setEpName(e.target.value)}
                  placeholder="VD: Đợt bùng phát tháng 12"
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="ep-onset">
                  <span>Thời điểm khởi phát</span>
                  <b className="req">*</b>
                </label>
                <input
                  id="ep-onset"
                  type="datetime-local"
                  value={epOnsetAt}
                  onChange={e => setEpOnsetAt(e.target.value)}
                />
              </div>
            </div>
            <div className="grid-2" style={{ marginBottom: 12 }}>
              <div className="fld">
                <label className="lbl" htmlFor="ep-context">
                  <span>Hoàn cảnh xuất hiện</span>
                </label>
                <input
                  id="ep-context"
                  type="text"
                  maxLength={255}
                  value={epContext}
                  onChange={e => setEpContext(e.target.value)}
                  placeholder="VD: Sau ăn hải sản, lạnh, vận động…"
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="ep-other-context">
                  <span>Hoàn cảnh khác</span>
                </label>
                <input
                  id="ep-other-context"
                  type="text"
                  maxLength={255}
                  value={epOtherContext}
                  onChange={e => setEpOtherContext(e.target.value)}
                  placeholder="Mô tả bổ sung (nếu có)"
                />
              </div>
            </div>
            <div className="grid" style={{ marginBottom: 12 }}>
              <div className="fld">
                <label className="lbl" htmlFor="ep-med">
                  <span>Thuốc dùng gần khởi phát</span>
                </label>
                <input
                  id="ep-med"
                  type="text"
                  maxLength={255}
                  value={epMedName}
                  onChange={e => setEpMedName(e.target.value)}
                  placeholder="VD: Cetirizine 10mg"
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="ep-med-dur">
                  <span>Thời gian dùng trước khởi phát</span>
                </label>
                <input
                  id="ep-med-dur"
                  type="text"
                  maxLength={100}
                  value={epMedDuration}
                  onChange={e => setEpMedDuration(e.target.value)}
                  placeholder="VD: 2"
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="ep-unit">
                  <span>Đơn vị thời gian</span>
                </label>
                <select
                  id="ep-unit"
                  value={epTimeUnit}
                  onChange={e => setEpTimeUnit(e.target.value as '' | 'hour' | 'day')}
                >
                  <option value="">Không chọn</option>
                  <option value="hour">Giờ</option>
                  <option value="day">Ngày</option>
                </select>
              </div>
            </div>
            <div className="fld" style={{ marginBottom: 16 }}>
              <label className="lbl" htmlFor="ep-details">
                <span>Chi tiết / Ghi chú lâm sàng</span>
              </label>
              <textarea
                id="ep-details"
                rows={3}
                value={epDetails}
                onChange={e => setEpDetails(e.target.value)}
                placeholder="Ghi chú diễn biến, đáp ứng điều trị…"
              />
            </div>
            <div className="acts">
              <button type="button" className="btn sec" disabled={epSaving} onClick={() => setEpisodeModal(null)}>
                Hủy
              </button>
              <button type="submit" className="btn" disabled={epSaving}>
                {epSaving ? 'Đang lưu…' : episodeModal.mode === 'create' ? 'Tạo đợt tổn thương' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Location Modal */}
      {locationModal && (
        <Modal
          title={locationModal.mode === 'create' ? 'Thêm vị trí tổn thương' : 'Chỉnh sửa vị trí tổn thương'}
          busy={locSaving}
          onClose={() => setLocationModal(null)}
        >
          <form onSubmit={e => void submitLocation(e)} noValidate>
            {locError && (
              <div className="alert err" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="alert-circle" size={17} />
                <div>{locError}</div>
              </div>
            )}
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="loc-body">
                <span>Vị trí cơ thể</span>
                <b className="req">*</b>
              </label>
              <input
                id="loc-body"
                type="text"
                maxLength={255}
                value={locBody}
                onChange={e => setLocBody(e.target.value)}
                placeholder="Chọn nhanh bên dưới hoặc tự nhập…"
              />
              <div className="chips" style={{ marginTop: 8 }}>
                {BODY_LOCATION_PRESETS.map(part => (
                  <button
                    key={part}
                    type="button"
                    className={`chip-btn ${locBody === part ? 'on' : ''}`}
                    onClick={() => setLocBody(part)}
                  >
                    {part}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid-2" style={{ marginBottom: 12 }}>
              <div className="fld">
                <label className="lbl" htmlFor="loc-onset">
                  <span>Thời điểm xuất hiện tại vị trí</span>
                </label>
                <input
                  id="loc-onset"
                  type="datetime-local"
                  value={locOnsetAt}
                  onChange={e => setLocOnsetAt(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="loc-ctx">
                  <span>Hoàn cảnh xuất hiện</span>
                </label>
                <input
                  id="loc-ctx"
                  type="text"
                  maxLength={255}
                  value={locContext}
                  onChange={e => setLocContext(e.target.value)}
                />
              </div>
            </div>
            <div className="grid" style={{ marginBottom: 16 }}>
              <div className="fld">
                <label className="lbl" htmlFor="loc-med">
                  <span>Thuốc liên quan</span>
                </label>
                <input
                  id="loc-med"
                  type="text"
                  maxLength={255}
                  value={locMedName}
                  onChange={e => setLocMedName(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="loc-dur">
                  <span>Thời gian dùng</span>
                </label>
                <input
                  id="loc-dur"
                  type="text"
                  maxLength={100}
                  value={locMedDuration}
                  onChange={e => setLocMedDuration(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="loc-unit">
                  <span>Đơn vị</span>
                </label>
                <select
                  id="loc-unit"
                  value={locTimeUnit}
                  onChange={e => setLocTimeUnit(e.target.value as '' | 'hour' | 'day')}
                >
                  <option value="">Không chọn</option>
                  <option value="hour">Giờ</option>
                  <option value="day">Ngày</option>
                </select>
              </div>
            </div>
            <div className="acts">
              <button type="button" className="btn sec" disabled={locSaving} onClick={() => setLocationModal(null)}>
                Hủy
              </button>
              <button type="submit" className="btn" disabled={locSaving}>
                {locSaving ? 'Đang lưu…' : locationModal.mode === 'create' ? 'Thêm vị trí' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Photo Modal */}
      {photoModal && (
        <Modal
          title={photoModal.mode === 'create' ? 'Thêm ảnh tổn thương' : 'Chỉnh sửa thông tin ảnh tổn thương'}
          busy={photoSaving}
          onClose={() => setPhotoModal(null)}
        >
          <form onSubmit={e => void submitPhoto(e)} noValidate>
            {photoError && (
              <div className="alert err" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="alert-circle" size={17} />
                <div>{photoError}</div>
              </div>
            )}

            {photoModal.mode === 'create' && (
              <div className="grid-2" style={{ marginBottom: 12 }}>
                <div className="fld">
                  <label className="lbl" htmlFor="photo-file">
                    <span>Chọn tệp ảnh (≤ 5 MB)</span>
                    <b className="req">*</b>
                  </label>
                  <input
                    id="photo-file"
                    type="file"
                    accept="image/*"
                    onChange={e => setPhotoFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="photo-loc">
                    <span>Vị trí tổn thương</span>
                  </label>
                  <select id="photo-loc" value={photoLocId} onChange={e => setPhotoLocId(e.target.value)}>
                    <option value="">Gắn trực tiếp vào đợt</option>
                    {locations.map(loc => (
                      <option key={loc.locationId} value={String(loc.locationId)}>
                        {loc.bodyPart}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid-2" style={{ marginBottom: 12 }}>
              <div className="fld">
                <label className="lbl" htmlFor="photo-stage">
                  <span>Mốc tiến triển</span>
                </label>
                <input
                  id="photo-stage"
                  type="text"
                  maxLength={255}
                  value={photoStage}
                  onChange={e => setPhotoStage(e.target.value)}
                  placeholder="VD: Mới xuất hiện, Đỉnh điểm…"
                />
                <div className="chips" style={{ marginTop: 6 }}>
                  {PROGRESSION_PRESETS.map(st => (
                    <button
                      key={st}
                      type="button"
                      className={`chip-btn ${photoStage === st ? 'on' : ''}`}
                      onClick={() => setPhotoStage(st)}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="photo-captured">
                  <span>Thời điểm chụp</span>
                </label>
                <input
                  id="photo-captured"
                  type="datetime-local"
                  value={photoCapturedAt}
                  onChange={e => setPhotoCapturedAt(e.target.value)}
                />
              </div>
            </div>

            <div className="grid" style={{ marginBottom: 16 }}>
              <div className="fld">
                <label className="lbl" htmlFor="photo-itch">
                  <span>Ngứa NRS (0–10)</span>
                </label>
                <input
                  id="photo-itch"
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  value={photoItch}
                  onChange={e => setPhotoItch(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="photo-pain">
                  <span>Đau NRS (0–10)</span>
                </label>
                <input
                  id="photo-pain"
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  value={photoPain}
                  onChange={e => setPhotoPain(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="photo-burn">
                  <span>Bỏng rát NRS (0–10)</span>
                </label>
                <input
                  id="photo-burn"
                  type="number"
                  min={0}
                  max={10}
                  step={1}
                  value={photoBurn}
                  onChange={e => setPhotoBurn(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="photo-wheals">
                  <span>Số lượng sẩn</span>
                </label>
                <input
                  id="photo-wheals"
                  type="number"
                  min={0}
                  step={1}
                  value={photoWheals}
                  onChange={e => setPhotoWheals(e.target.value)}
                />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="photo-auas">
                  <span>AUAS tại chỗ (0–12)</span>
                </label>
                <input
                  id="photo-auas"
                  type="number"
                  min={0}
                  max={12}
                  step={1}
                  value={photoAuas}
                  onChange={e => setPhotoAuas(e.target.value)}
                />
              </div>
            </div>

            <div className="acts">
              <button type="button" className="btn sec" disabled={photoSaving} onClick={() => setPhotoModal(null)}>
                Hủy
              </button>
              <button type="submit" className="btn" disabled={photoSaving}>
                {photoSaving ? 'Đang lưu…' : photoModal.mode === 'create' ? 'Tải & Lưu ảnh' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Destructive ConfirmDialogs (HIG Alerts > Destructive actions) */}
      <ConfirmDialog
        visible={!!pendingDeleteAtt}
        summary="Xóa tệp đính kèm?"
        detail={pendingDeleteAtt ? `Tệp "${pendingDeleteAtt.originalFileName}" sẽ bị xóa khỏi hồ sơ bệnh án.` : undefined}
        confirmLabel="Xóa tệp"
        danger
        busy={deletingAtt}
        onCancel={() => setPendingDeleteAtt(null)}
        onConfirm={() => void confirmDeleteAttachment()}
      />

      <ConfirmDialog
        visible={!!pendingDeleteEp}
        summary="Xóa đợt tổn thương?"
        detail={
          pendingDeleteEp
            ? `Đợt "${pendingDeleteEp.name ?? `#${pendingDeleteEp.episodeId}`}" chỉ xóa được khi không còn vị trí và ảnh con.`
            : undefined
        }
        confirmLabel="Xóa đợt"
        danger
        busy={deletingEp}
        onCancel={() => setPendingDeleteEp(null)}
        onConfirm={() => void confirmDeleteEpisode()}
      />

      <ConfirmDialog
        visible={!!pendingDeleteLoc}
        summary="Xóa vị trí tổn thương?"
        detail={
          pendingDeleteLoc
            ? `Vị trí "${pendingDeleteLoc.bodyPart}" chỉ xóa được khi không còn ảnh tổn thương nào gắn vào.`
            : undefined
        }
        confirmLabel="Xóa vị trí"
        danger
        busy={deletingLoc}
        onCancel={() => setPendingDeleteLoc(null)}
        onConfirm={() => void confirmDeleteLocation()}
      />

      <ConfirmDialog
        visible={!!pendingDeletePhoto}
        summary="Xóa ảnh tổn thương?"
        detail="Thông tin lâm sàng của ảnh sẽ bị xóa khỏi đợt tổn thương (tệp đính kèm gốc vẫn giữ trong hồ sơ)."
        confirmLabel="Xóa ảnh"
        danger
        busy={deletingPhoto}
        onCancel={() => setPendingDeletePhoto(null)}
        onConfirm={() => void confirmDeletePhoto()}
      />
    </div>
  );
}
