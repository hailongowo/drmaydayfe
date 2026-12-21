import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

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
  type LesionEpisode,
  type LesionLocation,
  type LesionPhoto,
  validateComparisonPair,
  validateEpisodeName,
  validateEpisodeRename,
  validateLocationName,
  validateLocationRename,
  validatePhotoUpdate,
} from './gallery';

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT' | 'DOCTOR';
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

export function GalleryScreen({ client, role, recordId, onBack }: Props) {
  const isPatient = role === 'PATIENT';
  const [episodes, setEpisodes] = useState<LesionEpisode[] | undefined>(undefined);
  const [selectedEpisode, setSelectedEpisode] = useState<LesionEpisode | null>(null);
  const [locations, setLocations] = useState<LesionLocation[] | undefined>(undefined);
  const [selectedLocation, setSelectedLocation] = useState<LesionLocation | null>(null);
  const [photos, setPhotos] = useState<LesionPhoto[] | undefined>(undefined);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [error, setError] = useState('');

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
  const [nameDraft, setNameDraft] = useState('');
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

  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (viewerPhoto) { setViewerPhoto(null); return true; }
      if (compareOpen) { setCompareOpen(false); return true; }
      if (sheet !== 'none' || captureOpen) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [viewerPhoto, compareOpen, sheet, captureOpen, onBack]);

  // Load episodes (A115) & attachments (A101)
  useEffect(() => {
    let live = true;
    const qEp = client.get('A115', { query: { chronic_record_id: String(recordId) } }, decodeEpisodeList(recordId));
    const qAtt = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));

    const request = Promise.all([qEp.promise, qAtt.promise]);
    void (tick > 0 ? withMinDelay(request) : request)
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
    void q.promise
      .then(locList => {
        if (!live) return;
        setLocations(locList);
        setSelectedLocation(cur => {
          if (cur && locList.some(l => l.locationId === cur.locationId)) return cur;
          return locList[0] ?? null;
        });
      })
      .catch(err => {
        if (!live) return;
        setError(readError(err, 'danh sách vị trí'));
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
    void q.promise
      .then(photoList => {
        if (!live) return;
        setPhotos(bindPhotoUrls(photoList, attachments));
        setCompareIds([]);
        setCompareError('');
      })
      .catch(err => {
        if (!live) return;
        setError(readError(err, 'danh sách ảnh'));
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

  async function saveSheet() {
    if (sheetSaving || offline) return;
    if (sheet === 'episode') {
      const check = validateEpisodeName(nameDraft, recordId);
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
      const check = validateLocationName(nameDraft, selectedEpisode.episodeId);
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
      const check = validateEpisodeRename(nameDraft);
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
        setBanner(`Đã đổi tên đợt thành "${updated.name}".`);
        reload();
      } catch (err) {
        setSheetError(readError(err, 'cập nhật đợt tổn thương'));
      } finally {
        setSheetSaving(false);
      }
    } else if (sheet === 'editLocation' && selectedEpisode && selectedLocation) {
      const check = validateLocationRename(nameDraft);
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
        setBanner(`Đã đổi tên vị trí thành "${updated.bodyLocation}".`);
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
    if (!confirmDelete || deleting || offline) return;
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

  const visiblePhotos = (photos ?? []).filter(p => {
    if (!dateFilter.trim()) return true;
    return (p.capturedAt ?? '').includes(dateFilter.trim());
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
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={onBack}
      headerRight={
        <IconButton
          icon="refresh"
          label="Tải lại album"
          variant="tinted"
          onPress={() => {
            client.invalidate('A115');
            client.invalidate('A101');
            setEpisodes(undefined);
            setError('');
            reload();
          }}
        />
      }
    >
      {!!banner && <StatusPanel state="success" message={banner} />}
      {error ? (
        <StatusPanel
          state="error"
          message={error}
          retry={() => {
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
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitle}>
                <Icon name="folder" color={colors.primary} size={20} />
                <TextBlock role="header" variant="action" tone="primary" text="1. Đợt tổn thương" />
              </View>
              {isPatient && (
                <View style={styles.actionRow}>
                  {selectedEpisode && (
                    <>
                      <IconButton
                        icon="edit"
                        label="Đổi tên đợt"
                        variant="tinted"
                        onPress={() => {
                          setNameDraft(selectedEpisode.name);
                          setSheetError('');
                          setSheet('editEpisode');
                        }}
                      />
                      <IconButton
                        icon="trash"
                        label="Xóa đợt"
                        variant="danger"
                        onPress={() => setConfirmDelete({ kind: 'episode', item: selectedEpisode })}
                      />
                    </>
                  )}
                  <IconButton
                    icon="plus"
                    label="Tạo đợt tổn thương"
                    variant="tinted"
                    onPress={() => {
                      setNameDraft('');
                      setSheetError('');
                      setSheet('episode');
                    }}
                  />
                </View>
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
                    <Pressable
                      key={ep.episodeId}
                      onPress={() => {
                        setSelectedEpisode(ep);
                        setLocations(undefined);
                        setSelectedLocation(null);
                        setPhotos(undefined);
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <TextBlock variant="caption" tone={active ? 'onStrong' : 'primary'} text={ep.name} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {selectedEpisode && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitle}>
                  <Icon name="map-pin" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="2. Vị trí tổn thương" />
                </View>
                {isPatient && (
                  <View style={styles.actionRow}>
                    {selectedLocation && (
                      <>
                        <IconButton
                          icon="edit"
                          label="Đổi tên vị trí"
                          variant="tinted"
                          onPress={() => {
                            setNameDraft(selectedLocation.bodyLocation);
                            setSheetError('');
                            setSheet('editLocation');
                          }}
                        />
                        <IconButton
                          icon="trash"
                          label="Xóa vị trí"
                          variant="danger"
                          onPress={() => setConfirmDelete({ kind: 'location', item: selectedLocation })}
                        />
                      </>
                    )}
                    <IconButton
                      icon="plus"
                      label="Tạo vị trí tổn thương"
                      variant="tinted"
                      onPress={() => {
                        setNameDraft('');
                        setSheetError('');
                        setSheet('location');
                      }}
                    />
                  </View>
                )}
              </View>
              {locations === undefined ? (
                <StatusPanel state="loading" skeleton="inline" message="Đang tải vị trí…" />
              ) : locations.length === 0 ? (
                <StatusPanel
                  state="empty"
                  message={isPatient ? 'Đợt này chưa có vị trí. Hãy tạo vị trí trước khi thêm ảnh.' : 'Đợt này chưa có vị trí tổn thương.'}
                />
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {locations.map(loc => {
                    const active = selectedLocation?.locationId === loc.locationId;
                    return (
                      <Pressable
                        key={loc.locationId}
                        onPress={() => {
                          setSelectedLocation(loc);
                          setPhotos(undefined);
                        }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <TextBlock variant="caption" tone={active ? 'onStrong' : 'primary'} text={loc.bodyLocation} />
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          )}

          {selectedEpisode && selectedLocation && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitle}>
                  <Icon name="image" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="3. Ảnh theo vị trí" />
                </View>
                {isPatient && (
                  <IconButton icon="camera" label="Thêm ảnh mới" variant="tinted" onPress={() => setCaptureOpen(true)} />
                )}
              </View>

              <Field
                label="Lọc theo ngày chụp (vd: 2026-12-21)"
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

              {photos === undefined ? (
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
                            <TextBlock variant="caption" tone="primary" text={photo.progressionStage} />
                          </View>
                        )}
                        {isPatient && (
                          <View style={styles.actionRow}>
                            <IconButton
                              icon="edit"
                              label="Sửa thông tin ảnh"
                              variant="tinted"
                              size={16}
                              onPress={() => {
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
                              onPress={() => setConfirmDelete({ kind: 'photo', item: photo })}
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

      {/* PhotoViewer Modal (P626) - Dark immersive overlay */}
      <Modal visible={!!viewerPhoto} animationType="fade" onRequestClose={() => setViewerPhoto(null)}>
        <SafeAreaProvider>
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
                horizontal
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
        </SafeAreaProvider>
      </Modal>

      {/* Compare Modal (P627) */}
      <Modal visible={compareOpen && !!pairResult?.valid} animationType="slide" onRequestClose={() => setCompareOpen(false)}>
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
      </Modal>
    </ScreenFrame>
  );

  const sheetHeading =
    sheet === 'episode'
      ? 'Tạo đợt tổn thương'
      : sheet === 'location'
        ? 'Tạo vị trí tổn thương'
        : sheet === 'editEpisode'
          ? 'Đổi tên đợt tổn thương'
          : sheet === 'editLocation'
            ? 'Đổi tên vị trí tổn thương'
            : 'Cập nhật thông tin ảnh';

  const sheetDirty =
    sheet === 'editPhoto'
      ? Boolean(stageDraft.trim() || itchDraft.trim() || painDraft.trim() || burningDraft.trim())
      : nameDraft.trim().length > 0;

  return (
    <>
      <FormSheet
        heading={sheetHeading}
        visible={sheet !== 'none'}
        dirty={sheetDirty}
        submitting={sheetSaving}
        onCancel={() => setSheet('none')}
        onSave={() => { void saveSheet(); }}
        disabledReason={offline ? 'Kết nối mạng để lưu.' : !sheetDirty ? 'Nhập thông tin không để trống.' : undefined}
        background={main}
      >
        {sheet === 'editPhoto' ? (
          <>
            <Field
              label="Giai đoạn tiến triển"
              value={stageDraft}
              disabled={sheetSaving}
              onChange={v => { setStageDraft(v); if (sheetError) setSheetError(''); }}
            />
            <Field
              label="Điểm ngứa NRS (0–10)"
              keyboardType="number-pad"
              value={itchDraft}
              disabled={sheetSaving}
              onChange={v => { setItchDraft(v); if (sheetError) setSheetError(''); }}
            />
            <Field
              label="Điểm đau NRS (0–10)"
              keyboardType="number-pad"
              value={painDraft}
              disabled={sheetSaving}
              onChange={v => { setPainDraft(v); if (sheetError) setSheetError(''); }}
            />
            <Field
              label="Điểm bỏng rát NRS (0–10)"
              keyboardType="number-pad"
              value={burningDraft}
              disabled={sheetSaving}
              onChange={v => { setBurningDraft(v); if (sheetError) setSheetError(''); }}
            />
          </>
        ) : (
          <Field
            label={sheet === 'episode' || sheet === 'editEpisode' ? 'Tên đợt tổn thương' : 'Vị trí trên cơ thể'}
            required
            value={nameDraft}
            disabled={sheetSaving}
            onChange={v => {
              setNameDraft(v);
              if (sheetError) setSheetError('');
            }}
          />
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
  container: { gap: space.padding },
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.gap },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: space.gap, flex: 1 },
  chipRow: { flexDirection: 'row', gap: space.gap, paddingVertical: space.gap },
  chip: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  photoCard: {
    width: '48%',
    flexGrow: 1,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  photoPicked: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.selected },
  thumbWrap: { position: 'relative' },
  thumb: { width: '100%', height: 140, borderRadius: radius.control, backgroundColor: colors.selected },
  compareBadge: {
    position: 'absolute',
    top: space.gap,
    right: space.gap,
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareBadgeActive: {
    backgroundColor: colors.primary,
  },
  stagePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.gap,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
  },
  viewerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 30, 29, 0.96)',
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
});
