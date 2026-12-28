import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { SelectField } from '@/shared/forms/SelectField';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SwipeDownDismiss } from '@/shared/motion/SwipeDownDismiss';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn, toOffsetIso } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  BODY_SIDE_ITEMS,
  bodyLocationName,
  bodyRegionOptions,
  type BodySide,
  CUSTOM_REGION_ID,
  parseBodyLocation,
} from './bodyRegions';
import { CaptureScreen } from './CaptureScreen';
import {
  type AttachmentItem,
  bindPhotoUrls,
  decodeAttachmentList,
  decodeEpisode,
  decodeEpisodeList,
  decodeLesionPhoto,
  decodeLesionPhotoList,
  decodeLocation,
  decodeLocationList,
  EPISODE_CONTEXT_OPTIONS,
  EPISODE_TIME_UNIT_OPTIONS,
  type EpisodeDraft,
  findFirstAndLatestPhotos,
  hasDuplicateBodyLocation,
  type LesionEpisode,
  type LesionLocation,
  type LesionPhoto,
  occurrenceContextLabel,
  OTHER_OCCURRENCE_CONTEXT,
  PROGRESSION_STAGE_OPTIONS,
  progressionStageLabel,
  validateComparisonPair,
  validateEpisodeDraft,
  validateLocationName,
  validateLocationRename,
  validatePhotoUpdate,
} from './gallery';

type Props = {
  client: ReturnType<typeof createClient>;
  role?: 'PATIENT';
  recordId: number;
  onBack: () => void;
};

