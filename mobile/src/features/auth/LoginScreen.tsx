import { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RequestError, type SessionExpiredReason } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { DoctorWebOnlyError } from '@/core/session/credentials';
import { colors, space } from '@/design/tokens';
import { Icon } from '@/design/icons/Icon';
import { ScreenBackgroundOverlay } from '@/design/icons/BackgroundOverlay';
import { BrandMark, LoginIcon } from '@/design/icons/LoginIcons';

import { Field } from '@/shared/forms/Field';
import { SecretField } from '@/shared/forms/SecretField';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from '@/shared/ui/ActionButton';
import { TextBlock } from '@/shared/ui/TextBlock';

export const LOGIN_SUCCESS_HOLD_MS = 250;

function safeError(error: unknown) {
  if (error instanceof DoctorWebOnlyError) return error.message;
  if (error instanceof RequestError) {
    if (error.code === '1007') return 'Tên đăng nhập hoặc mật khẩu không đúng.';
    if (error.code === '1001') return 'Vui lòng kiểm tra thông tin đăng nhập.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Vui lòng kiểm tra mạng.';
  }
  return 'Không thể đăng nhập. Vui lòng kiểm tra tài khoản.';
}
function expiredNotice(expired: boolean, reason?: SessionExpiredReason) {
  if (!expired) return '';
  if (reason === 'replaced') {
    return 'Phiên đăng nhập đã kết thúc do tài khoản được đăng nhập trên thiết bị khác hoặc mật khẩu đã thay đổi. Vui lòng đăng nhập lại.';
  }
  return 'Phiên đã hết hạn. Vui lòng đăng nhập lại.';
}

