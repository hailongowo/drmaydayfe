import { type ComponentRef, type ReactNode, useRef } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { SelectField } from '@/shared/forms/SelectField';
import { formatDateVn } from '@/shared/utils/dates';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { OCCUPATIONS, occupationLabel, type PatientProfile } from './patient';
import { type PatientScope, usePatient, useUpdatePatient } from './usePatient';

const missing = 'Chưa cập nhật';

function PatientSummary({ profile }: { profile: PatientProfile }) {
  return (
    <View style={styles.body}>
      <View style={styles.grid}>
        <View style={styles.tile}>
          <TextBlock variant="caption" tone="primary" text="Nghề nghiệp" />
          <TextBlock text={profile.occupation ? occupationLabel(profile.occupation) : missing} />
        </View>
        <View style={styles.tile}>
          <TextBlock variant="caption" tone="primary" text="Dân tộc" />
          <TextBlock text={profile.ethnicity || missing} />
        </View>
        <View style={[styles.tile, styles.tileFull]}>
          <TextBlock variant="caption" tone="primary" text="Số thẻ BHYT" />
          <TextBlock tabular text={profile.healthInsuranceNumber || missing} />
        </View>
        <View style={[styles.tile, styles.tileFull]}>
          <TextBlock variant="caption" tone="primary" text="Hạn thẻ BHYT" />
          <TextBlock
            tabular
            text={
              profile.healthInsuranceValidUntil
                ? formatDateVn(profile.healthInsuranceValidUntil)
                : missing
            }
          />
        </View>
      </View>
      <View style={styles.contactCard}>
        <View style={styles.contactRow}>
          <Icon name="phone" color={colors.primary} size={18} />
          <View style={{ flex: 1, gap: space.gap }}>
            <TextBlock variant="caption" tone="primary" text="Liên hệ khẩn cấp" />
            <TextBlock text={profile.emergencyContactNameAndAddress || missing} />
            {!!profile.emergencyContactPhoneNumber && (
              <TextBlock variant="action" text={profile.emergencyContactPhoneNumber} />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

export function PatientSection(
  props: PatientScope & {
    readOnly?: boolean;
    renderBackground?: (card: ReactNode, refreshPatient: () => void) => ReactNode;
  },
) {
  const { profile, error, notice, refresh, blocked, offlineFallback } = usePatient(props);
  const form = useUpdatePatient(props, profile, refresh);
  const { guardOffline } = useOfflineGuard();
  const readOnly = props.readOnly || offlineFallback;

  const ethnicityRef = useRef<ComponentRef<typeof TextInput>>(null);
  const insuranceRef = useRef<ComponentRef<typeof TextInput>>(null);
  const contactNameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const contactPhoneRef = useRef<ComponentRef<typeof TextInput>>(null);

  const disabledReason = form.dirty && !form.valid
    ? 'Kiểm tra các trường đã sửa.'
    : undefined;

  const handleRefresh = () => {
    if (guardOffline('Cần có kết nối mạng để tải lại thông tin hành chính.')) return;
    refresh();
  };

  const handleOpenEdit = () => {
    if (guardOffline('Cần có kết nối mạng để chỉnh sửa thông tin hành chính.')) return;
    form.open();
  };

  const handleSave = () => {
    if (guardOffline('Cần có kết nối mạng để lưu thông tin hành chính.')) return;
    void form.save();
  };

  const card = (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitle}>
          <Icon name="clipboard" color={colors.primary} size={20} />
          <TextBlock role="header" variant="action" tone="primary" text="Hành chính & bảo hiểm" />
        </View>
        {profile && !readOnly &&
          (notice?.state === 'error' ? (
            <IconButton icon="refresh" label="Tải lại thông tin hành chính" variant="tinted" onPress={handleRefresh} />
          ) : (
            <IconButton icon="edit" label="Sửa thông tin hành chính" variant="tinted" onPress={handleOpenEdit} />
          ))}
      </View>
      {notice && <StatusPanel state={notice.state} message={notice.message} />}
      {profile ? (
        <PatientSummary profile={profile} />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={blocked ? undefined : handleRefresh} />
      ) : (
        <StatusPanel state="loading" message="Đang tải thông tin hành chính…" />
      )}
    </View>
  );

  const sheet = (
    <FormSheet
      heading="Sửa thông tin hành chính"
      visible={!!form.draft}
      dirty={form.dirty}
      submitting={!!form.saving}
      onCancel={form.cancel}
      onSave={handleSave}
      disabledReason={disabledReason}
      background={props.renderBackground ? props.renderBackground(card, () => refresh()) : card}
    >
      {form.draft && (
        <>
          <SelectField
            label="Nghề nghiệp"
            placeholder="Chọn nghề nghiệp"
            searchable
            items={[...OCCUPATIONS]}
            value={form.draft.occupation}
            error={form.errors.occupation}
            disabled={form.saving}
            onChange={v => form.edit('occupation', v)}
          />
          <Field
            ref={ethnicityRef}
            label="Dân tộc"
            value={form.draft.ethnicity}
            error={form.errors.ethnicity}
            disabled={form.saving}
            returnKeyType="next"
            onChange={v => form.edit('ethnicity', v)}
            onSubmitEditing={() => insuranceRef.current?.focus()}
          />
          <Field
            ref={insuranceRef}
            label="Số thẻ BHYT"
            value={form.draft.healthInsuranceNumber}
            error={form.errors.healthInsuranceNumber}
            disabled={form.saving}
            autoCapitalize="characters"
            returnKeyType="next"
            onChange={v => form.edit('healthInsuranceNumber', v)}
            onSubmitEditing={() => contactNameRef.current?.focus()}
          />
          <View style={styles.row}>
            <DateField
              label="Hạn thẻ BHYT"
              mode="date"
              value={form.draft.healthInsuranceValidUntil || null}
              disabled={form.saving}
              error={form.errors.healthInsuranceValidUntil}
              onChange={v => form.edit('healthInsuranceValidUntil', v)}
            />
            {!!form.draft.healthInsuranceValidUntil && !profile?.healthInsuranceValidUntil && (
              <ActionButton
                variant="text"
                label="Xóa ngày hết hạn"
                disabled={form.saving}
                onPress={() => form.edit('healthInsuranceValidUntil', '')}
              />
            )}
          </View>
          <Field
            ref={contactNameRef}
            label="Người liên hệ khẩn cấp và địa chỉ"
            value={form.draft.emergencyContactNameAndAddress}
            error={form.errors.emergencyContactNameAndAddress}
            disabled={form.saving}
            multiline
            onChange={v => form.edit('emergencyContactNameAndAddress', v)}
          />
          <Field
            ref={contactPhoneRef}
            label="Số điện thoại khẩn cấp"
            value={form.draft.emergencyContactPhoneNumber}
            error={form.errors.emergencyContactPhoneNumber}
            disabled={form.saving}
            keyboardType="number-pad"
            onChange={v => form.edit('emergencyContactPhoneNumber', v)}
          />
          {!!form.message && <TextBlock role="alert" tone="danger" text={form.message} />}
        </>
      )}
    </FormSheet>
  );

  return sheet;
}

const styles = StyleSheet.create({
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flex: 1,
  },
  body: {
    gap: space.padding,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  tile: {
    flex: 1,
    minWidth: '46%',
    padding: 12,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceMuted,
    gap: 4,
  },
  tileFull: {
    minWidth: '100%',
  },
  contactCard: {
    padding: 12,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.padding,
  },
  row: {
    gap: space.gap,
  },
});