function readError(error: unknown, label: string) {
  if (error instanceof RequestError) {
    if (error.status === 403) return `Bạn không có quyền truy cập ${label}.`;
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return `Không tải được ${label}.`;
}

export function GalleryScreen({ client, role = 'PATIENT', recordId, onBack }: Props) {
  const isPatient = role === 'PATIENT';
  const [episodes, setEpisodes] = useState<LesionEpisode[] | undefined>(undefined);
  const [selectedEpisode, setSelectedEpisode] = useState<LesionEpisode | null>(null);
  const [locations, setLocations] = useState<LesionLocation[] | undefined>(undefined);
  const [selectedLocation, setSelectedLocation] = useState<LesionLocation | null>(null);
  const [photos, setPhotos] = useState<LesionPhoto[] | undefined>(undefined);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [error, setError] = useState('');
  const [locationsError, setLocationsError] = useState('');
  const [photosError, setPhotosError] = useState('');

  // Viewer & comparison (P626 & P627)
  const [viewerPhoto, setViewerPhoto] = useState<LesionPhoto | null>(null);
  const [zoom, setZoom] = useState(1);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const refreshedOnce = useRef(new Set<number>());

  // Create / Edit Episode, Location, Photo sheets (P628 & P803) & Capture (P629)
  const [sheet, setSheet] = useState<'none' | 'episode' | 'location' | 'editEpisode' | 'editLocation' | 'editPhoto'>('none');
  const [episodeDraft, setEpisodeDraft] = useState<EpisodeDraft>({
    name: '',
    onsetAt: toOffsetIso(),
    occurrenceContext: '',
    otherOccurrenceContext: '',
    medicationUsedNearOnset: '',
    medicationDurationBeforeOnset: '',
    timeUnit: 'day',
    details: '',
  });
  const [bodySide, setBodySide] = useState<BodySide>('front');
  const [selectedRegion, setSelectedRegion] = useState<string>('');
  const [legacyCustomLocation, setLegacyCustomLocation] = useState<string>('');
  const [customLocationInput, setCustomLocationInput] = useState<string>('');
  const [editingPhoto, setEditingPhoto] = useState<LesionPhoto | null>(null);
  const [stageDraft, setStageDraft] = useState('');
  const [itchDraft, setItchDraft] = useState('');
  const [painDraft, setPainDraft] = useState('');
  const [burningDraft, setBurningDraft] = useState('');
  const [sheetSaving, setSheetSaving] = useState(false);
  const [sheetError, setSheetError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<
    | null
    | { kind: 'episode'; item: LesionEpisode }
    | { kind: 'location'; item: LesionLocation }
    | { kind: 'photo'; item: LesionPhoto }
  >(null);
  const [deleting, setDeleting] = useState(false);
  const deleteTriggerRef = useRef<HostInstance>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [banner, setBanner] = useState('');
  const [tick, reload] = useReducer((n: number) => n + 1, 0);

  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (confirmDelete) { setConfirmDelete(null); return true; }
      if (viewerPhoto) { setViewerPhoto(null); return true; }
      if (compareOpen) { setCompareOpen(false); return true; }
      if (sheet !== 'none' || captureOpen) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [confirmDelete, viewerPhoto, compareOpen, sheet, captureOpen, onBack]);

  // Load episodes (A115) & attachments (A101)
  useEffect(() => {
    let live = true;
    const qEp = client.get('A115', { query: { chronic_record_id: String(recordId) } }, decodeEpisodeList(recordId));
    const qAtt = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));

    const request = Promise.all([qEp.promise, qAtt.promise]);
    void withMinDelay(request)
      .then(([epList, attList]) => {
        if (!live) return;
        setEpisodes(epList);
        setAttachments(attList);
        setError('');
        setSelectedEpisode(cur => {
          if (cur && epList.some(e => e.episodeId === cur.episodeId)) return cur;
          return epList[0] ?? null;
        });
      })
      .catch(err => {
        if (!live) return;
        client.invalidate('A115');
        client.invalidate('A101');
        setError(readError(err, 'album ảnh'));
      });

    return () => {
      live = false;
      qEp.release();
      qAtt.release();
    };
  }, [client, recordId, tick]);

  // Load locations (A113) when episode selected
  useEffect(() => {
    if (!selectedEpisode) {
      return;
    }
    let live = true;
    const epId = selectedEpisode.episodeId;
    const q = client.get('A113', { query: { episode_id: String(epId) } }, decodeLocationList(epId));
    void withMinDelay(q.promise)
      .then(locList => {
        if (!live) return;
        setLocations(locList);
        setLocationsError('');
        setSelectedLocation(cur => {
          if (cur && locList.some(l => l.locationId === cur.locationId)) return cur;
          return locList[0] ?? null;
        });
      })
      .catch(err => {
        if (!live) return;
        client.invalidate('A113');
        setLocationsError(readError(err, 'danh sách vị trí'));
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, selectedEpisode, tick]);

  // Load photos (A114) when location selected
  useEffect(() => {
    if (!selectedEpisode || !selectedLocation) {
      return;
    }
    let live = true;
    const epId = selectedEpisode.episodeId;
    const locId = selectedLocation.locationId;
    const q = client.get(
      'A114',
      { query: { location_id: String(locId), episode_id: String(epId) } },
      decodeLesionPhotoList(locId),
    );
    void withMinDelay(q.promise)
      .then(photoList => {
        if (!live) return;
        setPhotos(bindPhotoUrls(photoList, attachments));
        setPhotosError('');
        setCompareIds([]);
        setCompareError('');
      })
      .catch(err => {
        if (!live) return;
        client.invalidate('A114');
        setPhotosError(readError(err, 'danh sách ảnh'));
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, selectedEpisode, selectedLocation, attachments, tick]);

  const refreshSignedUrlsOnce = useCallback(
    (attachmentId: number) => {
      if (refreshedOnce.current.has(attachmentId)) return;
      refreshedOnce.current.add(attachmentId);
      client.invalidate('A101');
      const q = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));
      void q.promise
        .then(list => setAttachments(list))
        .catch(() => { })
        .finally(() => q.release());
    },
    [client, recordId],
  );

  function openCreateEpisodeSheet() {
    if (guardOffline('Cần có kết nối mạng để tạo đợt tổn thương.')) return;
    setEpisodeDraft({
      name: '',
      onsetAt: toOffsetIso(),
      occurrenceContext: '',
      otherOccurrenceContext: '',
      medicationUsedNearOnset: '',
      medicationDurationBeforeOnset: '',
      timeUnit: 'day',
      details: '',
    });
    setSheetError('');
    setSheet('episode');
  }

  function openEditEpisodeSheet(ep: LesionEpisode) {
    if (guardOffline('Cần có kết nối mạng để sửa đợt tổn thương.')) return;
    setEpisodeDraft({
      name: ep.name,
      onsetAt: ep.onsetAt ?? '',
      occurrenceContext: ep.occurrenceContext ?? '',
      otherOccurrenceContext: ep.otherOccurrenceContext ?? '',
      medicationUsedNearOnset: ep.medicationUsedNearOnset ?? '',
      medicationDurationBeforeOnset: ep.medicationDurationBeforeOnset ?? '',
      timeUnit: ep.timeUnit ?? 'day',
      details: ep.details ?? '',
    });
    setSheetError('');
    setSheet('editEpisode');
  }

  function openCreateLocationSheet() {
    if (guardOffline('Cần có kết nối mạng để tạo vị trí tổn thương.')) return;
    setBodySide('front');
    setSelectedRegion('');
    setLegacyCustomLocation('');
    setCustomLocationInput('');
    setSheetError('');
    setSheet('location');
  }

  function openEditLocationSheet(loc: LesionLocation) {
    if (guardOffline('Cần có kết nối mạng để đổi vị trí tổn thương.')) return;
    const parsed = parseBodyLocation(loc.bodyLocation);
    if (parsed) {
      setBodySide(parsed.side);
      setSelectedRegion(parsed.label);
      setLegacyCustomLocation('');
      setCustomLocationInput('');
    } else {
      setBodySide('front');
      setSelectedRegion(CUSTOM_REGION_ID);
      setLegacyCustomLocation(loc.bodyLocation);
      setCustomLocationInput(loc.bodyLocation);
    }
    setSheetError('');
    setSheet('editLocation');
  }

  function resolvedBodyLocation(): string {
    if (selectedRegion === CUSTOM_REGION_ID) return customLocationInput.trim();
    if (!selectedRegion.trim()) return '';
    return bodyLocationName(selectedRegion, bodySide);
  }

  async function saveSheet() {
    if (sheetSaving) return;
    if (guardOffline('Cần có kết nối mạng để lưu thay đổi.')) return;
    if (sheet === 'episode') {
      const check = validateEpisodeDraft(episodeDraft, 'create', recordId);
      if (!check.valid) { setSheetError(check.error); return; }
      setSheetSaving(true);
      setSheetError('');
      try {
        const created = await client.write('A103', { body: check.body }, decodeEpisode(recordId));
        client.invalidate('A115');
        setSelectedEpisode(created);
        setLocations(undefined);
        setSelectedLocation(null);
        setPhotos(undefined);
        setSheet('none');
        setBanner(`Đã tạo đợt "${created.name}".`);
        reload();
      } catch (err) {
        setSheetError(readError(err, 'tạo đợt tổn thương'));
      } finally {
        setSheetSaving(false);
      }
    } else if (sheet === 'location' && selectedEpisode) {
      const candidate = resolvedBodyLocation();
      if (!candidate) {
        setSheetError('Vui lòng chọn vùng cơ thể.');
        return;
      }
      if (hasDuplicateBodyLocation(candidate, locations ?? [])) {
        setSheetError(`Vị trí "${candidate}" đã tồn tại trong đợt này.`);
        return;
      }
      const check = validateLocationName(candidate, selectedEpisode.episodeId);
      if (!check.valid) { setSheetError(check.error); return; }
      setSheetSaving(true);
      setSheetError('');
      try {
        const created = await client.write('A104', { body: check.body }, decodeLocation(selectedEpisode.episodeId));
        client.invalidate('A113');
        setSelectedLocation(created);
        setPhotos(undefined);
        setSheet('none');
        setBanner(`Đã tạo vị trí "${created.bodyLocation}".`);
        reload();
      } catch (err) {
        setSheetError(readError(err, 'tạo vị trí tổn thương'));
      } finally {
        setSheetSaving(false);
      }
    } else if (sheet === 'editEpisode' && selectedEpisode) {
      const check = validateEpisodeDraft(episodeDraft, 'edit');
      if (!check.valid) { setSheetError(check.error); return; }
      setSheetSaving(true);
      setSheetError('');
      try {
        const updated = await client.write(
          'A109',
          { path: { lesion_episode_id: String(selectedEpisode.episodeId) }, body: check.body },
          decodeEpisode(recordId),
        );
        client.invalidate('A115');
        setSelectedEpisode(updated);
        setSheet('none');
        setBanner(`Đã cập nhật đợt "${updated.name}".`);
        reload();
      } catch (err) {
        setSheetError(readError(err, 'cập nhật đợt tổn thương'));
      } finally {
        setSheetSaving(false);
      }
    } else if (sheet === 'editLocation' && selectedEpisode && selectedLocation) {
      const candidate = resolvedBodyLocation();
      if (!candidate) {
        setSheetError('Vui lòng chọn vùng cơ thể.');
        return;
      }
      if (hasDuplicateBodyLocation(candidate, locations ?? [], selectedLocation.locationId)) {
        setSheetError(`Vị trí "${candidate}" đã tồn tại trong đợt này.`);
        return;
      }
      const check = validateLocationRename(candidate);
      if (!check.valid) { setSheetError(check.error); return; }
      setSheetSaving(true);
      setSheetError('');
      try {
        const updated = await client.write(
          'A110',
          { path: { lesion_location_id: String(selectedLocation.locationId) }, body: check.body },
          decodeLocation(selectedEpisode.episodeId),
        );
        client.invalidate('A113');
        setSelectedLocation(updated);
        setSheet('none');
        setBanner(`Đã đổi vị trí thành "${updated.bodyLocation}".`);
        reload();
      } catch (err) {
        setSheetError(readError(err, 'cập nhật vị trí tổn thương'));
      } finally {
        setSheetSaving(false);
      }
    } else if (sheet === 'editPhoto' && editingPhoto) {
      const check = validatePhotoUpdate({
        progressionStage: stageDraft,
        itchNrs: itchDraft,
        painNrs: painDraft,
        burningNrs: burningDraft,
      });
      if (!check.valid) { setSheetError(check.error); return; }
      setSheetSaving(true);
      setSheetError('');
      try {
        await client.write(
          'A111',
          { path: { photo_id: String(editingPhoto.photoId) }, body: check.body },
          decodeLesionPhoto(editingPhoto.locationId),
        );
        client.invalidate('A114');
        setSheet('none');
        setEditingPhoto(null);
        setBanner('Đã cập nhật thông tin ảnh tổn thương.');
        reload();
      } catch (err) {
        setSheetError(readError(err, 'cập nhật ảnh tổn thương'));
      } finally {
        setSheetSaving(false);
      }
    }
  }

  async function executeDelete() {
    if (!confirmDelete || deleting) return;
    if (guardOffline('Cần có kết nối mạng để xóa dữ liệu.', { afterModalClose: true })) {
      setConfirmDelete(null);
      return;
    }
    const target = confirmDelete;
    setDeleting(true);
    setError('');
    try {
      if (target.kind === 'episode') {
        await client.write('A106', { path: { lesion_episode_id: String(target.item.episodeId) } }, () => undefined);
        client.invalidate('A115');
        setSelectedEpisode(null);
        setLocations(undefined);
        setSelectedLocation(null);
        setPhotos(undefined);
        setBanner(`Đã xóa đợt "${target.item.name}".`);
      } else if (target.kind === 'location') {
        await client.write('A107', { path: { lesion_location_id: String(target.item.locationId) } }, () => undefined);
        client.invalidate('A113');
        setSelectedLocation(null);
        setPhotos(undefined);
        setBanner(`Đã xóa vị trí "${target.item.bodyLocation}".`);
      } else if (target.kind === 'photo') {
        await client.write('A108', { path: { photo_id: String(target.item.photoId) } }, () => undefined);
        // Clean up unreferenced attachment file if possible; ignore 409/1005 if still referenced elsewhere.
        try {
          await client.write('A100', { path: { attachment_id: String(target.item.attachmentId) } }, () => undefined);
          client.invalidate('A101');
        } catch {
          // Ignore if attachment is still referenced.
        }
        client.invalidate('A114');
        setViewerPhoto(null);
        setBanner('Đã xóa ảnh tổn thương.');
      }
      setConfirmDelete(null);
      reload();
    } catch (err) {
      setConfirmDelete(null);
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setError(
          target.kind === 'episode'
            ? 'Không thể xóa đợt đang còn vị trí hoặc ảnh tổn thương. Hãy xóa các mục bên trong trước.'
            : target.kind === 'location'
              ? 'Không thể xóa vị trí đang còn ảnh tổn thương. Hãy xóa ảnh trước.'
              : 'Không thể xóa ảnh vì đang được sử dụng trong hồ sơ.',
        );
      } else {
        setError(readError(err, 'xóa dữ liệu'));
      }
    } finally {
      setDeleting(false);
    }
  }

  function toggleCompare(photoId: number) {
    setCompareError('');
    setCompareIds(cur => {
      if (cur.includes(photoId)) return cur.filter(id => id !== photoId);
      if (cur.length >= 2) return [cur[1], photoId];
      return [...cur, photoId];
    });
  }

  function openCompare() {
    if (guardOffline('Cần có kết nối mạng để xem và so sánh ảnh.')) return;
    if (!photos || compareIds.length !== 2) return;
    const p1 = photos.find(p => p.photoId === compareIds[0]);
    const p2 = photos.find(p => p.photoId === compareIds[1]);
    if (!p1 || !p2) return;
    const res = validateComparisonPair(p1, p2);
    if (!res.valid) {
      setCompareError(res.error);
      return;
    }
    setCompareError('');
    setCompareOpen(true);
  }

  if (captureOpen && isPatient && selectedEpisode && selectedLocation) {
    return (
      <CaptureScreen
        client={client}
        recordId={recordId}
        episodeId={selectedEpisode.episodeId}
        locationId={selectedLocation.locationId}
        locationLabel={selectedLocation.bodyLocation}
        onBack={() => setCaptureOpen(false)}
        onSaved={() => {
          setCaptureOpen(false);
          setBanner('Đã tải lên và gắn ảnh vào vị trí tổn thương.');
          reload();
        }}
      />
    );
  }

  const firstLatest = findFirstAndLatestPhotos(photos ?? []);

  const visiblePhotos = (photos ?? []).filter(p => {
    const query = dateFilter.trim();
    if (!query) return true;
    const raw = p.capturedAt ?? '';
    const vn = raw ? formatDateVn(raw) : '';
    return raw.includes(query) || vn.includes(query);
  });

  const pairResult =
    compareOpen && photos && compareIds.length === 2
      ? (() => {
        const p1 = photos.find(p => p.photoId === compareIds[0]);
        const p2 = photos.find(p => p.photoId === compareIds[1]);
        return p1 && p2 ? validateComparisonPair(p1, p2) : undefined;
      })()
      : undefined;

  const main = (
    <ScreenFrame
      title={`Album ảnh · #${recordId}`}
      overlay="none"
      headerRight={
        isPatient && selectedEpisode && selectedLocation ? (
          <IconButton
            icon="camera"
            label="Thêm ảnh mới"
            variant="tinted"
            onPress={() => {
              if (guardOffline('Cần có kết nối mạng để thêm ảnh tổn thương.')) return;
              setCaptureOpen(true);
            }}
          />
        ) : undefined
      }
      safeInsets={{ bottom: 0 }}
      onBack={onBack}
      onRefresh={() => {
        if (guardOffline('Cần có kết nối mạng để tải lại album ảnh.')) return;
        client.invalidate('A115');
        client.invalidate('A101');
        setEpisodes(undefined);
        setError('');
        reload();
      }}
      refreshing={episodes === undefined && !error}
    >
      {!!banner && <StatusPanel state="success" message={banner} />}
      {error ? (
        <StatusPanel
          state="error"
          message={error}
          retry={() => {
            if (guardOffline('Cần có kết nối mạng để tải lại album ảnh.')) return;
            client.invalidate('A115');
            client.invalidate('A101');
            setEpisodes(undefined);
            setError('');
            reload();
          }}
        />
      ) : episodes === undefined ? (
        <StatusPanel state="loading" skeleton="list" message="Đang tải album ảnh tổn thương…" />
      ) : (
        <View style={styles.container}>
          <View style={styles.selectorCard}>
            <View style={styles.selectorBlock}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitle}>
                  <Icon name="folder" color={colors.primary} size={18} />
                  <TextBlock role="header" variant="action" tone="ink" text="Đợt tổn thương" />
                </View>
                {isPatient && (
                  <PressableScale
                    scaleTo={0.95}
                    accessibilityRole="button"
                    accessibilityLabel="Tạo đợt tổn thương"
                    onPress={openCreateEpisodeSheet}
                    style={styles.addHeaderPill}
                  >
                    <Icon name="plus" color={colors.primary} size={16} />
                    <TextBlock variant="caption" tone="primary" text="Thêm đợt" style={styles.chipTextActive} />
                  </PressableScale>
                )}
              </View>
              {episodes.length === 0 ? (
                <StatusPanel
                  state="empty"
                  message={isPatient ? 'Chưa có đợt tổn thương. Hãy tạo đợt đầu tiên để bắt đầu.' : 'Bệnh nhân chưa có đợt ảnh nào.'}
                />
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {episodes.map(ep => {
                    const active = selectedEpisode?.episodeId === ep.episodeId;
                    return (
                      <PressableScale
                        key={ep.episodeId}
                        scaleTo={0.95}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          if (!active && guardOffline('Cần có kết nối mạng để tải dữ liệu đợt tổn thương.')) return;
                          haptics.selection();
                          setSelectedEpisode(ep);
                          setLocations(undefined);
                          setSelectedLocation(null);
                          setPhotos(undefined);
                        }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <TextBlock variant="caption" tone={active ? 'onStrong' : 'ink'} text={ep.name} style={active ? styles.chipTextActive : undefined} />
                      </PressableScale>
                    );
                  })}
                </ScrollView>
              )}
              {selectedEpisode && (
                <View style={styles.episodeMetaBox}>
                  {!!selectedEpisode.onsetAt && (
                    <TextBlock variant="caption" tone="inkMuted" text={`Khởi phát: ${formatDateTimeVn(selectedEpisode.onsetAt)}`} />
                  )}
                  {!!selectedEpisode.occurrenceContext && (
                    <TextBlock
                      variant="caption"
                      tone="inkMuted"
                      text={`Hoàn cảnh: ${occurrenceContextLabel(selectedEpisode.occurrenceContext)}${selectedEpisode.otherOccurrenceContext ? ` (${selectedEpisode.otherOccurrenceContext})` : ''}`}
                    />
                  )}
                  {!!selectedEpisode.medicationUsedNearOnset && (
                    <TextBlock
                      variant="caption"
                      tone="inkMuted"
                      text={`Thuốc dùng gần lúc nổi: ${selectedEpisode.medicationUsedNearOnset}${selectedEpisode.medicationDurationBeforeOnset ? ` (${selectedEpisode.medicationDurationBeforeOnset} ${selectedEpisode.timeUnit === 'hour' ? 'giờ' : 'ngày'})` : ''}`}
                    />
                  )}
                  {!!selectedEpisode.details && (
                    <TextBlock variant="caption" tone="inkMuted" text={`Ghi chú: ${selectedEpisode.details}`} />
                  )}
                  {isPatient && (
                    <View style={styles.manageInlineRow}>
                      <PressableScale
                        scaleTo={0.96}
                        accessibilityRole="button"
                        accessibilityLabel="Sửa đợt tổn thương"
                        onPress={() => openEditEpisodeSheet(selectedEpisode)}
                        style={styles.inlineLink}
                      >
                        <Icon name="edit" color={colors.primary} size={15} />
                        <TextBlock variant="caption" tone="primary" text="Sửa đợt" style={styles.chipTextActive} />
                      </PressableScale>
                      <PressableScale
                        scaleTo={0.96}
                        accessibilityRole="button"
                        accessibilityLabel="Xóa đợt"
                        onPress={() => {
                          if (guardOffline('Cần có kết nối mạng để xóa đợt tổn thương.')) return;
                          setConfirmDelete({ kind: 'episode', item: selectedEpisode });
                        }}
                        style={styles.inlineLink}
                      >
                        <Icon name="trash" color={colors.danger} size={15} />
                        <TextBlock variant="caption" tone="danger" text="Xóa đợt" style={styles.chipTextActive} />
                      </PressableScale>
                    </View>
                  )}
                </View>
              )}
            </View>

            {selectedEpisode && (
              <View style={[styles.selectorBlock, styles.selectorBlockBorder]}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitle}>
                    <Icon name="map-pin" color={colors.primary} size={18} />
                    <TextBlock role="header" variant="action" tone="ink" text="Vị trí tổn thương" />
                  </View>
                  {isPatient && (
                    <PressableScale
                      scaleTo={0.95}
                      accessibilityRole="button"
                      accessibilityLabel="Tạo vị trí tổn thương"
                      onPress={openCreateLocationSheet}
                      style={styles.addHeaderPill}
                    >
                      <Icon name="plus" color={colors.primary} size={16} />
                      <TextBlock variant="caption" tone="primary" text="Thêm vị trí" style={styles.chipTextActive} />
                    </PressableScale>
                  )}
                </View>
                {locationsError ? (
                  <StatusPanel
                    state="error"
                    message={locationsError}
                    retry={() => {
                      if (guardOffline('Cần có kết nối mạng để tải lại vị trí tổn thương.')) return;
                      client.invalidate('A113');
                      setLocations(undefined);
                      setLocationsError('');
                      reload();
                    }}
                  />
                ) : locations === undefined ? (
                  <StatusPanel state="loading" skeleton="inline" message="Đang tải vị trí…" />
                ) : locations.length === 0 ? (
                  <StatusPanel
                    state="empty"
                    message={isPatient ? 'Đợt này chưa có vị trí. Hãy tạo vị trí trước khi thêm ảnh.' : 'Đợt này chưa có vị trí tổn thương.'}
                  />
                ) : (
                  <>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                      {locations.map(loc => {
                        const active = selectedLocation?.locationId === loc.locationId;
                        return (
                          <PressableScale
                            key={loc.locationId}
                            scaleTo={0.95}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => {
                              if (!active && guardOffline('Cần có kết nối mạng để tải ảnh vị trí tổn thương.')) return;
                              haptics.selection();
                              setSelectedLocation(loc);
                              setPhotos(undefined);
                            }}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <TextBlock variant="caption" tone={active ? 'onStrong' : 'ink'} text={loc.bodyLocation} style={active ? styles.chipTextActive : undefined} />
                          </PressableScale>
                        );
                      })}
                    </ScrollView>
                    {isPatient && selectedLocation && (
                      <View style={styles.manageInlineRow}>
                        <PressableScale
                          scaleTo={0.96}
                          accessibilityRole="button"
                          accessibilityLabel="Đổi vị trí tổn thương"
                          onPress={() => openEditLocationSheet(selectedLocation)}
                          style={styles.inlineLink}
                        >
                          <Icon name="edit" color={colors.primary} size={15} />
                          <TextBlock variant="caption" tone="primary" text="Đổi vị trí" style={styles.chipTextActive} />
                        </PressableScale>
                        <PressableScale
                          scaleTo={0.96}
                          accessibilityRole="button"
                          accessibilityLabel="Xóa vị trí"
                          onPress={() => {
                            if (guardOffline('Cần có kết nối mạng để xóa vị trí tổn thương.')) return;
                            setConfirmDelete({ kind: 'location', item: selectedLocation });
                          }}
                          style={styles.inlineLink}
                        >
                          <Icon name="trash" color={colors.danger} size={15} />
                          <TextBlock variant="caption" tone="danger" text="Xóa vị trí" style={styles.chipTextActive} />
                        </PressableScale>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}
          </View>

          {selectedEpisode && selectedLocation && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitle}>
                  <Icon name="image" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="ink" text={`Ảnh · ${selectedLocation.bodyLocation}`} />
                </View>
                {isPatient && (
                  <IconButton
                    icon="camera"
                    label="Chụp / chọn ảnh mới"
                    variant="tinted"
                    onPress={() => {
                      if (guardOffline('Cần có kết nối mạng để thêm ảnh tổn thương.')) return;
                      setCaptureOpen(true);
                    }}
                  />
                )}
              </View>

              {firstLatest && (
                <View style={styles.firstLatestCard}>
                  <View style={styles.sectionHeader}>
                    <TextBlock variant="action" tone="primary" text="So sánh đầu tiên & mới nhất" />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mở so sánh ảnh đầu tiên và mới nhất"
                      onPress={() => {
                        if (guardOffline('Cần có kết nối mạng để xem và so sánh ảnh.')) return;
                        setCompareError('');
                        setCompareIds([firstLatest.first.photoId, firstLatest.latest.photoId]);
                        setCompareOpen(true);
                      }}
                    >
                      <TextBlock variant="caption" tone="primary" text="Xem lớn" />
                    </Pressable>
                  </View>
                  <View style={styles.compareGrid}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Xem ảnh đầu tiên"
                      onPress={() => {
                        if (guardOffline('Cần có kết nối mạng để xem ảnh.')) return;
                        setZoom(1);
                        setViewerPhoto(firstLatest.first);
                      }}
                      style={styles.compareCard}
                    >
                      <View style={styles.stagePill}>
                        <TextBlock variant="caption" tone="primary" text="Đầu tiên" />
                      </View>
                      {firstLatest.first.fileUrl && (
                        <Image
                          source={{ uri: firstLatest.first.fileUrl, cache: 'reload' }}
                          style={styles.firstLatestImg}
                          resizeMode="contain"
                          onError={() => refreshSignedUrlsOnce(firstLatest.first.attachmentId)}
                        />
                      )}
                      <TextBlock variant="caption" text={formatDateTimeVn(firstLatest.first.capturedAt)} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Xem ảnh mới nhất"
                      onPress={() => {
                        if (guardOffline('Cần có kết nối mạng để xem ảnh.')) return;
                        setZoom(1);
                        setViewerPhoto(firstLatest.latest);
                      }}
                      style={styles.compareCard}
                    >
                      <View style={styles.stagePill}>
                        <TextBlock variant="caption" tone="primary" text="Mới nhất" />
                      </View>
                      {firstLatest.latest.fileUrl && (
                        <Image
                          source={{ uri: firstLatest.latest.fileUrl, cache: 'reload' }}
                          style={styles.firstLatestImg}
                          resizeMode="contain"
                          onError={() => refreshSignedUrlsOnce(firstLatest.latest.attachmentId)}
                        />
                      )}
                      <TextBlock variant="caption" text={formatDateTimeVn(firstLatest.latest.capturedAt)} />
                    </Pressable>
                  </View>
                </View>
              )}

              <Field
                label="Lọc theo ngày chụp (vd: 21/12/2026)"
                icon="calendar"
                value={dateFilter}
                onChange={setDateFilter}
                trailing={
                  dateFilter ? (
                    <IconButton icon="close" label="Xóa lọc ngày" onPress={() => setDateFilter('')} size={18} />
                  ) : undefined
                }
              />

              {compareIds.length === 2 && (
                <ActionButton icon="compare" label="So sánh 2 ảnh đã chọn" onPress={openCompare} />
              )}
              {!!compareError && <TextBlock role="alert" tone="danger" text={compareError} />}

              {photosError ? (
                <StatusPanel
                  state="error"
                  message={photosError}
                  retry={() => {
                    if (guardOffline('Cần có kết nối mạng để tải lại danh sách ảnh.')) return;
                    client.invalidate('A114');
                    setPhotos(undefined);
                    setPhotosError('');
                    reload();
                  }}
                />
              ) : photos === undefined ? (
                <StatusPanel state="loading" skeleton="inline" message="Đang tải ảnh…" />
              ) : visiblePhotos.length === 0 ? (
                <StatusPanel state="empty" message="Chưa có ảnh nào ở vị trí này." />
              ) : (
                <View style={styles.grid}>
                  {visiblePhotos.map(photo => {
                    const picked = compareIds.includes(photo.photoId);
                    return (
                      <View key={photo.photoId} style={[styles.photoCard, picked && styles.photoPicked]}>
                        <View style={styles.thumbWrap}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Xem ảnh phóng to"
                            onPress={() => {
                              if (guardOffline('Cần có kết nối mạng để xem ảnh.')) return;
                              setZoom(1);
                              setViewerPhoto(photo);
                            }}
                          >
                            {photo.fileUrl && (
                              <Image
                                source={{ uri: photo.fileUrl, cache: 'reload' }}
                                style={styles.thumb}
                                resizeMode="contain"
                                onError={() => refreshSignedUrlsOnce(photo.attachmentId)}
                              />
                            )}
                          </Pressable>
                          <Pressable
                            accessibilityRole="checkbox"
                            accessibilityLabel={picked ? 'Bỏ chọn so sánh' : 'Chọn so sánh'}
                            accessibilityState={{ checked: picked }}
                            onPress={() => toggleCompare(photo.photoId)}
                            style={[styles.compareBadge, picked && styles.compareBadgeActive]}
                          >
                            <Icon
                              name={picked ? 'check' : 'compare'}
                              color={picked ? colors.onStrong : colors.primary}
                              size={16}
                            />
                          </Pressable>
                        </View>
                        <TextBlock
                          variant="caption"
                          text={photo.capturedAt ? formatDateTimeVn(photo.capturedAt) : 'Thiếu thời điểm chụp'}
                        />
                        {!!photo.progressionStage && (
                          <View style={styles.stagePill}>
                            <TextBlock variant="caption" tone="primary" text={progressionStageLabel(photo.progressionStage)} />
                          </View>
                        )}
                        {(photo.itchNrs != null || photo.painNrs != null || photo.burningNrs != null) && (
                          <TextBlock
                            variant="caption"
                            text={[
                              photo.itchNrs != null ? `Ngứa ${photo.itchNrs}` : null,
                              photo.painNrs != null ? `Đau ${photo.painNrs}` : null,
                              photo.burningNrs != null ? `Rát ${photo.burningNrs}` : null,
                            ].filter(Boolean).join(' · ')}
                          />
                        )}
                        {isPatient && (
                          <View style={styles.actionRow}>
                            <IconButton
                              icon="edit"
                              label="Sửa thông tin ảnh"
                              variant="tinted"
                              size={16}
                              onPress={() => {
                                if (guardOffline('Cần có kết nối mạng để sửa thông tin ảnh.')) return;
                                setEditingPhoto(photo);
                                setStageDraft(photo.progressionStage ?? '');
                                setItchDraft(photo.itchNrs != null ? String(photo.itchNrs) : '');
                                setPainDraft(photo.painNrs != null ? String(photo.painNrs) : '');
                                setBurningDraft(photo.burningNrs != null ? String(photo.burningNrs) : '');
                                setSheetError('');
                                setSheet('editPhoto');
                              }}
                            />
                            <IconButton
                              icon="trash"
                              label="Xóa ảnh"
                              variant="danger"
                              size={16}
                              onPress={() => {
                                if (guardOffline('Cần có kết nối mạng để xóa ảnh tổn thương.')) return;
                                setConfirmDelete({ kind: 'photo', item: photo });
                              }}
                            />
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {/* PhotoViewer Modal (P626) - Dark immersive overlay with drag-to-dismiss */}
      <Modal visible={!!viewerPhoto} transparent animationType="fade" onRequestClose={() => setViewerPhoto(null)}>
        <SafeAreaProvider>
          <SwipeDownDismiss enabled={zoom <= 1} onDismiss={() => setViewerPhoto(null)}>
            <SafeAreaView style={styles.viewerOverlay}>
              <View style={styles.viewerTopBar}>
                <IconButton icon="close" label="Đóng xem ảnh" variant="dark" onPress={() => setViewerPhoto(null)} />
                <View style={{ flex: 1 }}>
                  <TextBlock
                    variant="action"
                    tone="onStrong"
                    text={viewerPhoto?.capturedAt ? formatDateTimeVn(viewerPhoto.capturedAt) : 'Xem ảnh tổn thương'}
                  />
                </View>
              </View>
              {viewerPhoto && (
                <ScrollView
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.viewerCanvas}
                >
                  <ScrollView
                    horizontal
                    contentContainerStyle={styles.viewerCanvas}
                  >
                    {viewerPhoto.fileUrl && (
                      <Image
                        source={{ uri: viewerPhoto.fileUrl, cache: 'reload' }}
                        style={{ width: 320 * zoom, height: 320 * zoom }}
                        resizeMode="contain"
                        onError={() => refreshSignedUrlsOnce(viewerPhoto.attachmentId)}
                      />
                    )}
                  </ScrollView>
                </ScrollView>
              )}
              <View style={styles.zoomBar}>
                <IconButton
                  icon="zoom-out"
                  label="Thu nhỏ"
                  variant="dark"
                  disabled={zoom <= 1}
                  onPress={() => setZoom(z => Math.max(1, z - 0.5))}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đặt lại tỷ lệ 100%"
                  onPress={() => setZoom(1)}
                  style={styles.zoomPill}
                >
                  <TextBlock variant="action" tone="onStrong" text={`${Math.round(zoom * 100)}%`} />
                </Pressable>
                <IconButton
                  icon="zoom-in"
                  label="Phóng to"
                  variant="dark"
                  disabled={zoom >= 3}
                  onPress={() => setZoom(z => Math.min(3, z + 0.5))}
                />
              </View>
            </SafeAreaView>
          </SwipeDownDismiss>
        </SafeAreaProvider>
      </Modal>

      {/* Compare Modal (P627) */}
      <Modal visible={compareOpen && !!pairResult?.valid} animationType="slide" onRequestClose={() => setCompareOpen(false)}>
        <SafeAreaProvider>
          <ScreenFrame title="So sánh trước / sau" onBack={() => setCompareOpen(false)}>
            {pairResult?.valid && (
              <View style={styles.compareGrid}>
                <View style={styles.compareCard}>
                  <View style={styles.stagePill}>
                    <TextBlock variant="caption" tone="primary" text="Trước" />
                  </View>
                  <TextBlock variant="caption" text={formatDateTimeVn(pairResult.before.capturedAt)} />
                  {pairResult.before.fileUrl && (
                    <Image source={{ uri: pairResult.before.fileUrl, cache: 'reload' }} style={styles.compareImg} resizeMode="contain" />
                  )}
                </View>
                <View style={styles.compareCard}>
                  <View style={styles.stagePill}>
                    <TextBlock variant="caption" tone="primary" text="Sau" />
                  </View>
                  <TextBlock variant="caption" text={formatDateTimeVn(pairResult.after.capturedAt)} />
                  {pairResult.after.fileUrl && (
                    <Image source={{ uri: pairResult.after.fileUrl, cache: 'reload' }} style={styles.compareImg} resizeMode="contain" />
                  )}
                </View>
              </View>
            )}
          </ScreenFrame>
        </SafeAreaProvider>
      </Modal>
    </ScreenFrame>
  );

  const sheetHeading =
    sheet === 'episode'
      ? 'Tạo đợt tổn thương'
      : sheet === 'location'
        ? 'Chọn vị trí trên cơ thể'
        : sheet === 'editEpisode'
          ? 'Sửa đợt tổn thương'
          : sheet === 'editLocation'
            ? 'Đổi vị trí trên cơ thể'
            : 'Cập nhật thông tin ảnh';

  const sheetDirty =
    sheet === 'editPhoto' && editingPhoto
      ? stageDraft !== (editingPhoto.progressionStage ?? '') ||
      itchDraft !== (editingPhoto.itchNrs != null ? String(editingPhoto.itchNrs) : '') ||
      painDraft !== (editingPhoto.painNrs != null ? String(editingPhoto.painNrs) : '') ||
      burningDraft !== (editingPhoto.burningNrs != null ? String(editingPhoto.burningNrs) : '')
      : sheet === 'editEpisode' && selectedEpisode
        ? episodeDraft.name !== selectedEpisode.name ||
        episodeDraft.onsetAt !== (selectedEpisode.onsetAt ?? '') ||
        episodeDraft.occurrenceContext !== (selectedEpisode.occurrenceContext ?? '') ||
        episodeDraft.otherOccurrenceContext !== (selectedEpisode.otherOccurrenceContext ?? '') ||
        episodeDraft.medicationUsedNearOnset !== (selectedEpisode.medicationUsedNearOnset ?? '') ||
        episodeDraft.medicationDurationBeforeOnset !== (selectedEpisode.medicationDurationBeforeOnset ?? '') ||
        episodeDraft.timeUnit !== (selectedEpisode.timeUnit ?? 'day') ||
        episodeDraft.details !== (selectedEpisode.details ?? '')
        : sheet === 'editLocation' && selectedLocation
          ? resolvedBodyLocation() !== selectedLocation.bodyLocation
          : sheet === 'episode'
            ? episodeDraft.name.trim().length > 0 || episodeDraft.details.trim().length > 0
            : sheet === 'location'
              ? resolvedBodyLocation().length > 0
              : false;

  const sheetCanSave =
    sheet === 'editPhoto'
      ? sheetDirty
      : sheet === 'episode' || sheet === 'editEpisode'
        ? episodeDraft.name.trim().length > 0
        : resolvedBodyLocation().length > 0;

  const regionItems = bodyRegionOptions(bodySide, legacyCustomLocation);

  return (
    <>
      <FormSheet
        heading={sheetHeading}
        visible={sheet !== 'none'}
        dirty={sheetDirty}
        submitting={sheetSaving}
        onCancel={() => setSheet('none')}
        onSave={() => { void saveSheet(); }}
        disabledReason={!sheetCanSave ? 'Nhập thông tin không để trống.' : undefined}
        background={main}
      >
        {sheet === 'editPhoto' ? (
          <>
            <ChoiceGroup
              label="Giai đoạn tiến triển"
              mode="single"
              layout="grid"
              items={[...PROGRESSION_STAGE_OPTIONS]}
              value={stageDraft}
              disabled={sheetSaving}
              onChange={v => { setStageDraft(v); if (sheetError) setSheetError(''); }}
            />
            <Field
              label="Mức độ ngứa (0–10)"
              keyboardType="number-pad"
              value={itchDraft}
              disabled={sheetSaving}
              onChange={v => { setItchDraft(v); if (sheetError) setSheetError(''); }}
            />
            <Field
              label="Mức độ đau (0–10)"
              keyboardType="number-pad"
              value={painDraft}
              disabled={sheetSaving}
              onChange={v => { setPainDraft(v); if (sheetError) setSheetError(''); }}
            />
            <Field
              label="Mức độ bỏng rát (0–10)"
              keyboardType="number-pad"
              value={burningDraft}
              disabled={sheetSaving}
              onChange={v => { setBurningDraft(v); if (sheetError) setSheetError(''); }}
            />
          </>
        ) : sheet === 'episode' || sheet === 'editEpisode' ? (
          <>
            <Field
              label="Tên đợt tổn thương"
              required
              value={episodeDraft.name}
              disabled={sheetSaving}
              onChange={v => {
                setEpisodeDraft(cur => ({ ...cur, name: v }));
                if (sheetError) setSheetError('');
              }}
            />
            <DateField
              label="Thời điểm khởi phát"
              mode="datetime"
              value={episodeDraft.onsetAt || null}
              disabled={sheetSaving}
              onChange={v => setEpisodeDraft(cur => ({ ...cur, onsetAt: v }))}
            />
            <SelectField
              label="Hoàn cảnh xuất hiện"
              value={episodeDraft.occurrenceContext}
              items={EPISODE_CONTEXT_OPTIONS}
              disabled={sheetSaving}
              onChange={v => {
                setEpisodeDraft(cur => ({
                  ...cur,
                  occurrenceContext: v,
                  otherOccurrenceContext: v === OTHER_OCCURRENCE_CONTEXT ? cur.otherOccurrenceContext : '',
                }));
                if (sheetError) setSheetError('');
              }}
            />
            {episodeDraft.occurrenceContext === OTHER_OCCURRENCE_CONTEXT && (
              <Field
                label="Mô tả hoàn cảnh khác"
                required
                value={episodeDraft.otherOccurrenceContext}
                disabled={sheetSaving}
                onChange={v => {
                  setEpisodeDraft(cur => ({ ...cur, otherOccurrenceContext: v }));
                  if (sheetError) setSheetError('');
                }}
              />
            )}
            <Field
              label="Thuốc đã dùng gần lúc khởi phát"
              value={episodeDraft.medicationUsedNearOnset}
              disabled={sheetSaving}
              onChange={v => setEpisodeDraft(cur => ({ ...cur, medicationUsedNearOnset: v }))}
            />
            <Field
              label="Thời gian dùng thuốc trước khi nổi"
              keyboardType="number-pad"
              value={episodeDraft.medicationDurationBeforeOnset}
              disabled={sheetSaving}
              onChange={v => setEpisodeDraft(cur => ({ ...cur, medicationDurationBeforeOnset: v }))}
            />
            <ChoiceGroup
              label="Đơn vị thời gian dùng thuốc"
              mode="single"
              layout="row"
              items={[...EPISODE_TIME_UNIT_OPTIONS]}
              value={episodeDraft.timeUnit}
              disabled={sheetSaving}
              onChange={v => setEpisodeDraft(cur => ({ ...cur, timeUnit: v as 'hour' | 'day' }))}
            />
            <Field
              label="Ghi chú chi tiết đợt tổn thương"
              multiline
              value={episodeDraft.details}
              disabled={sheetSaving}
              onChange={v => setEpisodeDraft(cur => ({ ...cur, details: v }))}
            />
          </>
        ) : (
          <>
            <ChoiceGroup
              label="Mặt cơ thể"
              required
              mode="single"
              layout="row"
              items={[...BODY_SIDE_ITEMS]}
              value={bodySide}
              disabled={sheetSaving}
              onChange={v => {
                const nextSide = v as BodySide;
                setBodySide(nextSide);
                if (selectedRegion !== CUSTOM_REGION_ID) {
                  setSelectedRegion('');
                }
                if (sheetError) setSheetError('');
              }}
            />
            <SelectField
              label="Vùng cơ thể"
              required
              searchable
              icon="map-pin"
              placeholder="Chọn vùng cơ thể…"
              value={selectedRegion || null}
              items={regionItems}
              disabled={sheetSaving}
              onChange={v => {
                setSelectedRegion(v);
                if (sheetError) setSheetError('');
              }}
            />
            {selectedRegion === CUSTOM_REGION_ID && (
              <Field
                label="Tên vị trí tùy chỉnh"
                required
                value={customLocationInput}
                disabled={sheetSaving}
                onChange={v => {
                  setCustomLocationInput(v);
                  if (sheetError) setSheetError('');
                }}
              />
            )}
            {!!resolvedBodyLocation() && (
              <TextBlock
                variant="caption"
                tone="primary"
                text={`Vị trí sẽ lưu: ${resolvedBodyLocation()}`}
              />
            )}
          </>
        )}
        {!!sheetError && <TextBlock role="alert" tone="danger" text={sheetError} />}
      </FormSheet>
      <ConfirmDialog
        visible={!!confirmDelete}
        summary={
          confirmDelete?.kind === 'episode'
            ? `Xóa đợt "${confirmDelete.item.name}"?`
            : confirmDelete?.kind === 'location'
              ? `Xóa vị trí "${confirmDelete.item.bodyLocation}"?`
              : 'Xóa ảnh tổn thương này?'
        }
        detail="Thao tác này không thể hoàn tác."
        confirmLabel="Xóa"
        danger
        busy={deleting}
        trigger={deleteTriggerRef}
        confirm={() => { void executeDelete(); }}
        cancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  subtleActionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  container: { gap: space.padding },
  selectorCard: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...shadows.card,
  },
  selectorBlock: {
    padding: space.padding,
    gap: 10,
  },
  selectorBlockBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  emptyInline: { gap: space.gap },
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.gap },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.gap, flex: 1 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: space.gap, paddingVertical: 2 },
  chip: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  chipActive: { backgroundColor: colors.primary },
  chipTextActive: { fontWeight: '600' },
  addHeaderPill: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  manageInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingTop: 4,
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingVertical: 4,
  },
  episodeMetaBox: {
    gap: 4,
    paddingTop: space.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  photoCard: {
    width: '48%',
    flexGrow: 1,
    padding: 12,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
    ...shadows.card,
  },
  photoPicked: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.selected },
  thumbWrap: { position: 'relative' },
  thumb: { width: '100%', height: 140, borderRadius: radius.control, backgroundColor: colors.surfaceMuted },
  compareBadge: {
    position: 'absolute',
    top: space.gap,
    right: space.gap,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  compareBadgeActive: {
    backgroundColor: colors.primary,
  },
  stagePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  viewerOverlay: {
    flex: 1,
  },
  viewerTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
  },
  viewerCanvas: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.padding,
  },
  zoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.padding,
    padding: space.padding,
  },
  zoomPill: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  compareGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  compareCard: {
    flex: 1,
    minWidth: 160,
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  compareImg: { width: '100%', height: 220, borderRadius: radius.control, backgroundColor: colors.selected },
  firstLatestCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.selected,
  },
  firstLatestImg: { width: '100%', height: 130, borderRadius: radius.control, backgroundColor: colors.surface },
});