type Props = {
  submit: (id: string, password: string, onAuthenticated?: () => Promise<void>) => Promise<void>;
  back: () => void;
  expired: boolean;
  expiredReason?: SessionExpiredReason;
  notice?: string;
  initialIdentifier?: string;
  onRegister?: () => void;
  onRecovery?: () => void;
  successHoldMs?: number;
};
export function LoginScreen({ submit, back, expired, expiredReason, notice, initialIdentifier, onRegister, onRecovery, successHoldMs }: Props) {
  const reduced = useReduceMotion();
  const { guardOffline } = useOfflineGuard();
  const [id, setId] = useState(() => initialIdentifier ?? '');
  const [prevInitialId, setPrevInitialId] = useState(initialIdentifier);
  if (initialIdentifier !== prevInitialId) {
    setPrevInitialId(initialIdentifier);
    if (initialIdentifier && !id) {
      setId(initialIdentifier);
    }
  }
  const [password, secret] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [error, report] = useState('');
  const [dismissedExpired, setDismissedExpired] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(true);
  const field = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [flash, setFlash] = useState<{ id: boolean; password: boolean }>();
  const [showMissing, setShowMissing] = useState(false);
  const [offset] = useState(() => new Animated.Value(0));
  const [checkScale] = useState(() => new Animated.Value(0.6));
  const loading = status !== 'idle';
  const needsId = !id.trim();
  const needsPassword = !password.trim();
  const expiredBanner = expired && !dismissedExpired ? expiredNotice(expired, expiredReason) : '';
  const message = showMissing && (needsId || needsPassword)
    ? needsId && needsPassword ? 'Vui lòng nhập tên đăng nhập và mật khẩu.'
      : needsId ? 'Vui lòng nhập tên đăng nhập hoặc số điện thoại.' : 'Vui lòng nhập mật khẩu.'
    : error || expiredBanner;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (status !== 'success') {
      checkScale.setValue(reduced ? 1 : 0.6);
      return;
    }
    if (reduced) {
      checkScale.setValue(1);
      return;
    }
    Animated.spring(checkScale, {
      toValue: 1,
      ...SPRINGS.dialog,
      useNativeDriver: true,
    }).start();
  }, [checkScale, reduced, status]);

  useEffect(() => {
    if (!flash) return;
    const shake = Animated.sequence([-4, 4, -3, 2, 0].map(toValue =>
      Animated.timing(offset, { toValue, duration: 55, useNativeDriver: true })));
    if (!reduced) shake.start();
    const timer = setTimeout(() => setFlash(undefined), 500);
    return () => {
      clearTimeout(timer);
      shake.stop();
      offset.setValue(0);
    };
  }, [flash, offset, reduced]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked.current) return true;
      back();
      return true;
    });
    return () => listener.remove();
  }, [back]);
  async function send() {
    if (locked.current || loading) return;
    if (guardOffline('Cần có kết nối mạng để đăng nhập.')) return;
    if (needsId || needsPassword) {
      report('');
      setShowMissing(true);
      setFlash({ id: needsId, password: needsPassword });
      haptics.notification('error');
      return;
    }
    setShowMissing(false);
    setDismissedExpired(true);
    setFlash(undefined);
    locked.current = true;
    Keyboard.dismiss();
    setStatus('loading'); report(''); secret('');
    const holdMs = successHoldMs ?? (process.env.NODE_ENV === 'test' ? 0 : LOGIN_SUCCESS_HOLD_MS);
    try {
      await submit(id.trim(), password, async () => {
        if (!mounted.current) return;
        setStatus('success');
        haptics.notification('success');
        if (holdMs > 0) {
          await new Promise<void>(resolve => setTimeout(resolve, holdMs));
        }
      });
    }
    catch (e) {
      if (mounted.current) {
        haptics.notification('error');
        report(safeError(e));
      }
    }
    finally {
      locked.current = false;
      if (mounted.current) setStatus('idle');
    }
  }
  const loginButtonContent = status === 'success'
    ? <Animated.View testID="login-success-check" style={{ transform: [{ scale: checkScale }] }}>
      <Icon name="check" color={colors.onStrong} size={24} />
    </Animated.View>
    : undefined;

  return <View style={{ flex: 1, backgroundColor: colors.canvas }}>
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={s.overlayLayer}>
      <ScreenBackgroundOverlay variant="ambient" />
    </View>
    <SafeAreaView style={s.contentLayer}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
        bounces
        alwaysBounceVertical
        overScrollMode="always"
        contentContainerStyle={s.page}
      >
        <View style={s.wordmark}><BrandMark /><TextBlock variant="action" tone="primary" text="DrMayDay" /></View>
        <TextBlock role="header" variant="question" text="Đăng nhập" />
        {!!notice && !message && <TextBlock announce tone="primary" text={notice} />}
        <Animated.View style={flash?.id && needsId && { transform: [{ translateX: offset }] }}>
          <Field label="Tên đăng nhập hoặc số điện thoại" required icon="staff-id" autoCapitalize="none"
            textContentType="username"
            invalid={flash?.id && needsId} disabled={loading} value={id} returnKeyType="next"
            onChange={value => {
              setId(value);
              if (value.trim() && !needsPassword) setShowMissing(false);
            }}
            onSubmitEditing={() => field.current?.focus()} />
        </Animated.View>
        <Animated.View style={flash?.password && needsPassword && { transform: [{ translateX: offset }] }}>
          <SecretField ref={field} label="Mật khẩu" required disabled={loading} value={password}
            textContentType="password"
            invalid={flash?.password && needsPassword} onSubmitEditing={send}
            onChange={value => {
              secret(value);
              if (value.trim() && !needsId) setShowMissing(false);
            }} />
        </Animated.View>
        {!!message && <View style={s.message}>
          <LoginIcon name="alert-circle" color={colors.danger} />
          <View style={{ flex: 1 }}><TextBlock role="alert" tone="danger" text={message} /></View>
        </View>}
        <ActionButton label="Đăng nhập" trailingIcon="arrow-right"
          busyLabel={status === 'success' ? 'Đăng nhập thành công' : 'Đang đăng nhập…'}
          busyIndicatorTestID="login-loading-spinner"
          busy={loading} content={loginButtonContent}
          onPress={() => { void send(); }} />
        {onRegister && (
          <ActionButton variant="secondary" icon="user-plus" label="Đăng ký bệnh nhân"
            disabled={loading} hideDisabledReason onPress={() => {
              if (guardOffline('Cần có kết nối mạng để đăng ký tài khoản.')) return;
              onRegister();
            }} />
        )}
        {onRecovery && (
          <ActionButton variant="text" icon="key" label="Quên mật khẩu"
            disabled={loading} hideDisabledReason onPress={() => {
              if (guardOffline('Cần có kết nối mạng để khôi phục mật khẩu.')) return;
              onRecovery();
            }} />
        )}
        <ActionButton variant="text" icon="arrow-left" label="Về sàng lọc"
          disabled={loading} hideDisabledReason onPress={back} />
      </KeyboardAwareScrollView>
    </SafeAreaView>
  </View>;
}

const s = StyleSheet.create({
  overlayLayer: { ...StyleSheet.absoluteFill, zIndex: 0 },
  contentLayer: { flex: 1, zIndex: 1 },
  page: { padding: space.group, flexGrow: 1, justifyContent: 'center', gap: space.padding },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  message: { flexDirection: 'row', gap: space.gap, alignItems: 'flex-start' },
});
