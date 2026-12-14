import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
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
type Props = { submit: (id: string, password: string) => Promise<void>; back: () => void; expired: boolean };
export function LoginScreen({ submit, back, expired }: Props) {
  const [id, setId] = useState('');
  const [password, secret] = useState('');
  const [loading, busy] = useState(false);
  const [error, report] = useState(expired ? 'Phiên đã hết hạn. Vui lòng đăng nhập lại.' : '');
  const locked = useRef(false);
  const field = useRef<React.ComponentRef<typeof TextInput>>(null);
  const disabled = !id.trim() || !password.trim() || loading;
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [back]);
  async function send() {
    if (locked.current || disabled) return;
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
        <TextBlock role="header" variant="question" text="Đăng nhập nhân viên" />
        <Field label="Tên đăng nhập hoặc số điện thoại" icon="staff-id" autoCapitalize="none"
          disabled={loading} value={id} onChange={setId} returnKeyType="next"
          onSubmitEditing={() => field.current?.focus()} />
        <SecretField ref={field} label="Mật khẩu" disabled={loading} value={password}
          onChange={secret} onSubmitEditing={send} />
        {!!error && <View style={s.message}>
          <LoginIcon name="alert-circle" color={colors.danger} />
          <View style={{ flex: 1 }}><TextBlock role="alert" tone="danger" text={error} /></View>
        </View>}
        <ActionButton label="Đăng nhập" busyLabel="Đang đăng nhập…" busy={loading}
          disabled={disabled} disabledReason="Nhập đủ tên đăng nhập hoặc số điện thoại và mật khẩu."
          onPress={() => { void send(); }} />
        <ActionButton variant="text" icon="arrow-left" label="Về sàng lọc" onPress={back} />
      </ScrollView>
    </SafeAreaView>
  </View>;
}

const s = StyleSheet.create({
  page: { padding: space.group, flexGrow: 1, justifyContent: 'center', gap: space.padding },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  message: { flexDirection: 'row', gap: space.gap, alignItems: 'flex-start' },
});
