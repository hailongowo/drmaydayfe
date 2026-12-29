import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, type HostInstance, Keyboard, StyleSheet, type TextInput, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { Field } from '@/shared/forms/Field';
import { PasswordChecklist } from '@/shared/forms/PasswordChecklist';
import { SecretField } from '@/shared/forms/SecretField';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  decodeReset,
  decodeVoid,
  forgotErrorMessage,
  type RecoveryProblems,
  resetErrorMessage,
  validateRecoveryPhone,
  validateResetForm,
} from './recovery';

const CONFIRM_SENT_MESSAGE =
  'Nếu số điện thoại đã được đăng ký, mã khôi phục đã được gửi qua SMS. Vui lòng kiểm tra tin nhắn và nhập mã bên dưới.';
const RESEND_COOLDOWN_SECONDS = 45;

type Props = {
  client: ReturnType<typeof createClient>;
  onBack: () => void;
  onSuccess: () => void;
};

export function RecoveryScreen({ client, onBack, onSuccess }: Props) {
  const { guardOffline } = useOfflineGuard();
  const [step, setStep] = useState<'phone' | 'reset'>('phone');
  const [phone, setPhone] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [errors, setErrors] = useState<RecoveryProblems>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [rateLimited, setRateLimited] = useState(false);
  const [resendLeft, setResendLeft] = useState(0);
  const [busyAction, setBusyAction] = useState<'none' | 'send' | 'reset'>('none');
  const busy = busyAction !== 'none';

  const locked = useRef(false);
  const live = useRef(false);
  const tokenRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  const alertRef = useRef<HostInstance>(null);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const timer = setTimeout(() => {
      setResendLeft(cur => Math.max(0, cur - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [resendLeft]);

  const changePhone = useCallback(() => {
    if (busy) return;
    setStep('phone');
    setResetToken('');
    setNewPassword('');
    setConfirmPassword('');
    setErrors({});
    setStatusMessage('');
    setErrorMessage('');
    setResendLeft(0);
  }, [busy]);

  const handleBack = useCallback(() => {
    if (busy) return;
    if (step === 'reset') {
      changePhone();
      return;
    }
    onBack();
  }, [busy, step, changePhone, onBack]);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => listener.remove();
  }, [handleBack]);

  async function requestCode(isResend = false) {
    if (locked.current || busy || rateLimited || (isResend && resendLeft > 0)) return;
    if (guardOffline('Cần có kết nối mạng để gửi mã khôi phục.')) return;
    const check = validateRecoveryPhone(phone);
    if (!check.valid) {
      setPhoneError(check.error);
      return;
    }
    setPhoneError('');
    setErrorMessage('');
    locked.current = true;
    Keyboard.dismiss();
    setBusyAction('send');

    try {
      await client.write('A02', { body: check.payload }, decodeVoid);
      if (!live.current) return;
      setPhone(check.payload.phone_number);
      setStep('reset');
      setResendLeft(RESEND_COOLDOWN_SECONDS);
      setStatusMessage(isResend ? 'Đã gửi lại yêu cầu mã khôi phục. ' + CONFIRM_SENT_MESSAGE : CONFIRM_SENT_MESSAGE);
    } catch (error) {
      if (!live.current) return;
      const info = forgotErrorMessage(error);
      setErrorMessage(info.message);
      if (info.rateLimited) setRateLimited(true);
      if (alertRef.current) {
        AccessibilityInfo.sendAccessibilityEvent(alertRef.current, 'focus');
      }
    } finally {
      locked.current = false;
      if (live.current) setBusyAction('none');
    }
  }

  async function submitReset() {
    if (locked.current || busy) return;
    if (guardOffline('Cần có kết nối mạng để đặt lại mật khẩu.')) return;
    const check = validateResetForm(phone, resetToken, newPassword, confirmPassword);
    if (!check.valid || !check.payload) {
      setErrors(check.errors);
      setErrorMessage('Vui lòng kiểm tra lại mã khôi phục và mật khẩu mới.');
      if (check.errors.resetToken) tokenRef.current?.focus();
      else if (check.errors.newPassword) passwordRef.current?.focus();
      else if (check.errors.confirmPassword) confirmRef.current?.focus();
      return;
    }

    setErrors({});
    setErrorMessage('');
    locked.current = true;
    Keyboard.dismiss();
    setBusyAction('reset');

    try {
      await client.write('A07', { body: check.payload }, decodeReset);
      if (!live.current) return;
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess();
    } catch (error) {
      if (!live.current) return;
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage(resetErrorMessage(error));
      if (alertRef.current) {
        AccessibilityInfo.sendAccessibilityEvent(alertRef.current, 'focus');
      }
    } finally {
      locked.current = false;
      if (live.current) setBusyAction('none');
    }
  }

  return (
    <ScreenFrame
      title="Khôi phục mật khẩu"
      overlay="ambient"
      onBack={busy ? undefined : handleBack}
      headerRight={
        step === 'phone' ? (
          <ActionButton
            size="compact"
            trailingIcon="chevron-right"
            label="Gửi mã"
            accessibilityLabel="Gửi mã khôi phục"
            busyLabel="Đang gửi…"
            busy={busyAction === 'send'}
            disabled={rateLimited}
            disabledReason={rateLimited ? 'Đã đạt giới hạn yêu cầu. Vui lòng thử lại sau.' : undefined}
            onPress={() => { void requestCode(false); }}
          />
        ) : (
          <ActionButton
            size="compact"
            icon="check"
            label="Lưu"
            accessibilityLabel="Đặt lại mật khẩu"
            busyLabel="Đang lưu…"
            busy={busyAction === 'reset'}
            disabled={busyAction === 'send'}
            onPress={() => { void submitReset(); }}
          />
        )
      }
    >
      <View style={styles.stepper}>
        <View style={[styles.stepPill, styles.stepActive]}>
          <TextBlock variant="caption" tone="onStrong" text="1. Số điện thoại" />
        </View>
        <View style={styles.stepLine} />
        <View style={[styles.stepPill, step === 'reset' && styles.stepActive]}>
          <TextBlock variant="caption" tone={step === 'reset' ? 'onStrong' : 'primary'} text="2. Đặt mật khẩu" />
        </View>
      </View>

      {step === 'phone' ? (
        <View style={styles.section}>
          <TextBlock
            variant="caption"
            text="Nhập số điện thoại 10 chữ số đã đăng ký để nhận mã khôi phục mật khẩu qua SMS."
          />
          <Field
            label="Số điện thoại"
            required
            icon="phone"
            value={phone}
            error={phoneError || undefined}
            disabled={busy}
            keyboardType="number-pad"
            returnKeyType="done"
            onChange={v => {
              setPhone(v);
              if (phoneError) setPhoneError('');
              if (errorMessage) setErrorMessage('');
            }}
            onSubmitEditing={() => { void requestCode(false); }}
          />
        </View>
      ) : (
        <View style={styles.section}>
          {!!statusMessage && <StatusPanel state="success" message={statusMessage} />}
          <View style={styles.phoneBox}>
            <Icon name="phone" color={colors.primary} size={20} />
            <View style={{ flex: 1, gap: space.gap }}>
              <TextBlock variant="caption" tone="primary" text="Số điện thoại khôi phục" />
              <TextBlock variant="action" text={phone} />
            </View>
          </View>
          <Field
            ref={tokenRef}
            label="Mã khôi phục"
            required
            icon="key"
            value={resetToken}
            error={errors.resetToken}
            disabled={busy}
            autoCapitalize="none"
            keyboardType="default"
            returnKeyType="next"
            onChange={v => {
              setResetToken(v);
              if (errors.resetToken) setErrors(cur => ({ ...cur, resetToken: undefined }));
              if (errorMessage) setErrorMessage('');
            }}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <SecretField
            ref={passwordRef}
            label="Mật khẩu mới"
            required
            value={newPassword}
            error={errors.newPassword}
            disabled={busy}
            onChange={v => {
              setNewPassword(v);
              if (errors.newPassword) setErrors(cur => ({ ...cur, newPassword: undefined }));
              if (errorMessage) setErrorMessage('');
            }}
            onSubmitEditing={() => confirmRef.current?.focus()}
          />
          <PasswordChecklist password={newPassword} />
          <SecretField
            ref={confirmRef}
            label="Xác nhận mật khẩu mới"
            required
            value={confirmPassword}
            error={errors.confirmPassword}
            disabled={busy}
            onChange={v => {
              setConfirmPassword(v);
              if (errors.confirmPassword) setErrors(cur => ({ ...cur, confirmPassword: undefined }));
              if (errorMessage) setErrorMessage('');
            }}
            onSubmitEditing={() => { void submitReset(); }}
          />
          <View style={styles.secondaryActions}>
            <ActionButton
              variant="secondary"
              icon="refresh"
              label={resendLeft > 0 ? `Gửi lại mã (${resendLeft} giây)` : 'Gửi lại mã'}
              busy={busyAction === 'send'}
              disabled={busyAction === 'reset' || rateLimited || resendLeft > 0}
              disabledReason={
                rateLimited
                  ? 'Đã đạt giới hạn 5 lần/15 phút.'
                  : resendLeft > 0
                    ? `Vui lòng chờ ${resendLeft} giây trước khi gửi lại.`
                    : undefined
              }
              onPress={() => { void requestCode(true); }}
            />
            <ActionButton
              variant="text"
              icon="arrow-left"
              label="Đổi số điện thoại"
              disabled={busy}
              onPress={changePhone}
            />
          </View>
        </View>
      )}

      {!!errorMessage && (
        <View style={styles.alert}>
          <TextBlock ref={alertRef} role="alert" tone="danger" text={errorMessage} />
        </View>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  stepPill: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  stepActive: {
    backgroundColor: colors.primary,
  },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: colors.divider,
  },
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  phoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  secondaryActions: {
    gap: space.gap,
    paddingTop: space.gap,
  },
  alert: {
    paddingTop: space.gap,
  },
});
