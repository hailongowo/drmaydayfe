import * as ImagePicker from 'expo-image-picker';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type HostInstance, Image, StyleSheet, type TextInput, View } from 'react-native';

import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { validateImageAsset } from '@/features/gallery/gallery';
import { createMultipartFile } from '@/platform/media/multipart';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { AvatarViewerModal } from './AvatarViewerModal';
import { decodeAvatarResponse, type Person } from './person';
import { type Scope, usePerson, useUpdatePerson } from './usePerson';

const genders = [{ id: 'Nam', label: 'Nam' }, { id: 'Nu', label: 'Nữ' }];
const missing = 'Chưa cập nhật';
const AVATAR_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function inferAvatarMime(asset: { mimeType?: string | null; uri: string; fileName?: string | null }): string {
  const rawMime = (asset.mimeType ?? '').split(';')[0].trim().toLowerCase();
  if (rawMime === 'image/jpg') return 'image/jpeg';
  if (rawMime) return rawMime;
  const source = (asset.fileName || asset.uri).toLowerCase();
  if (source.includes('.png')) return 'image/png';
  if (source.includes('.webp')) return 'image/webp';
  if (source.includes('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function Profile({
  person,
  open,
  reload,
  onOpenAvatar,
}: {
  person: Person;
  open: () => void;
  reload?: () => void;
  onOpenAvatar: () => void;
}) {
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const canShowAvatar = Boolean(person.avatarUrl && failedAvatarUrl !== person.avatarUrl);
  const gender = genders.find(item => item.id === person.gender)?.label;
  const address = [person.streetAddress, person.wardCommune, person.provinceCity].filter(Boolean).join(', ');
  return <View style={styles.profile}>
    <View style={styles.heroCard}>
      <View style={styles.heroTop}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Xem ảnh đại diện"
          onPress={onOpenAvatar}
          style={styles.avatar}
        >
          {canShowAvatar && person.avatarUrl ? (
            <Image
              source={{ uri: person.avatarUrl, cache: 'reload' }}
              style={styles.avatarImg}
              resizeMode="cover"
              onError={() => setFailedAvatarUrl(person.avatarUrl ?? null)}
            />
          ) : (
            <Icon name="person" color={colors.primary} size={26} />
          )}
        </PressableScale>
        <View style={{ flex: 1 }}>
          <TextBlock role="header" variant="question" text={person.fullName} />
        </View>
        {reload ? (
          <IconButton icon="refresh" label="Tải lại hồ sơ" variant="tinted" onPress={reload} />
        ) : (
          <IconButton icon="edit" label="Sửa thông tin cá nhân" variant="tinted" onPress={open} />
        )}
      </View>
      <View style={styles.metaGrid}>
        <View style={styles.metaChip}>
          <Icon name="calendar" color={colors.primary} size={16} />
          <TextBlock variant="caption" text={'Năm sinh: ' + (person.birthYear ?? missing)} />
        </View>
        <View style={styles.metaChip}>
          <Icon name="person" color={colors.primary} size={16} />
          <TextBlock variant="caption" text={'Giới tính: ' + (gender ?? missing)} />
        </View>
      </View>
    </View>
    <View style={styles.infoCard}>
      <View style={styles.infoRow}>
        <Icon name="phone" color={colors.primary} size={20} />
        <View style={{ flex: 1, gap: space.gap }}>
          <TextBlock variant="caption" tone="primary" text="Số điện thoại" />
          <TextBlock variant="action" text={person.phoneNumber} />
        </View>
      </View>
      <View style={styles.infoDivider} />
      <View style={styles.infoRow}>
        <Icon name="map-pin" color={colors.primary} size={20} />
        <View style={{ flex: 1, gap: space.gap }}>
          <TextBlock variant="caption" tone="primary" text="Địa chỉ" />
          <TextBlock text={address || missing} />
        </View>
      </View>
    </View>
  </View>;
}

function Editor({ form, year }: { form: ReturnType<typeof useUpdatePerson>; year?: number | null }) {
  const name = useRef<ComponentRef<typeof TextInput>>(null);
  const phone = useRef<ComponentRef<typeof TextInput>>(null);
  const province = useRef<ComponentRef<typeof TextInput>>(null);
  const ward = useRef<ComponentRef<typeof TextInput>>(null);
  const street = useRef<ComponentRef<typeof TextInput>>(null);
  const alert = useRef<HostInstance>(null);
  const { draft, errors, saving, edit } = form;
  const firstError = form.message && Object.keys(errors)[0];
  useEffect(() => {
    if (!firstError) return;
    const inputs = new Map([['fullName', name], ['phoneNumber', phone], ['provinceCity', province],
    ['wardCommune', ward], ['streetAddress', street]]);
    const input = inputs.get(firstError)?.current;
    if (input) input.focus();
    else if (alert.current) AccessibilityInfo.sendAccessibilityEvent(alert.current, 'focus');
  }, [firstError]);
  if (!draft) return null;
  return <>
    <Field ref={name} label="Họ và tên" required icon="person" value={draft.fullName} error={errors.fullName} disabled={saving}
      autoCapitalize="words" onChange={v => edit('fullName', v)} returnKeyType="next" onSubmitEditing={() => phone.current?.focus()} />
    <Field ref={phone} label="Số điện thoại" required icon="phone" value={draft.phoneNumber} error={errors.phoneNumber} disabled={saving}
      keyboardType="number-pad" onChange={v => edit('phoneNumber', v)} />
    <ChoiceGroup label="Giới tính" mode="single" layout="row" items={genders} disabled={saving}
      value={draft.gender} error={errors.gender} onChange={v => edit('gender', v)} />
    <View style={styles.detail}>
      <TextBlock variant="caption" text={'Năm sinh: ' + (year ?? missing) + '. Chỉ chọn ngày đầy đủ nếu muốn thay đổi.'} />
      <DateField label="Ngày sinh mới" mode="date" value={draft.birthDate || null} maximumDate={new Date()}
        disabled={saving} error={errors.birthDate} onChange={v => edit('birthDate', v)} />
      {!!draft.birthDate && <ActionButton variant="text" icon="trash" label="Giữ nguyên ngày sinh" disabled={saving} onPress={() => edit('birthDate', '')} />}
    </View>
    <View style={styles.twoCol}>
      <View style={styles.col}>
        <Field ref={province} label="Tỉnh, thành phố" value={draft.provinceCity} error={errors.provinceCity} disabled={saving}
          onChange={v => edit('provinceCity', v)} returnKeyType="next" onSubmitEditing={() => ward.current?.focus()} />
      </View>
      <View style={styles.col}>
        <Field ref={ward} label="Phường, xã" value={draft.wardCommune} error={errors.wardCommune} disabled={saving}
          onChange={v => edit('wardCommune', v)} returnKeyType="next" onSubmitEditing={() => street.current?.focus()} />
      </View>
    </View>
    <Field ref={street} label="Số nhà, đường, thôn" icon="map-pin" value={draft.streetAddress} error={errors.streetAddress}
      disabled={saving} multiline onChange={v => edit('streetAddress', v)} />
    {form.message && <TextBlock ref={alert} role="alert" text={form.message} tone="danger" />}
  </>;
}

export function PersonScreen({ logout, extraSections, onOpenPassword, onRefreshExtra, savedAt, ...scope }: Scope & {
  logout: ReactNode;
  extraSections?: ReactNode;
  onOpenPassword?: () => void;
  onRefreshExtra?: () => void;
  savedAt?: string;
}) {
  const { person, error, notice, refresh, blocked, offlineFallback } = usePerson(scope);
  const form = useUpdatePerson(scope, person, refresh);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<{ state: 'success' | 'error'; message: string } | null>(null);
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false);
  const [confirmDeleteAvatar, setConfirmDeleteAvatar] = useState(false);
  const deleteTriggerRef = useRef<HostInstance>(null);

  const { offline, guardOffline } = useOfflineGuard();
  const disabledReason = form.dirty && !form.valid ? 'Kiểm tra các trường đã sửa.' : undefined;

  async function pickAndUploadAvatar(source: 'library' | 'camera' = 'library') {
    if (avatarBusy) return;
    if (offline) {
      setAvatarViewerOpen(false);
      guardOffline('Cần có kết nối mạng để thay đổi ảnh đại diện.', { afterModalClose: true });
      return;
    }
    setAvatarNotice(null);
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setAvatarNotice({
        state: 'error',
        message:
          source === 'camera'
            ? 'Cần cấp quyền máy ảnh để chụp ảnh đại diện.'
            : 'Cần cấp quyền thư viện ảnh để đổi ảnh đại diện.',
      });
      return;
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        })
        : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const normalizedMime = inferAvatarMime(asset);
    const ext = AVATAR_MIME_TO_EXT[normalizedMime];
    if (!ext) {
      setAvatarNotice({ state: 'error', message: 'Định dạng ảnh chưa được hỗ trợ (chỉ hỗ trợ JPG, PNG, WEBP, GIF).' });
      return;
    }
    const check = validateImageAsset({ mimeType: normalizedMime, fileSize: asset.fileSize && asset.fileSize > 0 ? asset.fileSize : undefined });
    if (!check.valid) {
      setAvatarNotice({ state: 'error', message: check.error });
      return;
    }

    setAvatarBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', createMultipartFile({
        uri: asset.uri,
        name: `avatar_${Date.now()}.${ext}`,
        type: normalizedMime,
      }));
      await scope.client.write('AV01', { body: formData }, decodeAvatarResponse);
      scope.client.invalidate('A12');
      setAvatarViewerOpen(false);
      setAvatarNotice({ state: 'success', message: 'Đã cập nhật ảnh đại diện.' });
      refresh();
    } catch (err) {
      let msg = 'Không tải lên được ảnh đại diện.';
      if (err instanceof RequestError) {
        if (err.status === 413 || err.code === '1009') {
          msg = 'Ảnh quá lớn (tối đa 5 MB).';
        } else if (err.status === 415 || err.code === '1010') {
          msg = 'Định dạng ảnh chưa được hỗ trợ (chỉ hỗ trợ JPG, PNG, WEBP, GIF).';
        } else if (err.kind === 'timeout') {
          msg = 'Tải ảnh lên quá thời gian chờ. Vui lòng thử lại.';
        } else if (err.kind === 'network') {
          msg = 'Không thể kết nối máy chủ khi tải ảnh đại diện. Hãy kiểm tra mạng và thử lại.';
        } else if (err.kind === 'session' || err.status === 401) {
          msg = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
        } else if (err.kind === 'malformed') {
          msg = 'Phản hồi máy chủ không hợp lệ khi cập nhật ảnh đại diện.';
        } else if (err.code || err.status) {
          msg = `Không tải lên được ảnh đại diện (mã ${err.code ?? err.status}).`;
        }
      }
      setAvatarNotice({ state: 'error', message: msg });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (avatarBusy) return;
    setConfirmDeleteAvatar(false);
    if (guardOffline('Cần có kết nối mạng để xóa ảnh đại diện.', { afterModalClose: true })) return;
    setAvatarBusy(true);
    setAvatarNotice(null);
    try {
      await scope.client.write('AV02', {}, () => undefined);
      scope.client.invalidate('A12');
      setAvatarViewerOpen(false);
      setAvatarNotice({ state: 'success', message: 'Đã xóa ảnh đại diện.' });
      refresh();
    } catch {
      setAvatarNotice({ state: 'error', message: 'Không xóa được ảnh đại diện.' });
    } finally {
      setAvatarBusy(false);
    }
  }

  const handleRefresh = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại hồ sơ.')) return;
    refresh();
    onRefreshExtra?.();
  };

  const handleReloadProfile = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại hồ sơ.')) return;
    refresh();
  };

  const handleOpenEdit = () => {
    if (guardOffline('Cần có kết nối mạng để chỉnh sửa thông tin cá nhân.')) return;
    form.open();
  };

  const handleSave = () => {
    if (guardOffline('Cần có kết nối mạng để lưu thông tin cá nhân.')) return;
    void form.save();
  };

  return <>
    <FormSheet heading="Sửa thông tin cá nhân" visible={!!form.draft} dirty={form.dirty}
      onCancel={form.cancel} submitting={!!form.saving} onSave={handleSave} disabledReason={disabledReason}
      background={<ScreenFrame title="Hồ sơ của tôi" overlay="none" safeInsets={{ bottom: 0 }} onRefresh={handleRefresh} refreshing={!person && !error}>
        {offlineFallback && savedAt && (
          <StatusPanel state="saved" updatedAt={savedAt} message="Đang xem bản lưu ngoại tuyến (chỉ đọc)." />
        )}
        {avatarNotice && <StatusPanel state={avatarNotice.state} message={avatarNotice.message} />}
        {notice && <StatusPanel state={notice.state} message={notice.message} />}
        {person ? (
          <Profile
            person={person}
            open={handleOpenEdit}
            reload={offlineFallback || notice?.state === 'error' ? handleReloadProfile : undefined}
            onOpenAvatar={() => setAvatarViewerOpen(true)}
          />
        ) : error ? (
          <StatusPanel state="error" message={error} retry={blocked ? undefined : handleReloadProfile} />
        ) : (
          <StatusPanel state="loading" message="Đang tải hồ sơ…" />
        )}
        {extraSections}
        <View style={styles.logout}>
          {onOpenPassword && (
            <ActionButton
              variant="secondary"
              icon="key"
              label="Đổi mật khẩu"
              onPress={() => {
                if (guardOffline('Cần có kết nối mạng để đổi mật khẩu.')) return;
                onOpenPassword();
              }}
            />
          )}
          {logout}
        </View>
      </ScreenFrame>}>
      <Editor form={form} year={person?.birthYear} />
    </FormSheet>
    <AvatarViewerModal
      visible={avatarViewerOpen && Boolean(person)}
      avatarUrl={person?.avatarUrl}
      readOnly={Boolean(offlineFallback || notice?.state === 'error')}
      offline={offline}
      busy={avatarBusy}
      errorMessage={avatarNotice?.state === 'error' ? avatarNotice.message : undefined}
      onClose={() => {
        setAvatarNotice(null);
        setAvatarViewerOpen(false);
      }}
      onChangeAvatar={() => { void pickAndUploadAvatar('library'); }}
      onTakeAvatarPhoto={() => { void pickAndUploadAvatar('camera'); }}
      onDeleteAvatar={() => {
        // Close viewer modal first so iOS never stacks two <Modal> instances simultaneously.
        setAvatarViewerOpen(false);
        if (guardOffline('Cần có kết nối mạng để xóa ảnh đại diện.', { afterModalClose: true })) return;
        setTimeout(() => setConfirmDeleteAvatar(true), 120);
      }}
    />
    <ConfirmDialog
      visible={confirmDeleteAvatar}
      summary="Xóa ảnh đại diện?"
      detail="Ảnh đại diện sẽ trở về biểu tượng mặc định."
      confirmLabel="Xóa ảnh"
      danger
      busy={avatarBusy}
      trigger={deleteTriggerRef}
      confirm={() => { void removeAvatar(); }}
      cancel={() => setConfirmDeleteAvatar(false)}
    />
  </>;
}

const styles = StyleSheet.create({
  profile: { gap: space.padding },
  heroCard: {
    padding: space.padding, borderRadius: radius.card, backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.divider, gap: space.padding,
    ...shadows.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.padding },
  avatar: {
    width: 56, height: 56, borderRadius: radius.pill, backgroundColor: colors.selected,
    borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: 52, height: 52, borderRadius: radius.pill,
  },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  metaChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  infoCard: {
    padding: space.padding, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider, backgroundColor: colors.surface, gap: space.padding,
    ...shadows.card,
  },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.padding },
  infoDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },
  twoCol: { flexDirection: 'row', gap: space.gap },
  col: { flex: 1 },
  detail: { gap: space.gap },
  logout: { marginTop: space.gap, paddingTop: space.padding, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.divider, gap: 12 },
});
