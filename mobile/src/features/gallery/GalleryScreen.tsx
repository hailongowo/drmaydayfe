import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';

import { CaptureScreen } from './CaptureScreen';
import {
  type AttachmentItem,
  bindPhotoUrls,
  decodeAttachmentList,
  decodeEpisode,
  decodeEpisodeList,
  decodeLesionPhotoList,
  decodeLocation,
  decodeLocationList,
  type LesionEpisode,
  type LesionLocation,
  type LesionPhoto,
  validateComparisonPair,
  validateEpisodeName,
  validateLocationName,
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

  // Create Episode / Location sheets (P628) & Capture (P629)
  const [sheet, setSheet] = useState<'none' | 'episode' | 'location'>('none');
  const [nameDraft, setNameDraft] = useState('');
  const [sheetSaving, setSheetSaving] = useState(false);
  const [sheetError, setSheetError] = useState('');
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

    void Promise.all([qEp.promise, qAtt.promise])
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
    <ScreenFrame title={`Album ảnh MAN · Hồ sơ #${recordId}`} onBack={onBack}>
      {!!banner && <StatusPanel state="success" message={banner} />}
      {error ? (
        <StatusPanel state="error" message={error} retry={() => reload()} />
      ) : episodes === undefined ? (
        <StatusPanel state="loading" message="Đang tải album ảnh tổn thương…" />
      ) : (
        <View style={styles.container}>
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <TextBlock role="header" variant="action" tone="primary" text="1. Đợt tổn thương" />
              {isPatient && (
                <ActionButton
                  variant="text"
                  label="+ Tạo đợt"
                  onPress={() => {
                    setNameDraft('');
                    setSheetError('');
                    setSheet('episode');
                  }}
                />
              )}
            </View>
            {episodes.length === 0 ? (
              <StatusPanel
                state="empty"
                message={isPatient ? 'Chưa có đợt tổn thương. Hãy tạo đợt đầu tiên để bắt đầu.' : 'Bệnh nhân chưa có đợt ảnh nào.'}
              />
            ) : (
              <View style={styles.chipRow}>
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
              </View>
            )}
          </View>

          {selectedEpisode && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <TextBlock role="header" variant="action" tone="primary" text="2. Vị trí tổn thương" />
                {isPatient && (
                  <ActionButton
                    variant="text"
                    label="+ Tạo vị trí"
                    onPress={() => {
                      setNameDraft('');
                      setSheetError('');
                      setSheet('location');
                    }}
                  />
                )}
              </View>
              {locations === undefined ? (
                <StatusPanel state="loading" message="Đang tải vị trí…" />
              ) : locations.length === 0 ? (
                <StatusPanel
                  state="empty"
                  message={isPatient ? 'Đợt này chưa có vị trí. Hãy tạo vị trí trước khi thêm ảnh.' : 'Đợt này chưa có vị trí tổn thương.'}
                />
              ) : (
                <View style={styles.chipRow}>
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
                </View>
              )}
            </View>
          )}

          {selectedEpisode && selectedLocation && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <TextBlock role="header" variant="action" tone="primary" text="3. Ảnh theo vị trí" />
                {isPatient && (
                  <ActionButton variant="secondary" label="Thêm ảnh mới" onPress={() => setCaptureOpen(true)} />
                )}
              </View>

              <Field
                label="Lọc theo ngày chụp (YYYY-MM-DD)"
                value={dateFilter}
                onChange={setDateFilter}
              />

              {compareIds.length === 2 && (
                <ActionButton label="So sánh 2 ảnh đã chọn" onPress={openCompare} />
              )}
              {!!compareError && <TextBlock role="alert" tone="danger" text={compareError} />}

              {photos === undefined ? (
                <StatusPanel state="loading" message="Đang tải ảnh…" />
              ) : visiblePhotos.length === 0 ? (
                <StatusPanel state="empty" message="Chưa có ảnh nào ở vị trí này." />
              ) : (
                <View style={styles.grid}>
                  {visiblePhotos.map(photo => {
                    const picked = compareIds.includes(photo.photoId);
                    return (
                      <View key={photo.photoId} style={[styles.photoCard, picked && styles.photoPicked]}>
                        <Pressable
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
                        <TextBlock
                          variant="caption"
                          text={photo.capturedAt ? formatDateTimeVn(photo.capturedAt) : 'Thiếu thời điểm chụp'}
                        />
                        {!!photo.progressionStage && (
                          <TextBlock variant="caption" tone="primary" text={photo.progressionStage} />
                        )}
                        <ActionButton
                          variant="text"
                          label={picked ? 'Bỏ chọn so sánh' : 'Chọn so sánh'}
                          onPress={() => toggleCompare(photo.photoId)}
                        />
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {/* PhotoViewer Modal (P626) */}
      <Modal visible={!!viewerPhoto} animationType="fade" onRequestClose={() => setViewerPhoto(null)}>
        <ScreenFrame title="Xem ảnh tổn thương" onBack={() => setViewerPhoto(null)}>
          {viewerPhoto && (
            <View style={styles.viewer}>
              <View style={styles.zoomBar}>
                <ActionButton variant="secondary" label="Thu nhỏ (-)" onPress={() => setZoom(z => Math.max(1, z - 0.5))} />
                <ActionButton variant="secondary" label="100%" onPress={() => setZoom(1)} />
                <ActionButton variant="secondary" label="Phóng to (+)" onPress={() => setZoom(z => Math.min(3, z + 0.5))} />
              </View>
              <ScrollView horizontal contentContainerStyle={{ alignItems: 'center' }}>
                {viewerPhoto.fileUrl && (
                  <Image
                    source={{ uri: viewerPhoto.fileUrl, cache: 'reload' }}
                    style={{ width: 320 * zoom, height: 320 * zoom }}
                    resizeMode="contain"
                    onError={() => refreshSignedUrlsOnce(viewerPhoto.attachmentId)}
                  />
                )}
              </ScrollView>
              <TextBlock
                variant="caption"
                text={`Thời điểm chụp: ${viewerPhoto.capturedAt ? formatDateTimeVn(viewerPhoto.capturedAt) : 'Không rõ'}`}
              />
            </View>
          )}
        </ScreenFrame>
      </Modal>

      {/* Compare Modal (P627) */}
      <Modal visible={compareOpen && !!pairResult?.valid} animationType="slide" onRequestClose={() => setCompareOpen(false)}>
        <ScreenFrame title="So sánh trước / sau" onBack={() => setCompareOpen(false)}>
          {pairResult?.valid && (
            <View style={styles.compareBox}>
              <View style={styles.compareCard}>
                <TextBlock variant="action" tone="primary" text={`Trước · ${formatDateTimeVn(pairResult.before.capturedAt)}`} />
                {pairResult.before.fileUrl && (
                  <Image source={{ uri: pairResult.before.fileUrl, cache: 'reload' }} style={styles.compareImg} resizeMode="contain" />
                )}
              </View>
              <View style={styles.compareCard}>
                <TextBlock variant="action" tone="primary" text={`Sau · ${formatDateTimeVn(pairResult.after.capturedAt)}`} />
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

  return (
    <FormSheet
      heading={sheet === 'episode' ? 'Tạo đợt tổn thương' : 'Tạo vị trí tổn thương'}
      visible={sheet !== 'none'}
      dirty={nameDraft.trim().length > 0}
      submitting={sheetSaving}
      onCancel={() => setSheet('none')}
      onSave={() => { void saveSheet(); }}
      disabledReason={offline ? 'Kết nối mạng để tạo.' : !nameDraft.trim() ? 'Nhập tên không để trống.' : undefined}
      background={main}
    >
      <Field
        label={sheet === 'episode' ? 'Tên đợt tổn thương' : 'Vị trí trên cơ thể'}
        value={nameDraft}
        disabled={sheetSaving}
        onChange={v => {
          setNameDraft(v);
          if (sheetError) setSheetError('');
        }}
      />
      {!!sheetError && <TextBlock role="alert" tone="danger" text={sheetError} />}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.group },
  section: { gap: space.gap, paddingTop: space.gap, borderTopWidth: 1, borderTopColor: colors.divider },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary },
  grid: { gap: space.padding },
  photoCard: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: 4,
  },
  photoPicked: { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.selected },
  thumb: { width: '100%', height: 180, backgroundColor: colors.surface },
  viewer: { gap: space.padding },
  zoomBar: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  compareBox: { gap: space.group },
  compareCard: { gap: space.gap, padding: space.padding, borderRadius: radius.control, borderWidth: 1, borderColor: colors.divider },
  compareImg: { width: '100%', height: 240, backgroundColor: colors.surface },
});
