import { useNetworkState } from 'expo-network';
import { type ComponentRef, type ReactNode, useEffect, useRef } from 'react';
import { AccessibilityInfo, type HostInstance, StyleSheet, type TextInput, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import type { Person } from './person';
import { type Scope, usePerson, useUpdatePerson } from './usePerson';

const genders = [{ id: 'Nam', label: 'Nam' }, { id: 'Nu', label: 'Nữ' }];
const missing = 'Chưa cập nhật';

function Profile({ person, open, reload }: { person: Person; open: () => void; reload?: () => void }) {
  const gender = genders.find(item => item.id === person.gender)?.label;
  const address = [person.streetAddress, person.wardCommune, person.provinceCity].filter(Boolean).join(', ');
  return <View style={styles.profile}>
    <View style={styles.heroCard}>
      <View style={styles.heroTop}>
        <View style={styles.avatar}>
          <Icon name="person" color={colors.primary} size={26} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <TextBlock role="header" variant="question" text={person.fullName} />
        </View>
        {reload ? (
          <IconButton icon="refresh" label="Tải lại hồ sơ" variant="outlined" onPress={reload} />
        ) : (
          <IconButton icon="edit" label="Sửa thông tin cá nhân" variant="outlined" onPress={open} />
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
        <View style={{ flex: 1, gap: 2 }}>
          <TextBlock variant="caption" tone="primary" text="Số điện thoại" />
          <TextBlock variant="action" text={person.phoneNumber} />
        </View>
      </View>
      <View style={styles.infoDivider} />
      <View style={styles.infoRow}>
        <Icon name="map-pin" color={colors.primary} size={20} />
        <View style={{ flex: 1, gap: 2 }}>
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
      keyboardType="phone-pad" onChange={v => edit('phoneNumber', v)} />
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

export function PersonScreen({ logout, extraSections, onOpenPassword, savedAt, ...scope }: Scope & {
  logout: ReactNode;
  extraSections?: ReactNode;
  onOpenPassword?: () => void;
  savedAt?: string;
}) {
  const { person, error, notice, refresh, blocked, offlineFallback } = usePerson(scope);
  const form = useUpdatePerson(scope, person, refresh);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  const disabledReason = offline ? 'Kết nối mạng để lưu.' : form.dirty && !form.valid ?
    'Kiểm tra các trường đã sửa.' : undefined;

  return <FormSheet heading="Sửa thông tin cá nhân" visible={!!form.draft} dirty={form.dirty}
    onCancel={form.cancel} submitting={!!form.saving} onSave={form.save} disabledReason={disabledReason}
    background={<ScreenFrame overlay="calm" safeInsets={{ top: 0, bottom: 0 }}>
      <View style={styles.pageHeader}>
        <Icon name="person" color={colors.primary} size={22} />
        <TextBlock role="header" variant="action" tone="primary" text="Hồ sơ của tôi" />
      </View>
      {offlineFallback && savedAt && (
        <StatusPanel state="saved" updatedAt={savedAt} message="Đang xem bản lưu ngoại tuyến (chỉ đọc)." />
      )}
      {notice && <StatusPanel state={notice.state} message={notice.message} />}
      {person ? <Profile person={person} open={form.open} reload={offlineFallback || notice?.state === 'error' ? () => refresh() : undefined} /> : error ?
        <StatusPanel state="error" message={error} retry={blocked ? undefined : () => refresh()} /> :
        <StatusPanel state="loading" message="Đang tải hồ sơ…" />}
      {extraSections}
      <View style={styles.logout}>
        {onOpenPassword && <ActionButton variant="secondary" icon="key" label="Đổi mật khẩu" onPress={onOpenPassword} />}
        {logout}
      </View>
    </ScreenFrame>}>
    <Editor form={form} year={person?.birthYear} />
  </FormSheet>;
}

const styles = StyleSheet.create({
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  profile: { gap: space.padding },
  heroCard: {
    padding: space.padding, borderRadius: radius.card, backgroundColor: colors.selected,
    borderLeftWidth: 4, borderLeftColor: colors.primary, gap: space.md,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.surface,
    borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  metaChip: {
    flexDirection: 'row', alignItems: 'center', gap: space.xs,
    paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider,
  },
  infoCard: {
    padding: space.padding, borderRadius: radius.card, borderWidth: 1,
    borderColor: colors.divider, backgroundColor: colors.surface, gap: space.md,
  },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  infoDivider: { height: 1, backgroundColor: colors.divider },
  twoCol: { flexDirection: 'row', gap: space.gap },
  col: { flex: 1 },
  detail: { gap: space.gap },
  logout: { marginTop: space.gap, paddingTop: space.padding, borderTopWidth: 1, borderColor: colors.divider, gap: space.md },
});
