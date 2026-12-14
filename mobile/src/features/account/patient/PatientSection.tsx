import { useNetworkState } from 'expo-network';
import { type ComponentRef, type ReactNode, useRef } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { colors, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { formatDateVn } from '@/shared/utils/dates';
import { ActionButton } from '@/shared/ui/ActionButton';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { OCCUPATIONS, occupationLabel, type PatientProfile } from './patient';
import { type PatientScope, usePatient, useUpdatePatient } from './usePatient';

const missing = 'Chưa cập nhật';

function PatientSummary({
  profile,
  onEdit,
  onReload,
  readOnly,
}: {
  profile: PatientProfile;
  onEdit: () => void;
  onReload?: () => void;
  readOnly?: boolean;
}) {
  return (
    <View style={styles.body}>
      <View style={styles.row}>
        <TextBlock variant="caption" tone="primary" text="Nghề nghiệp" />
        <TextBlock text={profile.occupation ? occupationLabel(profile.occupation) : missing} />
      </View>
      <View style={styles.row}>
        <TextBlock variant="caption" tone="primary" text="Dân tộc" />
        <TextBlock text={profile.ethnicity || missing} />
      </View>
      <View style={styles.row}>
        <TextBlock variant="caption" tone="primary" text="Số thẻ BHYT" />
        <TextBlock text={profile.healthInsuranceNumber || missing} />
      </View>
      <View style={styles.row}>
        <TextBlock variant="caption" tone="primary" text="Hạn thẻ BHYT" />
        <TextBlock
          text={
            profile.healthInsuranceValidUntil
              ? formatDateVn(profile.healthInsuranceValidUntil)
              : missing
          }
        />
      </View>
      <View style={styles.row}>
        <TextBlock variant="caption" tone="primary" text="Người liên hệ khẩn cấp" />
        <TextBlock text={profile.emergencyContactNameAndAddress || missing} />
      </View>
      <View style={styles.row}>
        <TextBlock variant="caption" tone="primary" text="Số điện thoại khẩn cấp" />
        <TextBlock text={profile.emergencyContactPhoneNumber || missing} />
      </View>
      {!readOnly &&
        (onReload ? (
          <ActionButton variant="secondary" label="Tải lại thông tin hành chính" onPress={onReload} />
        ) : (
          <ActionButton variant="secondary" label="Sửa thông tin hành chính" onPress={onEdit} />
        ))}
    </View>
  );
}

export function PatientSection(
  props: PatientScope & {
    readOnly?: boolean;
    children?: (editor: { sheet: ReactNode }) => ReactNode;
  },
) {
  const { profile, error, notice, refresh, blocked, offlineFallback } = usePatient(props);
  const form = useUpdatePatient(props, profile, refresh);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;
  const readOnly = props.readOnly || offlineFallback;

  const ethnicityRef = useRef<ComponentRef<typeof TextInput>>(null);
  const insuranceRef = useRef<ComponentRef<typeof TextInput>>(null);
  const contactNameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const contactPhoneRef = useRef<ComponentRef<typeof TextInput>>(null);

  const disabledReason = offline
    ? 'Kết nối mạng để lưu.'
    : form.dirty && !form.valid
      ? 'Kiểm tra các trường đã sửa.'
      : undefined;

  const card = (
    <View style={styles.section}>
      <TextBlock role="header" variant="action" tone="primary" text="Hành chính & bảo hiểm" />
      {notice && <StatusPanel state={notice.state} message={notice.message} />}
      {profile ? (
        <PatientSummary
          profile={profile}
          onEdit={form.open}
          onReload={notice?.state === 'error' ? () => refresh() : undefined}
          readOnly={readOnly}
        />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={blocked ? undefined : () => refresh()} />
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
      onSave={() => { void form.save(); }}
      disabledReason={disabledReason}
      background={card}
    >
      {form.draft && (
        <>
          <ChoiceGroup
            label="Nghề nghiệp"
            mode="single"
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
            {!!form.draft.healthInsuranceValidUntil && (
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
            keyboardType="phone-pad"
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
    marginTop: space.group,
    paddingTop: space.padding,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  body: {
    gap: space.padding,
  },
  row: {
    gap: 4,
  },
});
