import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, type HostInstance, Keyboard, StyleSheet, type TextInput, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { PasswordChecklist } from '@/shared/forms/PasswordChecklist';
import { SecretField } from '@/shared/forms/SecretField';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  decodeRegister,
  emptyRegisterDraft,
  type RegisterDraft,
  type RegisterField,
  type RegisterProblems,
  registerErrorMessage,
  registerFieldProblems,
  validateRegister,
} from './register';

const genders = [{ id: 'Nam', label: 'Nam' }, { id: 'Nu', label: 'Nữ' }];

type Props = {
  client: ReturnType<typeof createClient>;
  onBack: () => void;
  onSuccess: () => void;
};

export function RegisterScreen({ client, onBack, onSuccess }: Props) {
  const [draft, setDraft] = useState<RegisterDraft>(emptyRegisterDraft);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<RegisterProblems>({});
  const [message, setMessage] = useState('');
  const [duplicateConflict, setDuplicateConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const live = useRef(false);

  const fullNameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const phoneRef = useRef<ComponentRef<typeof TextInput>>(null);
  const usernameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  const provinceRef = useRef<ComponentRef<typeof TextInput>>(null);
  const wardRef = useRef<ComponentRef<typeof TextInput>>(null);
  const streetRef = useRef<ComponentRef<typeof TextInput>>(null);
  const alertRef = useRef<HostInstance>(null);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onBack();
      return true;
    });
    return () => listener.remove();
  }, [busy, onBack]);

  const check = validateRegister(draft);
  const errors: RegisterProblems = submitted ? { ...serverErrors, ...check.errors } : serverErrors;

  function edit(key: RegisterField, value: string) {
    if (busy) return;
    setDraft(current => ({ ...current, [key]: value }));
    if (serverErrors[key]) {
      setServerErrors(current => ({ ...current, [key]: undefined }));
    }
    if (duplicateConflict && (key === 'phoneNumber' || key === 'username')) {
      setDuplicateConflict(false);
    }
    if (message) setMessage('');
  }

  function focusFirst(problems: RegisterProblems) {
    const order: [RegisterField, React.RefObject<ComponentRef<typeof TextInput> | null>][] = [
      ['fullName', fullNameRef],
      ['phoneNumber', phoneRef],
      ['username', usernameRef],
      ['password', passwordRef],
      ['confirmPassword', confirmRef],
      ['provinceCity', provinceRef],
      ['wardCommune', wardRef],
      ['streetAddress', streetRef],
    ];
    for (const [key, ref] of order) {
      if (problems[key]) {
        if (ref.current) ref.current.focus();
        return;
      }
    }
    if (alertRef.current) {
      AccessibilityInfo.sendAccessibilityEvent(alertRef.current, 'focus');
    }
  }

  async function submit() {
    if (locked.current || busy) return;
    setSubmitted(true);
    setServerErrors({});
    if (!check.valid || !check.payload) {
      setMessage('Vui lòng kiểm tra lại thông tin đăng ký.');
      focusFirst(check.errors);
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setMessage('');
    setDuplicateConflict(false);

    try {
      await client.write('A06', { body: check.payload }, decodeRegister);
      if (!live.current) return;
      setDraft(emptyRegisterDraft);
      onSuccess();
    } catch (error) {
      if (!live.current) return;
      if (error instanceof RequestError && (error.code === '1001' || error.status === 400)) {
        const mapped = registerFieldProblems(error);
        setServerErrors(mapped);
        setMessage(registerErrorMessage(error));
        focusFirst(mapped);
      } else {
        if (error instanceof RequestError && (error.status === 409 || error.code === '1005')) {
          setDuplicateConflict(true);
        }
        setMessage(registerErrorMessage(error));
        if (alertRef.current) {
          AccessibilityInfo.sendAccessibilityEvent(alertRef.current, 'focus');
        }
      }
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }

  return (
    <ScreenFrame
      title="Đăng ký bệnh nhân"
      onBack={busy ? undefined : onBack}
      footer={
        <ActionButton
          icon="user-plus"
          label="Tạo tài khoản"
          busyLabel="Đang tạo tài khoản…"
          busy={busy}
          onPress={() => { void submit(); }}
        />
      }
    >
      <TextBlock
        variant="caption"
        text="Tạo tài khoản bệnh nhân mới. Sau khi đăng ký, quay lại màn hình Đăng nhập để sử dụng."
      />

      <View style={styles.section}>
        <View style={styles.sectionTitle}>
          <Icon name="person" color={colors.primary} size={20} />
          <TextBlock role="header" variant="action" tone="primary" text="Thông tin bắt buộc" />
        </View>
        <Field
          ref={fullNameRef}
          label="Họ và tên"
          required
          icon="person"
          value={draft.fullName}
          error={errors.fullName}
          disabled={busy}
          autoCapitalize="words"
          returnKeyType="next"
          onChange={v => edit('fullName', v)}
          onSubmitEditing={() => phoneRef.current?.focus()}
        />
        <Field
          ref={phoneRef}
          label="Số điện thoại"
          required
          icon="phone"
          value={draft.phoneNumber}
          error={errors.phoneNumber}
          disabled={busy}
          keyboardType="number-pad"
          returnKeyType="next"
          onChange={v => edit('phoneNumber', v)}
          onSubmitEditing={() => usernameRef.current?.focus()}
        />
        <Field
          ref={usernameRef}
          label="Tên đăng nhập"
          required
          icon="staff-id"
          value={draft.username}
          error={errors.username}
          disabled={busy}
          autoCapitalize="none"
          returnKeyType="next"
          onChange={v => edit('username', v)}
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <SecretField
          ref={passwordRef}
          label="Mật khẩu"
          required
          value={draft.password}
          error={errors.password}
          disabled={busy}
          onChange={v => edit('password', v)}
          onSubmitEditing={() => confirmRef.current?.focus()}
        />
        <PasswordChecklist password={draft.password} />
        <SecretField
          ref={confirmRef}
          label="Xác nhận mật khẩu"
          required
          value={draft.confirmPassword}
          error={errors.confirmPassword}
          disabled={busy}
          onChange={v => edit('confirmPassword', v)}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionTitle}>
          <Icon name="map-pin" color={colors.primary} size={20} />
          <TextBlock role="header" variant="action" tone="primary" text="Thông tin bổ sung (tùy chọn)" />
        </View>
        <View style={styles.fieldGroup}>
          <Field
            label="Mã bệnh nhân HIS (tùy chọn)"
            value={draft.hisCode}
            error={errors.hisCode}
            disabled={busy}
            autoCapitalize="characters"
            onChange={v => edit('hisCode', v)}
          />
          <TextBlock
            variant="caption"
            text="Chỉ nhập nếu bạn đã có mã hồ sơ tại bệnh viện (tối đa 50 ký tự). Có thể bỏ trống."
          />
        </View>
        <View style={styles.fieldGroup}>
          <DateField
            label="Ngày sinh"
            mode="date"
            value={draft.birthDate || null}
            maximumDate={new Date()}
            disabled={busy}
            error={errors.birthDate}
            onChange={v => edit('birthDate', v)}
          />
          {!!draft.birthDate && (
            <ActionButton
              variant="text"
              icon="trash"
              label="Xóa ngày sinh"
              disabled={busy}
              onPress={() => edit('birthDate', '')}
            />
          )}
        </View>
        <ChoiceGroup
          label="Giới tính"
          mode="single"
          layout="row"
          items={genders}
          value={draft.gender}
          error={errors.gender}
          disabled={busy}
          onChange={v => edit('gender', v)}
        />
        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Field
              ref={provinceRef}
              label="Tỉnh, thành phố"
              value={draft.provinceCity}
              error={errors.provinceCity}
              disabled={busy}
              returnKeyType="next"
              onChange={v => edit('provinceCity', v)}
              onSubmitEditing={() => wardRef.current?.focus()}
            />
          </View>
          <View style={styles.col}>
            <Field
              ref={wardRef}
              label="Phường, xã"
              value={draft.wardCommune}
              error={errors.wardCommune}
              disabled={busy}
              returnKeyType="next"
              onChange={v => edit('wardCommune', v)}
              onSubmitEditing={() => streetRef.current?.focus()}
            />
          </View>
        </View>
        <Field
          ref={streetRef}
          label="Số nhà, đường, thôn"
          icon="map-pin"
          value={draft.streetAddress}
          error={errors.streetAddress}
          disabled={busy}
          multiline
          onChange={v => edit('streetAddress', v)}
        />
      </View>

      {!!message && (
        <View style={styles.alert}>
          <TextBlock ref={alertRef} role="alert" tone="danger" text={message} />
        </View>
      )}
      {duplicateConflict && (
        <View style={styles.duplicateCard}>
          <TextBlock variant="action" tone="primary" text="Bạn đã có tài khoản?" />
          <TextBlock
            variant="caption"
            text="Số điện thoại hoặc tên đăng nhập này đã được đăng ký. Bạn có thể chuyển sang màn Đăng nhập hoặc đổi thông tin ở trên."
          />
          <ActionButton
            variant="secondary"
            icon="arrow-left"
            label="Đi đến Đăng nhập"
            onPress={onBack}
          />
        </View>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  duplicateCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.selected,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  twoCol: {
    flexDirection: 'row',
    gap: space.gap,
  },
  col: {
    flex: 1,
  },
  fieldGroup: {
    gap: space.gap,
  },
  alert: {
    paddingTop: space.gap,
  },
});
