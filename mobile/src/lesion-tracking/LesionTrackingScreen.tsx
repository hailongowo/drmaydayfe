import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  durationUnitLabels,
  durationUnits,
  isOtherOnsetContext,
  lesionTrackingIssueMessages,
  onsetContextOptions,
  progressionMilestoneLabels,
  progressionMilestones,
} from './contracts';
import type { DurationUnit, LesionPhoto, ProgressionMilestone } from './contracts';
import type { LesionTrackingFeature } from './state';

type ActionComponent = ComponentType<{
  label: string;
  onPress: () => void;
  pending?: boolean;
  disabled?: boolean;
  secondary?: boolean;
}>;

type FeedbackComponent = ComponentType<{ children: ReactNode; error?: boolean }>;

function parseOptionalInt(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  if (!/^-?[0-9]+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

export function LesionTrackingScreen({
  feature,
  openAttachments,
  Action,
  Feedback,
}: {
  feature: LesionTrackingFeature;
  openAttachments?: (recordId: string) => void;
  Action: ActionComponent;
  Feedback: FeedbackComponent;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const [errorAnchor, setErrorAnchor] = useState('reload');

  // Episode form
  const [episodeName, setEpisodeName] = useState('');
  const [episodeRecordId, setEpisodeRecordId] = useState(state.hoSoManFilter ?? '');
  const [onsetContext, setOnsetContext] = useState<string>('');
  const [onsetContextOther, setOnsetContextOther] = useState('');
  const [durationUnit, setDurationUnit] = useState<DurationUnit | undefined>(undefined);
  const [episodeDetails, setEpisodeDetails] = useState('');

  // Location form
  const [bodyPart, setBodyPart] = useState('');

  // Photo form
  const [attachmentIdInput, setAttachmentIdInput] = useState(state.prefilledAttachmentId ?? '');
  const [milestone, setMilestone] = useState<ProgressionMilestone>('normal');
  const [itchNrs, setItchNrs] = useState('');
  const [painNrs, setPainNrs] = useState('');
  const [burningNrs, setBurningNrs] = useState('');
  const [whealCount, setWhealCount] = useState('');

  useEffect(() => {
    if (state.prefilledAttachmentId) {
      setAttachmentIdInput(state.prefilledAttachmentId);
    }
  }, [state.prefilledAttachmentId]);

  useEffect(() => {
    if (state.hoSoManFilter) {
      setEpisodeRecordId(state.hoSoManFilter);
    }
  }, [state.hoSoManFilter]);

  const previewRequests = useRef(new Map<ProgressionMilestone, AbortController>());
  const [previews, setPreviews] = useState<Partial<Record<ProgressionMilestone,
    { photoId: string; uri?: string; pending?: boolean; failed?: boolean }>>>({});
  useEffect(() => {
    setPreviews({});
    const requests = previewRequests.current;
    return () => {
      requests.forEach(request => request.abort());
      requests.clear();
    };
  }, [state.selectedEpisodeId, state.selectedLocationId]);

  async function showPreview(photo: LesionPhoto, milestone: ProgressionMilestone) {
    previewRequests.current.get(milestone)?.abort();
    const request = new AbortController();
    previewRequests.current.set(milestone, request);
    setPreviews(current => ({ ...current, [milestone]: { photoId: photo.photoId, pending: true } }));
    const url = photo.attachment?.duongDanUrl ?? photo.urlAnh;
    const uri = url ? await feature.loadPreview(url, request.signal).catch(() => undefined) : undefined;
    if (!request.signal.aborted) setPreviews(current => ({
      ...current, [milestone]: { photoId: photo.photoId, uri, failed: uri === undefined },
    }));
  }

  const writeBlocked = !state.canWrite || !state.online || Boolean(state.busy);
  useScreenPanel({ id: state.selectedLocationId ?? state.selectedEpisodeId ?? 'episodes', busy: Boolean(state.busy),
    back: state.selectedLocationId ? () => { setErrorAnchor('reload'); void feature.selectLocation(undefined); } : undefined });
  const selectedEpisode = state.episodes.find((ep) => ep.episodeId === state.selectedEpisodeId);
  const selectedLocation = state.locations.find((loc) => loc.locationId === state.selectedLocationId);
  const issueMessage = state.validationMessage ?? (state.issue ? lesionTrackingIssueMessages[state.issue] : undefined);
  const errorAt = (anchor: string) => errorAnchor === anchor && issueMessage
    ? <Feedback error>{issueMessage}</Feedback> : null;

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Nhật ký đợt tổn thương</Text>
      {state.target?.label && <Text style={styles.meta}>{state.target.label}</Text>}
      {!state.canWrite && (
        <Feedback>Chế độ chỉ đọc theo phân quyền vai trò (chỉ bệnh nhân chủ sở hữu được ghi).</Feedback>
      )}
      {!state.online && (
        <Feedback>
          {state.fetchedAt ? 'Đang xem bản đã lưu trên thiết bị.' : 'Bạn đang ngoại tuyến.'}
        </Feedback>
      )}
      {state.fetchedAt && (
        <Text style={styles.meta}>{`Tải lúc ${formatVietnameseDateTime(state.fetchedAt)}`}</Text>
      )}
      {state.loading && <ActivityIndicator accessibilityLabel="Đang tải nhật ký tổn thương" color={colors.accent} />}
      {state.notice && <Feedback>{state.notice}</Feedback>}

      {state.uncertain && (
        <Action label="Đối soát trạng thái với máy chủ (GET)" onPress={() => {
          setErrorAnchor('reload');
          void feature.reconcile();
        }}
          disabled={!state.online || state.loading} />
      )}

      <View style={styles.row}>
        <Action label="Tải lại" secondary onPress={() => { setErrorAnchor('reload'); void feature.refresh(true); }}
          disabled={!state.online || state.loading} />
      </View>
      {errorAt('reload')}

      {/* 1. Đợt tổn thương */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Đợt tổn thương</Text>
        {!state.loading && !state.online && !state.fetchedAt && !state.issue && (
          <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
        )}
        {!state.loading && state.episodes.length === 0 && (state.fetchedAt || state.online) && (
          <Feedback>Chưa có dữ liệu</Feedback>
        )}
        {state.episodes.map((ep) => {
          const active = ep.episodeId === state.selectedEpisodeId;
          return (
            <View key={ep.episodeId} style={[styles.item, active && styles.activeItem]}>
              <Text style={styles.itemTitle}>{`#${ep.episodeId} · ${ep.tenDotTonThuongDa}`}</Text>
              <Text style={styles.meta}>
                {`Hồ sơ MAN: ${ep.hoSoManId ?? 'Chưa gắn'} · Tạo: ${formatVietnameseDateTime(ep.thoiDiemTao)}`}
              </Text>
              {ep.hoanCanhXuatHien && (
                <Text style={styles.meta}>
                  {`Hoàn cảnh: ${ep.hoanCanhXuatHien}${ep.hoanCanhXuatHienKhac ? ` (${ep.hoanCanhXuatHienKhac})` : ''}`}
                </Text>
              )}
              <View style={styles.row}>
                <Action label={active ? 'Đang chọn' : 'Xem đợt'} secondary={!active}
                  onPress={() => { setErrorAnchor(`episode:${ep.episodeId}`); void feature.selectEpisode(ep.episodeId); }} />
                {state.canWrite && (
                  <Action label="Xóa đợt" secondary pending={state.busy === 'delete-episode'}
                    disabled={writeBlocked} onPress={() => {
                      setErrorAnchor(`episode:${ep.episodeId}`);
                      void feature.deleteEpisode(ep.episodeId);
                    }} />
                )}
              </View>
              {errorAt(`episode:${ep.episodeId}`)}
            </View>
          );
        })}

        {state.canWrite && (
          <View style={styles.form}>
            <Text style={styles.subTitle}>Tạo đợt tổn thương mới</Text>
            <FocusedInput
              style={[styles.input, state.fieldErrors.includes('tenDotTonThuongDa') && styles.invalid]}
              placeholder="Tên đợt tổn thương *"
              value={episodeName}
              onChangeText={setEpisodeName}
            />
            <FocusedInput
              style={styles.input}
              placeholder="Mã hồ sơ mạn tính (tùy chọn)"
              value={episodeRecordId}
              onChangeText={setEpisodeRecordId}
              keyboardType="number-pad"
            />
            <View style={styles.chipRow}>
              {onsetContextOptions.map((opt) => (
                <Pressable key={opt} onPress={() => setOnsetContext(onsetContext === opt ? '' : opt)}
                  style={[styles.chip, onsetContext === opt && styles.chipActive]}>
                  <Text style={onsetContext === opt ? styles.chipTextActive : styles.chipText}>{opt}</Text>
                </Pressable>
              ))}
            </View>
            {isOtherOnsetContext(onsetContext) && (
              <FocusedInput
                style={[styles.input, state.fieldErrors.includes('hoanCanhXuatHienKhac') && styles.invalid]}
                placeholder="Ghi rõ hoàn cảnh khác *"
                value={onsetContextOther}
                onChangeText={setOnsetContextOther}
              />
            )}
            <View style={styles.chipRow}>
              {durationUnits.map((u) => (
                <Pressable key={u} onPress={() => setDurationUnit(durationUnit === u ? undefined : u)}
                  style={[styles.chip, durationUnit === u && styles.chipActive]}>
                  <Text style={durationUnit === u ? styles.chipTextActive : styles.chipText}>{durationUnitLabels[u]}</Text>
                </Pressable>
              ))}
            </View>
            <FocusedInput
              style={styles.input}
              placeholder="Chi tiết đợt tổn thương (tùy chọn)"
              value={episodeDetails}
              onChangeText={setEpisodeDetails}
            />
            <Action
              label="Tạo đợt tổn thương"
              pending={state.busy === 'create-episode'}
              disabled={writeBlocked}
              onPress={() => {
                setErrorAnchor('create-episode');
                void feature.createEpisode({
                  tenDotTonThuongDa: episodeName,
                  ...(episodeRecordId.trim() ? { hoSoManId: episodeRecordId.trim() } : {}),
                  ...(onsetContext ? { hoanCanhXuatHien: onsetContext } : {}),
                  ...(isOtherOnsetContext(onsetContext) ? { hoanCanhXuatHienKhac: onsetContextOther } : {}),
                  ...(durationUnit ? { donViThoiGian: durationUnit } : {}),
                  ...(episodeDetails.trim() ? { chiTietDotTonThuong: episodeDetails.trim() } : {}),
                }).then((created) => {
                  if (created) {
                    setEpisodeName('');
                    setOnsetContext('');
                    setOnsetContextOther('');
                    setEpisodeDetails('');
                  }
                });
              }}
            />
            {errorAt('create-episode')}
          </View>
        )}
      </View>

      {/* 2. Vị trí tổn thương */}
      {selectedEpisode && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{`2. Vị trí tổn thương · Đợt #${selectedEpisode.episodeId}`}</Text>
          {state.locations.length === 0 ? (
            <Feedback>Chưa có dữ liệu</Feedback>
          ) : (
            state.locations.map((loc) => {
              const active = loc.locationId === state.selectedLocationId;
              return (
                <View key={loc.locationId} style={[styles.item, active && styles.activeItem]}>
                  <Text style={styles.itemTitle}>{`#${loc.locationId} · ${loc.viTriCoThe}`}</Text>
                  <View style={styles.row}>
                    <Action label={active ? 'Đang chọn' : 'Xem ảnh vị trí'} secondary={!active}
                      onPress={() => {
                        setErrorAnchor(`location:${loc.locationId}`);
                        void feature.selectLocation(loc.locationId);
                      }} />
                    {state.canWrite && (
                      <Action label="Xóa vị trí" secondary pending={state.busy === 'delete-location'}
                        disabled={writeBlocked} onPress={() => {
                          setErrorAnchor(`location:${loc.locationId}`);
                          void feature.deleteLocation(loc.locationId);
                        }} />
                    )}
                  </View>
                  {errorAt(`location:${loc.locationId}`)}
                </View>
              );
            })
          )}
          {state.canWrite && (
            <View style={styles.form}>
              <FocusedInput
                style={[styles.input, state.fieldErrors.includes('viTriCoThe') && styles.invalid]}
                placeholder="Vị trí cơ thể * (VD: Chi trên, Thân mình)"
                value={bodyPart}
                onChangeText={setBodyPart}
              />
              <Action
                label="Thêm vị trí tổn thương"
                pending={state.busy === 'create-location'}
                disabled={writeBlocked}
                onPress={() => {
                  setErrorAnchor('create-location');
                  void feature.createLocation({
                    episodeId: selectedEpisode.episodeId,
                    viTriCoThe: bodyPart,
                  }).then((created) => {
                    if (created) setBodyPart('');
                  });
                }}
              />
              {errorAt('create-location')}
            </View>
          )}
        </View>
      )}

      {/* 3. Ảnh ba mốc & AI */}
      {selectedEpisode && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {selectedLocation
              ? `3. Ảnh ba mốc & AI · Vị trí #${selectedLocation.locationId} (${selectedLocation.viTriCoThe})`
              : `3. Ảnh ba mốc & AI · Đợt #${selectedEpisode.episodeId}`}
          </Text>
          {state.photos.length === 0 ? (
            <Feedback>Chưa có dữ liệu</Feedback>
          ) : (
            state.photos.map((photo) => {
              const ai = state.analyses[photo.photoId];
              const aiErr = state.analysisErrors[photo.photoId];
              return (
                <View key={photo.photoId} style={styles.item}>
                  <Text style={styles.itemTitle}>
                    {`Ảnh #${photo.photoId} · Tệp #${photo.attachmentId} · ${photo.mocTienTrien ? progressionMilestoneLabels[photo.mocTienTrien] : 'Chưa gắn mốc'}`}
                  </Text>
                  <Text style={styles.meta}>{`Chụp lúc: ${formatVietnameseDateTime(photo.thoiDiemChup)}`}</Text>
                  <Text style={styles.meta}>
                    {`NRS Ngứa: ${photo.diemNguaNrs ?? '—'} · Đau: ${photo.diemDauNrs ?? '—'} · Bỏng rát: ${photo.diemBongRatNrs ?? '—'} · Nốt sẩn: ${photo.soLuongNotSan ?? '—'}`}
                  </Text>
                  {feature.sourceKind === 'mock' && <Text style={styles.meta}>
                    {ai
                      ? `AI: ${ai.status ?? 'chưa có trạng thái'} · Nốt sẩn AI: ${ai.soLuongNotSan ?? '—'} · aUAS cục bộ: ${ai.chiSoAuasCucBo ?? '—'}`
                      : aiErr
                        ? `AI tạm chưa có kết quả (${aiErr}) — ảnh vẫn được giữ nguyên.`
                        : 'AI: chưa kiểm tra.'}
                  </Text>}
                  <View style={styles.row}>
                    {feature.sourceKind === 'mock' && <Action label="Kiểm tra AI" secondary pending={state.busy === 'analysis'}
                      disabled={!state.online || Boolean(state.busy)}
                      onPress={() => { setErrorAnchor(`photo:${photo.photoId}`); void feature.refreshAnalysis(photo.photoId); }} />}
                    {state.canWrite && (
                      <Action label="Xóa bản ghi ảnh" secondary pending={state.busy === 'delete-photo'}
                        disabled={writeBlocked} onPress={() => {
                          setErrorAnchor(`photo:${photo.photoId}`);
                          void feature.deletePhoto(photo.photoId);
                        }} />
                    )}
                  </View>
                  {errorAt(`photo:${photo.photoId}`)}
                </View>
              );
            })
          )}

          {state.canWrite && (
            <View style={styles.form}>
              <Text style={styles.subTitle}>Gắn ảnh từ kho vào mốc thời gian</Text>
              {openAttachments && (selectedEpisode.hoSoManId ?? state.hoSoManFilter) && (
                <Action
                  label="Chọn / tải ảnh từ Kho ảnh"
                  secondary
                  onPress={() => {
                    const id = selectedEpisode.hoSoManId ?? state.hoSoManFilter;
                    if (id) openAttachments(id);
                  }}
                />
              )}
              <FocusedInput
                style={[styles.input, state.fieldErrors.includes('attachmentId') && styles.invalid]}
                placeholder="Mã ảnh trong kho (bắt buộc)"
                value={attachmentIdInput}
                onChangeText={setAttachmentIdInput}
                keyboardType="number-pad"
              />
              <View style={styles.chipRow}>
                {progressionMilestones.map((m) => (
                  <Pressable key={m} onPress={() => setMilestone(m)}
                    style={[styles.chip, milestone === m && styles.chipActive]}>
                    <Text style={milestone === m ? styles.chipTextActive : styles.chipText}>{progressionMilestoneLabels[m]}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.row}>
                <FocusedInput style={[styles.input, styles.half]} placeholder="Ngứa NRS (0–10)" value={itchNrs}
                  onChangeText={setItchNrs} keyboardType="number-pad" />
                <FocusedInput style={[styles.input, styles.half]} placeholder="Đau NRS (0–10)" value={painNrs}
                  onChangeText={setPainNrs} keyboardType="number-pad" />
              </View>
              <View style={styles.row}>
                <FocusedInput style={[styles.input, styles.half]} placeholder="Bỏng rát NRS (0–10)" value={burningNrs}
                  onChangeText={setBurningNrs} keyboardType="number-pad" />
                <FocusedInput style={[styles.input, styles.half]} placeholder="Số nốt sẩn (≥0)" value={whealCount}
                  onChangeText={setWhealCount} keyboardType="number-pad" />
              </View>
              <Action
                label="Lưu ảnh vào nhật ký"
                pending={state.busy === 'create-photo'}
                disabled={writeBlocked}
                onPress={() => {
                  setErrorAnchor('create-photo');
                  void feature.createPhoto({
                    attachmentId: attachmentIdInput.trim(),
                    episodeId: selectedEpisode.episodeId,
                    ...(selectedLocation ? { locationId: selectedLocation.locationId } : {}),
                    thoiDiemChup: new Date().toISOString(),
                    mocTienTrien: milestone,
                    diemNguaNrs: parseOptionalInt(itchNrs),
                    diemDauNrs: parseOptionalInt(painNrs),
                    diemBongRatNrs: parseOptionalInt(burningNrs),
                    soLuongNotSan: parseOptionalInt(whealCount),
                  }).then((created) => {
                    if (created) {
                      setAttachmentIdInput('');
                      setItchNrs('');
                      setPainNrs('');
                      setBurningNrs('');
                      setWhealCount('');
                    }
                  });
                }}
              />
              {errorAt('create-photo')}
            </View>
          )}
        </View>
      )}

      {/* 4. So sánh 3 mốc thời gian (start / peak / normal) */}
      {selectedEpisode && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>4. So sánh theo 3 mốc thời gian (start / peak / normal)</Text>
          <Text style={styles.meta}>
            Ảnh được sắp theo thời điểm chụp.
          </Text>
          {progressionMilestones.map((m) => {
            const list = state.comparison[m];
            return (
              <View key={m} style={styles.item}>
                <Text style={styles.itemTitle}>{`${progressionMilestoneLabels[m]} (${list.length} ảnh)`}</Text>
                {list.length === 0 ? (
                  <Text style={styles.meta}>Chưa có ảnh ở mốc này.</Text>
                ) : (
                  list.map((p) => {
                    const preview = previews[m]?.photoId === p.photoId ? previews[m] : undefined;
                    return <View key={p.photoId} style={styles.item}>
                      <Text style={styles.meta}>
                        {`#${p.photoId} (${formatVietnameseDateTime(p.thoiDiemChup)}) · Ngứa ${p.diemNguaNrs ?? '—'}, Nốt sẩn ${p.soLuongNotSan ?? '—'}`}
                      </Text>
                      {feature.canPreview && !preview?.uri && <Action label="Xem ảnh" secondary
                        pending={preview?.pending} disabled={!state.online} onPress={() => void showPreview(p, m)} />}
                      {preview?.uri && <Image source={{ uri: preview.uri }} accessibilityLabel={progressionMilestoneLabels[m]}
                        resizeMode="contain" style={styles.preview} />}
                      {preview?.failed && <Feedback error>Không tải được ảnh.</Feedback>}
                    </View>;
                  })
                )}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14 },
  title: { color: colors.ink, fontSize: 28, fontWeight: '800' },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  subTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.muted, fontSize: 14 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.divider },
  item: { backgroundColor: colors.item, borderRadius: 12, padding: 12, gap: 6, borderWidth: 1, borderColor: colors.divider },
  preview: { width: '100%', height: 220 },
  activeItem: { borderColor: colors.accent, borderWidth: 2 },
  itemTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  form: { gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  input: {
    color: colors.ink,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    fontSize: 15,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.error },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  half: { flex: 1, minWidth: 130 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: colors.surface, fontSize: 13, fontWeight: '600' },
});
