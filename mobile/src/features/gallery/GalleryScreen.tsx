import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { FormSheet } from '@/shared/forms/FormSheet';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { EpisodeDetailScreen } from './EpisodeDetailScreen';
import {
  createEmptyEpisodeDraft,
  EpisodeFormFields,
  isEpisodeDraftDirty,
} from './EpisodeFormFields';
import {
  type AttachmentItem,
  decodeAttachmentList,
  decodeEpisode,
  decodeEpisodeList,
  type EpisodeDraft,
  type LesionEpisode,
  occurrenceContextLabel,
  validateEpisodeDraft,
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
  const [activeEpisodeId, setActiveEpisodeId] = useState<number | null>(null);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const [attTick, reloadAttachments] = useReducer((n: number) => n + 1, 0);
  const refreshedOnce = useRef(new Set<number>());

  // Create Episode sheet
  const [createOpen, setCreateOpen] = useState(false);
  const [episodeDraft, setEpisodeDraft] = useState<EpisodeDraft>(createEmptyEpisodeDraft);
  const [sheetSaving, setSheetSaving] = useState(false);
  const [sheetError, setSheetError] = useState('');

  const { offline, guardOffline } = useOfflineGuard();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeEpisodeId !== null || createOpen) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [activeEpisodeId, createOpen, onBack]);

  // Load episodes (A115)
  useEffect(() => {
    let live = true;
    const qEp = client.get('A115', { query: { chronic_record_id: String(recordId) } }, decodeEpisodeList(recordId));
    void (qEp.cached ? qEp.promise : withMinDelay(qEp.promise))
      .then(epList => {
        if (!live) return;
        setEpisodes(epList);
        setError('');
      })
      .catch(err => {
        if (!live) return;
        setError(readError(err, 'album ảnh'));
      });

    return () => {
      live = false;
      qEp.release();
    };
  }, [client, recordId, tick]);

  // Load attachments (A101)
  useEffect(() => {
    let live = true;
    const qAtt = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));
    void qAtt.promise
      .then(attList => {
        if (!live) return;
        setAttachments(attList);
      })
      .catch(() => {
        // Attachments are fetched alongside episodes; photo loading handles signed URL refresh.
      });

    return () => {
      live = false;
      qAtt.release();
    };
  }, [client, recordId, tick, attTick]);

  const refreshSignedUrlsOnce = useCallback(
    (attachmentId: number) => {
      if (offline || refreshedOnce.current.has(attachmentId)) return;
      refreshedOnce.current.add(attachmentId);
      client.invalidate('A101', { query: { record_id: String(recordId) } });
      const q = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));
      void q.promise
        .then(list => setAttachments(list))
        .catch(() => { })
        .finally(() => q.release());
    },
    [client, offline, recordId],
  );

  const handleAttachmentsChanged = useCallback(() => {
    client.invalidate('A101', { query: { record_id: String(recordId) } });
    reloadAttachments();
  }, [client, recordId]);

  const handleEpisodeUpdated = useCallback((updated: LesionEpisode) => {
    setEpisodes(cur => cur?.map(ep => (ep.episodeId === updated.episodeId ? updated : ep)));
  }, []);

  const handleEpisodeDeleted = useCallback((episodeId: number, episodeName: string) => {
    setActiveEpisodeId(null);
    setEpisodes(cur => cur?.filter(ep => ep.episodeId !== episodeId));
    setBanner(`Đã xóa đợt "${episodeName}".`);
  }, []);

  const closeEpisode = useCallback(() => {
    setActiveEpisodeId(null);
  }, []);

  function openCreateEpisodeSheet() {
    if (guardOffline('Cần có kết nối mạng để tạo đợt tổn thương.')) return;
    setEpisodeDraft(createEmptyEpisodeDraft());
    setSheetError('');
    setCreateOpen(true);
  }

  async function saveCreateEpisode() {
    if (sheetSaving) return;
    if (guardOffline('Cần có kết nối mạng để lưu thay đổi.')) return;
    const check = validateEpisodeDraft(episodeDraft, 'create', recordId);
    if (!check.valid) {
      setSheetError(check.error);
      return;
    }
    setSheetSaving(true);
    setSheetError('');
    try {
      const created = await client.write('A103', { body: check.body }, decodeEpisode(recordId));
      client.invalidate('A115');
      setCreateOpen(false);
      setBanner(`Đã tạo đợt "${created.name}".`);
      reload();
    } catch (err) {
      setSheetError(readError(err, 'tạo đợt tổn thương'));
    } finally {
      setSheetSaving(false);
    }
  }

  const activeEpisode =
    activeEpisodeId !== null
      ? (episodes?.find(ep => ep.episodeId === activeEpisodeId) ?? null)
      : null;

  const listFrame = (
    <ScreenFrame
      title={`Album ảnh · #${recordId}`}
      headerRight={
        isPatient ? (
          <IconButton
            icon="plus"
            label="Thêm đợt tổn thương"
            variant="tinted"
            onPress={openCreateEpisodeSheet}
          />
        ) : undefined
      }
      safeInsets={{ bottom: 0 }}
      onBack={onBack}
      onRefresh={() => {
        if (guardOffline('Cần có kết nối mạng để tải lại album ảnh.')) return;
        client.invalidate('A115');
        client.invalidate('A101');
        client.invalidate('A113');
        client.invalidate('A114');
        setEpisodes(undefined);
        setError('');
        setBanner('');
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
      ) : episodes.length === 0 ? (
        <StatusPanel
          state="empty"
          message={
            isPatient
              ? 'Chưa có đợt tổn thương. Hãy nhấn dấu + ở góc trên để tạo đợt đầu tiên.'
              : 'Bệnh nhân chưa có đợt ảnh nào.'
          }
        />
      ) : (
        <View style={styles.episodeList}>
          {episodes.map(ep => (
            <PressableScale
              key={ep.episodeId}
              scaleTo={0.985}
              accessibilityRole="button"
              accessibilityLabel={`Mở đợt tổn thương ${ep.name}`}
              onPress={() => {
                const epCached = client.hasCached('A113', { query: { episode_id: String(ep.episodeId) } });
                if (!epCached && guardOffline('Cần có kết nối mạng để tải dữ liệu đợt tổn thương.')) return;
                haptics.selection();
                setBanner('');
                setActiveEpisodeId(ep.episodeId);
              }}
              style={styles.episodeCard}
            >
              <View style={styles.episodeIconWrap}>
                <Icon name="folder" color={colors.primary} size={20} />
              </View>
              <View style={styles.episodeBody}>
                <TextBlock variant="action" tone="ink" text={ep.name} />
                {!!ep.onsetAt && (
                  <TextBlock variant="caption" tone="inkMuted" text={`Khởi phát: ${formatDateTimeVn(ep.onsetAt)}`} />
                )}
                {!!ep.occurrenceContext && (
                  <TextBlock
                    variant="caption"
                    tone="primary"
                    text={`Hoàn cảnh: ${occurrenceContextLabel(ep.occurrenceContext)}${ep.otherOccurrenceContext ? ` (${ep.otherOccurrenceContext})` : ''}`}
                  />
                )}
                {!!ep.medicationUsedNearOnset && (
                  <TextBlock
                    variant="caption"
                    tone="inkMuted"
                    text={`Thuốc: ${ep.medicationUsedNearOnset}${ep.medicationDurationBeforeOnset ? ` (${ep.medicationDurationBeforeOnset} ${ep.timeUnit === 'hour' ? 'giờ' : 'ngày'})` : ''}`}
                  />
                )}
                {!!ep.details && (
                  <TextBlock variant="caption" tone="inkMuted" text={ep.details} />
                )}
              </View>
              <Icon name="chevron-right" color={colors.inkMuted} size={18} />
            </PressableScale>
          ))}
        </View>
      )}
    </ScreenFrame>
  );

  const base = (
    <FormSheet
      heading="Tạo đợt tổn thương"
      visible={createOpen}
      dirty={isEpisodeDraftDirty(episodeDraft)}
      submitting={sheetSaving}
      onCancel={() => setCreateOpen(false)}
      onSave={() => { void saveCreateEpisode(); }}
      disabledReason={episodeDraft.name.trim().length === 0 ? 'Nhập thông tin không để trống.' : undefined}
      background={listFrame}
    >
      <EpisodeFormFields
        draft={episodeDraft}
        disabled={sheetSaving}
        onChange={setEpisodeDraft}
        onClearError={() => { if (sheetError) setSheetError(''); }}
      />
      {!!sheetError && <TextBlock role="alert" tone="danger" text={sheetError} />}
    </FormSheet>
  );

  const layers: SlideLayer[] = activeEpisode
    ? [
      {
        key: `ep-${recordId}-${activeEpisode.episodeId}`,
        content: (
          <EpisodeDetailScreen
            client={client}
            isPatient={isPatient}
            recordId={recordId}
            episode={activeEpisode}
            attachments={attachments}
            onRefreshSignedUrl={refreshSignedUrlsOnce}
            onAttachmentsChanged={handleAttachmentsChanged}
            onEpisodeUpdated={handleEpisodeUpdated}
            onEpisodeDeleted={handleEpisodeDeleted}
            onBack={closeEpisode}
          />
        ),
      },
    ]
    : [];

  return <SlideStack base={base} layers={layers} onPop={closeEpisode} />;
}

const styles = StyleSheet.create({
  episodeList: {
    gap: space.gap,
  },
  episodeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  episodeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodeBody: {
    flex: 1,
    gap: 4,
  },
});
