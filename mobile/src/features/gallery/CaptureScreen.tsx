import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import { createMultipartFile } from '@/platform/media/multipart';
import { type PickedImage, pickFromCamera, pickFromLibrary } from '@/platform/media/picker';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { toOffsetIso } from '@/shared/utils/dates';

import {
  decodeAttachment,
  decodeLesionPhoto,
  decodeLesionPhotoList,
  validateImageAsset,
} from './gallery';

type Props = {
  client: ReturnType<typeof createClient>;
  recordId: number;
  episodeId: number;
  locationId: number;
  locationLabel: string;
  onBack: () => void;
  onSaved: () => void;
};

type StepStatus = 'idle' | 'uploading' | 'uploaded_needs_link' | 'linking' | 'uncertain_upload';

export function CaptureScreen({
  client,
  recordId,
  episodeId,
  locationId,
  locationLabel,
  onBack,
  onSaved,
}: Props) {
  const [asset, setAsset] = useState<PickedImage | null>(null);
  const [capturedAt, setCapturedAt] = useState(toOffsetIso());
  const [stage, setStage] = useState('');
  const [itchNrs, setItchNrs] = useState('');
  const [painNrs, setPainNrs] = useState('');
  const [burningNrs, setBurningNrs] = useState('');
  const [step, setStep] = useState<StepStatus>('idle');
  const [uploadedAttachmentId, setUploadedAttachmentId] = useState<number | null>(null);
  const [error, setError] = useState('');

  function parseOptionalNrs(raw: string, label: string): { value?: number; error?: string } {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    if (!/^\d+$/.test(trimmed)) return { error: `${label} phải là số nguyên từ 0 đến 10.` };
    const num = Number(trimmed);
    if (num < 0 || num > 10) return { error: `${label} phải nằm trong khoảng 0–10.` };
    return { value: num };
  }

  const locked = useRef(false);
  const live = useRef(false);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  const busy = step === 'uploading' || step === 'linking';

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onBack();
      return true;
    });
    return () => sub.remove();
  }, [busy, onBack]);

  async function handlePick(source: 'camera' | 'library') {
    if (busy) return;
    setError('');
    const result = source === 'camera' ? await pickFromCamera() : await pickFromLibrary();
    if (!live.current) return;
    if (result.status === 'denied') {
      setError(result.message);
      return;
    }
    if (result.status === 'cancelled') return;

    const check = validateImageAsset(result.asset);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setAsset(result.asset);
    setUploadedAttachmentId(null);
    setStep('idle');
  }

  async function linkAttachment(attachmentId: number) {
    setStep('linking');
    setError('');
    try {
      // Check A114 before retrying A105 to avoid duplicate link
      const existingQ = client.get(
        'A114',
        { query: { location_id: String(locationId), episode_id: String(episodeId) } },
        decodeLesionPhotoList(locationId),
      );
      try {
        const currentPhotos = await existingQ.promise;
        if (currentPhotos.some(p => p.attachmentId === attachmentId)) {
          client.invalidate('A114');
          client.invalidate('A101');
          onSaved();
          return;
        }
      } finally {
        existingQ.release();
      }

      const itch = parseOptionalNrs(itchNrs, 'Mức độ ngứa');
      const pain = parseOptionalNrs(painNrs, 'Mức độ đau');
      const burning = parseOptionalNrs(burningNrs, 'Mức độ bỏng rát');
      const nrsErr = itch.error ?? pain.error ?? burning.error;
      if (nrsErr) {
        setStep('uploaded_needs_link');
        setError(nrsErr);
        return;
      }

      await client.write(
        'A105',
        {
          body: {
            attachment_id: String(attachmentId),
            episode_id: String(episodeId),
            location_id: String(locationId),
            captured_at: capturedAt || toOffsetIso(),
            ...(stage.trim() ? { progression_stage: stage.trim() } : {}),
            ...(itch.value !== undefined ? { diem_ngua_nrs: itch.value } : {}),
            ...(pain.value !== undefined ? { diem_dau_nrs: pain.value } : {}),
            ...(burning.value !== undefined ? { diem_bong_rat_nrs: burning.value } : {}),
          },
        },
        decodeLesionPhoto(locationId),
      );
      if (!live.current) return;
      client.invalidate('A114');
      client.invalidate('A101');
      onSaved();
    } catch (err) {
      if (!live.current) return;
      setStep('uploaded_needs_link');
      setError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Tệp đã tải lên thành công nhưng gắn vào vị trí bị gián đoạn. Bạn có thể thử gắn lại mà không cần tải lại tệp.'
          : 'Tệp đã tải lên nhưng chưa gắn được vào vị trí tổn thương. Vui lòng thử lại bước gắn ảnh.',
      );
    }
  }

  async function startUploadAndLink() {
    if (locked.current || busy || offline) return;
    if (uploadedAttachmentId !== null) {
      locked.current = true;
      try {
        await linkAttachment(uploadedAttachmentId);
      } finally {
        locked.current = false;
      }
      return;
    }

    if (!asset) {
      setError('Vui lòng chụp hoặc chọn ảnh trước khi tải lên.');
      return;
    }

    const itch = parseOptionalNrs(itchNrs, 'Mức độ ngứa');
    const pain = parseOptionalNrs(painNrs, 'Mức độ đau');
    const burning = parseOptionalNrs(burningNrs, 'Mức độ bỏng rát');
    const nrsErr = itch.error ?? pain.error ?? burning.error;
    if (nrsErr) {
      setError(nrsErr);
      return;
    }

    locked.current = true;
    setStep('uploading');
    setError('');

    try {
      const form = new FormData();
      form.append('file', createMultipartFile({
        uri: asset.uri,
        name: asset.fileName,
        type: asset.mimeType,
      }));
      form.append('record_id', String(recordId));
      form.append('purpose_category', 'LESION_PHOTO');

      const uploaded = await client.write('A99', { body: form }, decodeAttachment(recordId));
      if (!live.current) return;
      setUploadedAttachmentId(uploaded.attachmentId);
      client.invalidate('A101');
      await linkAttachment(uploaded.attachmentId);
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.code === '1009' || err.status === 413)) {
        setStep('idle');
        setError('Ảnh vượt quá dung lượng tối đa 5 MB. Vui lòng chọn ảnh khác.');
      } else if (err instanceof RequestError && (err.code === '1010' || err.status === 415)) {
        setStep('idle');
        setError('Định dạng ảnh không được hỗ trợ. Vui lòng chọn ảnh khác.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setStep('uncertain_upload');
        setError('Mất phản hồi khi tải ảnh lên. Vui lòng quay lại album để đối chiếu trước khi gửi lại.');
      } else {
        setStep('idle');
        setError('Không thể tải ảnh lên. Vui lòng thử lại.');
      }
    } finally {
      locked.current = false;
    }
  }

  return (
    <ScreenFrame
      title="Thêm ảnh tổn thương"
      safeInsets={{ bottom: 0 }}
      onBack={busy ? undefined : onBack}
      footer={
        <ActionButton
          icon="save"
          label={uploadedAttachmentId !== null ? 'Thử gắn lại ảnh đã tải' : 'Tải lên và gắn ảnh'}
          busyLabel={step === 'uploading' ? 'Đang tải ảnh lên…' : 'Đang lưu ảnh vào vị trí…'}
          busy={busy}
          disabled={offline || (!asset && uploadedAttachmentId === null) || step === 'uncertain_upload'}
          disabledReason={
            offline
              ? 'Kết nối mạng để tải ảnh.'
              : step === 'uncertain_upload'
                ? 'Hãy quay lại album để đối chiếu trước khi tải lại.'
                : !asset
                  ? 'Chọn hoặc chụp một ảnh trước.'
                  : undefined
          }
          onPress={() => { void startUploadAndLink(); }}
        />
      }
    >
      <TextBlock
        variant="caption"
        tone="primary"
        text={`Vị trí: ${locationLabel} · Hồ sơ #${recordId}`}
      />
      <TextBlock
        variant="caption"
        text="Ảnh chụp giúp bác sĩ theo dõi tiến triển tổn thương da. Bạn có thể chụp mới hoặc chọn ảnh có sẵn (tối đa 5 MB)."
      />

      <View style={styles.pickRow}>
        <View style={{ flex: 1 }}>
          <ActionButton
            variant="secondary"
            icon="camera"
            label="Chụp ảnh"
            disabled={busy || uploadedAttachmentId !== null}
            onPress={() => { void handlePick('camera'); }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <ActionButton
            variant="secondary"
            icon="image"
            label="Thư viện"
            disabled={busy || uploadedAttachmentId !== null}
            onPress={() => { void handlePick('library'); }}
          />
        </View>
      </View>

      {asset && (
        <View style={styles.previewBox}>
          <Image source={{ uri: asset.uri }} style={styles.preview} resizeMode="contain" />
          <TextBlock
            variant="caption"
            text={`${asset.fileName}${asset.fileSize ? ` · ${(asset.fileSize / 1024).toFixed(0)} KB` : ''}`}
          />
        </View>
      )}

      {step === 'uploading' && <StatusPanel state="loading" skeleton="inline" message="Đang tải ảnh lên…" />}
      {step === 'linking' && <StatusPanel state="loading" skeleton="inline" message="Đang lưu ảnh vào vị trí tổn thương…" />}
      {step === 'uploaded_needs_link' && (
        <StatusPanel
          state="error"
          message="Ảnh đã được tải lên nhưng chưa gắn xong vào vị trí tổn thương. Hãy bấm thử gắn lại."
        />
      )}

      <DateField
        label="Thời điểm chụp"
        required
        mode="datetime"
        value={capturedAt}
        disabled={busy}
        onChange={setCapturedAt}
      />
      <ChoiceGroup
        label="Giai đoạn tiến triển (tùy chọn)"
        mode="single"
        layout="grid"
        items={[
          { id: '', label: 'Không chọn' },
          { id: 'start', label: 'Khởi phát' },
          { id: 'peak', label: 'Đỉnh điểm' },
          { id: 'normal', label: 'Bình thường' },
        ]}
        value={stage}
        disabled={busy}
        onChange={setStage}
      />

      <View style={styles.nrsCard}>
        <TextBlock variant="action" tone="primary" text="Điểm triệu chứng tại vùng chụp (0–10, tùy chọn)" />
        <View style={styles.nrsRow}>
          <View style={{ flex: 1 }}>
            <Field
              label="Ngứa (0–10)"
              keyboardType="number-pad"
              value={itchNrs}
              disabled={busy}
              onChange={v => {
                setItchNrs(v);
                if (error) setError('');
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Đau (0–10)"
              keyboardType="number-pad"
              value={painNrs}
              disabled={busy}
              onChange={v => {
                setPainNrs(v);
                if (error) setError('');
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Bỏng rát (0–10)"
              keyboardType="number-pad"
              value={burningNrs}
              disabled={busy}
              onChange={v => {
                setBurningNrs(v);
                if (error) setError('');
              }}
            />
          </View>
        </View>
      </View>

      {!!error && <TextBlock role="alert" tone="danger" text={error} />}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  pickRow: {
    flexDirection: 'row',
    gap: space.gap,
  },
  previewBox: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: space.gap,
    alignItems: 'center',
  },
  preview: {
    width: '100%',
    height: 240,
    backgroundColor: colors.surface,
  },
  nrsCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  nrsRow: {
    flexDirection: 'row',
    gap: space.gap,
  },
});
