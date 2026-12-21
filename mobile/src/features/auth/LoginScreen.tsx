import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, space } from '@/design/tokens';
import { BrandMark, LoginIcon, LoginOverlay } from '@/design/icons/LoginIcons';

import { Field } from '@/shared/forms/Field';
import { SecretField } from '@/shared/forms/SecretField';
import { ActionButton } from '@/shared/ui/ActionButton';
import { TextBlock } from '@/shared/ui/TextBlock';

function safeError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.code === '1007') return 'Tên đăng nhập hoặc mật khẩu không đúng.';
    if (error.code === '1001') return 'Vui lòng kiểm tra thông tin đăng nhập.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Vui lòng kiểm tra mạng.';
  }
  return 'Không thể đăng nhập. Vui lòng kiểm tra tài khoản.';
}
type Props = {
  submit: (id: string, password: string) => Promise<void>;
  back: () => void;
  expired: boolean;
  notice?: string;
  onRegister?: () => void;
  onRecovery?: () => void;
};
export function LoginScreen({ submit, back, expired, notice, onRegister, onRecovery }: Props) {
  const [id, setId] = useState('');
  const [password, secret] = useState('');
  const [loading, busy] = useState(false);
  const [error, report] = useState(expired ? 'Phiên đã hết hạn. Vui lòng đăng nhập lại.' : '');
  const locked = useRef(false);
  const field = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [flash, setFlash] = useState<{ id: boolean; password: boolean }>();
  const [showMissing, setShowMissing] = useState(false);
  const [offset] = useState(() => new Animated.Value(0));
  const needsId = !id.trim();
  const needsPassword = !password.trim();
  const message = showMissing && (needsId || needsPassword)
    ? needsId && needsPassword ? 'Vui lòng nhập tên đăng nhập và mật khẩu.'
      : needsId ? 'Vui lòng nhập tên đăng nhập hoặc số điện thoại.' : 'Vui lòng nhập mật khẩu.'
    : error;
  useEffect(() => {
    if (!flash) return;
    let active = true;
    const shake = Animated.sequence([-4, 4, -3, 2, 0].map(toValue =>
      Animated.timing(offset, { toValue, duration: 55, useNativeDriver: true })));
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (active && !reduced) shake.start();
    }).catch(() => { });
    const timer = setTimeout(() => setFlash(undefined), 500);
    return () => {
      active = false;
      clearTimeout(timer);
      shake.stop();
      offset.setValue(0);
    };
  }, [flash, offset]);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [back]);
  async function send() {
    if (locked.current || loading) return;
    if (needsId || needsPassword) {
      report('');
      setShowMissing(true);
      setFlash({ id: needsId, password: needsPassword });
      return;
    }
    setShowMissing(false);
    setFlash(undefined);
    locked.current = true;
    Keyboard.dismiss();
    busy(true); report(''); secret('');
    try { await submit(id.trim(), password); }
    catch (e) { report(safeError(e)); }
    finally { locked.current = false; busy(false); }
  }
  return <View style={{ flex: 1, backgroundColor: colors.surface }}>
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
      <LoginOverlay />
    </View>
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
        <View style={s.wordmark}><BrandMark /><TextBlock variant="action" tone="primary" text="DrMayDay" /></View>
        <TextBlock role="header" variant="question" text="Đăng nhập" />
        {!!notice && !message && <TextBlock announce tone="primary" text={notice} />}
        <Animated.View style={flash?.id && needsId && { transform: [{ translateX: offset }] }}>
          <Field label="Tên đăng nhập hoặc số điện thoại" required icon="staff-id" autoCapitalize="none"
            invalid={flash?.id && needsId} disabled={loading} value={id} returnKeyType="next"
            onChange={value => {
              setId(value);
              if (value.trim() && !needsPassword) setShowMissing(false);
            }}
            onSubmitEditing={() => field.current?.focus()} />
        </Animated.View>
        <Animated.View style={flash?.password && needsPassword && { transform: [{ translateX: offset }] }}>
          <SecretField ref={field} label="Mật khẩu" required disabled={loading} value={password}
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
        <ActionButton label="Đăng nhập" trailingIcon="arrow-right" busyLabel="Đang đăng nhập…" busy={loading}
          onPress={() => { void send(); }} />
        {onRegister && (
          <ActionButton variant="secondary" icon="user-plus" label="Đăng ký bệnh nhân" disabled={loading} onPress={onRegister} />
        )}
        {onRecovery && (
          <ActionButton variant="text" icon="key" label="Quên mật khẩu" disabled={loading} onPress={onRecovery} />
        )}
        <ActionButton variant="text" icon="arrow-left" label="Về sàng lọc" onPress={back} />
      </ScrollView>
    </SafeAreaView>
  </View>;
}

const s = StyleSheet.create({
  page: { padding: space.group, flexGrow: 1, justifyContent: 'center', gap: space.padding },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  message: { flexDirection: 'row', gap: space.gap, alignItems: 'flex-start' },
});
