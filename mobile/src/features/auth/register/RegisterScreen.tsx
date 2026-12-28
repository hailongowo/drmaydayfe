import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, type HostInstance, Keyboard, StyleSheet, type TextInput, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { PasswordChecklist } from '@/shared/forms/PasswordChecklist';
import { SecretField } from '@/shared/forms/SecretField';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ProgressBar } from '@/shared/ui/ProgressBar';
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
const ACCOUNT_FIELDS: readonly RegisterField[] = ['fullName', 'phoneNumber', 'username', 'password', 'confirmPassword'];

type Step = 'account' | 'profile' | 'done';

type Props = {
  client: ReturnType<typeof createClient>;
  onBack: () => void;
  onSuccess: (username?: string) => void;
};

export function RegisterScreen({ client, onBack, onSuccess }: Props) {
  const reduced = useReduceMotion();
  const { guardOffline } = useOfflineGuard();
  const [step, setStep] = useState<Step>('account');
  const [draft, setDraft] = useState<RegisterDraft>(emptyRegisterDraft);
  const [step1Submitted, setStep1Submitted] = useState(false);
  const [step2Submitted, setStep2Submitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<RegisterProblems>({});
  const [message, setMessage] = useState('');
  const [duplicateConflict, setDuplicateConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState<{ username: string; fullName: string } | null>(null);
  const [badgeScale] = useState(() => new Animated.Value(reduced ? 1 : 0.6));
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
    if (step !== 'done') {
      badgeScale.setValue(reduced ? 1 : 0.6);
      return;
    }
    if (reduced) {
      badgeScale.setValue(1);
      return;
    }
    Animated.spring(badgeScale, {
      toValue: 1,
      ...SPRINGS.dialog,
      useNativeDriver: true,
    }).start();
  }, [badgeScale, reduced, step]);

  const handleBack = useCallback(() => {
    if (busy) return;
    if (step === 'done') {
      onSuccess(registered?.username);
      return;
    }
    if (step === 'profile') {
      setMessage('');
      setStep('account');
      return;
    }
    onBack();
  }, [busy, onBack, onSuccess, registered?.username, step]);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => listener.remove();
  }, [handleBack]);

  const check = validateRegister(draft);
  const accountErrors: RegisterProblems = {};
  for (const k of ACCOUNT_FIELDS) {
    if (check.errors[k]) accountErrors[k] = check.errors[k];
  }

  const errors: RegisterProblems = {
    ...serverErrors,
    ...(step1Submitted ? accountErrors : {}),
    ...(step2Submitted ? check.errors : {}),
  };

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

  function goToProfileStep() {
    if (busy) return;
    setStep1Submitted(true);
    setServerErrors({});
    if (Object.keys(accountErrors).length > 0) {
      haptics.notification('error');
      setMessage('Vui lòng kiểm tra lại thông tin tài khoản bắt buộc.');
      focusFirst(accountErrors);
      return;
    }
    haptics.selection();
    setMessage('');
    setStep('profile');
  }

  async function submit(skipOptional = false) {
    if (locked.current || busy) return;
    if (guardOffline('Cần có kết nối mạng để đăng ký tài khoản.')) return;
    const effectiveDraft: RegisterDraft = skipOptional
      ? {
        ...emptyRegisterDraft,
        fullName: draft.fullName,
        phoneNumber: draft.phoneNumber,
        username: draft.username,
        password: draft.password,
        confirmPassword: draft.confirmPassword,
      }
      : draft;

    setStep1Submitted(true);
    if (!skipOptional) setStep2Submitted(true);
    setServerErrors({});

    const validation = validateRegister(effectiveDraft);
    if (!validation.valid || !validation.payload) {
      haptics.notification('error');
      const hasAccountProblem = ACCOUNT_FIELDS.some(k => Boolean(validation.errors[k]));
      if (hasAccountProblem) {
        setStep('account');
      }
      setMessage('Vui lòng kiểm tra lại thông tin đăng ký.');
      focusFirst(validation.errors);
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setMessage('');
    setDuplicateConflict(false);

    try {
      const created = await client.write('A06', { body: validation.payload }, decodeRegister);
      if (!live.current) return;
      // Clear draft immediately so password is never retained in memory.
      setDraft(emptyRegisterDraft);
      setRegistered({ username: created.username, fullName: created.fullName });
      haptics.notification('success');
      setStep('done');
    } catch (error) {
      if (!live.current) return;
      haptics.notification('error');
      if (error instanceof RequestError && (error.code === '1001' || error.status === 400)) {
        const mapped = registerFieldProblems(error);
        setServerErrors(mapped);
        setMessage(registerErrorMessage(error));
        if (ACCOUNT_FIELDS.some(k => Boolean(mapped[k]))) {
          setStep('account');
        }
        focusFirst(mapped);
      } else {
        if (error instanceof RequestError && (error.status === 409 || error.code === '1005')) {
          setDuplicateConflict(true);
          setStep('account');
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

  if (step === 'done' && registered) {
    return (
      <ScreenFrame
        title="Đăng ký thành công"
        centered
        footer={
          <ActionButton
            trailingIcon="arrow-right"
            label="Đăng nhập ngay"
            onPress={() => onSuccess(registered.username)}
          />
        }
      >
        <ProgressBar testID="register-progress" progress={1} label="Hoàn tất đăng ký" stepText="2/2" />
        <View style={styles.winCard} testID="register-success-card">
          <Animated.View style={[styles.winBadge, { transform: [{ scale: badgeScale }] }]}>
            <Icon name="check" color={colors.onStrong} size={32} />
          </Animated.View>
          <TextBlock
            role="header"
            variant="question"
            tone="primary"
            text="Chào mừng đến với DrMayDay!"
            style={styles.centerText}
          />
          <TextBlock
            text={`Tài khoản của ${registered.fullName} đã sẵn sàng để bắt đầu theo dõi triệu chứng và hồ sơ khám bệnh.`}
            style={styles.centerText}
          />
          <View style={styles.usernamePill}>
            <Icon name="staff-id" color={colors.primary} size={18} />
            <TextBlock variant="caption" tone="inkMuted" text="Tên đăng nhập:" />
            <TextBlock variant="action" tone="primary" text={registered.username} />
          </View>
          <TextBlock
            variant="caption"
            tone="inkMuted"
            text="Tên đăng nhập đã được chuẩn bị sẵn ở bước tiếp theo. Bạn chỉ cần nhập mật khẩu để vào ứng dụng."
            style={styles.centerText}
          />
        </View>
      </ScreenFrame>
    );
  }

  const isAccountStep = step === 'account';

  return (
    <ScreenFrame
      title="Đăng ký bệnh nhân"
      onBack={busy ? undefined : handleBack}
      footer={
        isAccountStep ? (
          <ActionButton
            trailingIcon="arrow-right"
            label="Tiếp tục"
            onPress={goToProfileStep}
          />
        ) : (
          <View style={styles.footerGroup}>
            <ActionButton
              icon="user-plus"
              label="Tạo tài khoản"
              busyLabel="Đang tạo tài khoản…"
              busy={busy}
              onPress={() => { void submit(false); }}
            />
            <ActionButton
              variant="text"
              label="Bỏ qua & tạo tài khoản ngay"
              disabled={busy}
              hideDisabledReason
              onPress={() => { void submit(true); }}
            />
          </View>
        )
      }
    >
      <ProgressBar
        testID="register-progress"
        progress={isAccountStep ? 0.35 : 0.78}
        label={isAccountStep ? 'Bước 1/2 · Thông tin tài khoản' : 'Bước 2/2 · Hồ sơ cá nhân (tùy chọn)'}
        stepText={isAccountStep ? '1/2' : '2/2'}
      />

      <View style={styles.stepper}>
        <View style={[styles.stepPill, styles.stepActive]}>
          <TextBlock variant="caption" tone="onStrong" text="1. Tài khoản" />
        </View>
        <View style={styles.stepLine} />
        <View style={[styles.stepPill, !isAccountStep && styles.stepActive]}>
          <TextBlock variant="caption" tone={!isAccountStep ? 'onStrong' : 'primary'} text="2. Hồ sơ (tùy chọn)" />
        </View>
      </View>

      {isAccountStep ? (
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
            onSubmitEditing={goToProfileStep}
          />
        </View>
      ) : (
        <View style={styles.section}>
          <View style={styles.sectionTitle}>
            <Icon name="map-pin" color={colors.primary} size={20} />
            <TextBlock role="header" variant="action" tone="primary" text="Thông tin bổ sung (tùy chọn)" />
          </View>
          <TextBlock
            variant="caption"
            tone="inkMuted"
            text="Bạn có thể điền thêm thông tin để bác sĩ tiện tra cứu, hoặc bỏ qua và bổ sung sau trong mục Tài khoản."
          />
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
      )}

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
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  stepPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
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
  footerGroup: {
    gap: 4,
  },
  duplicateCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.selected,
  },
  winCard: {
    padding: space.group,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    alignItems: 'center',
    gap: space.padding,
    ...shadows.card,
  },
  winBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.online,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  usernamePill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: space.padding,
    paddingVertical: 10,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  centerText: {
    textAlign: 'center',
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
