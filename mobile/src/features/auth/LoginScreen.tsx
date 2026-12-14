import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RequestError } from '@/core/http/contracts/decode';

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
  const [visible, reveal] = useState(false);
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
    busy(true); report(''); reveal(false); secret('');
    try { await submit(id.trim(), password); }
    catch (e) { report(safeError(e)); }
    finally { locked.current = false; busy(false); }
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: 'white' }}>
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
      <Text style={s.brand}>DrMayDay</Text>
      <Text accessibilityRole="header" style={s.heading}>Đăng nhập nhân viên</Text>
      <Text style={s.label}>Tên đăng nhập hoặc số điện thoại</Text>
      <TextInput accessibilityLabel="Tên đăng nhập hoặc số điện thoại" autoCapitalize="none" autoCorrect={false} editable={!loading} value={id} onChangeText={setId} style={s.input} returnKeyType="next" onSubmitEditing={() => field.current?.focus()} />
      <Text style={s.label}>Mật khẩu</Text>
      <View style={s.row}>
        <TextInput ref={field} accessibilityLabel="Mật khẩu" autoComplete="off" importantForAutofill="no" autoCapitalize="none" autoCorrect={false} secureTextEntry={!visible} editable={!loading} value={password} onChangeText={secret} style={[s.input, { flex: 1 }]} onSubmitEditing={send} />
        <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onPress={() => reveal(!visible)} style={s.button}><Text style={s.brand}>{visible ? 'Ẩn' : 'Hiện'}</Text></Pressable>
      </View>
      {!!error && <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={s.error}>{error}</Text>}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled, busy: loading }} disabled={disabled} onPress={() => { void send(); }} style={[s.button, s.submit, disabled && { backgroundColor: '#526D6A' }]}>
        <Text style={[s.brand, { color: 'white' }]}>{loading ? 'Đang đăng nhập…' : 'Đăng nhập'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" style={s.button} onPress={back}><Text style={s.brand}>Về sàng lọc</Text></Pressable>
    </ScrollView></SafeAreaView>;
}
const s = StyleSheet.create({
  page: { padding: 24, flexGrow: 1, justifyContent: 'center', gap: 8 },
  heading: { fontSize: 24, lineHeight: 36, fontWeight: '700', color: '#193937', marginBottom: 12 },
  brand: { fontSize: 16, lineHeight: 24, color: '#006E69', fontWeight: '600' },
  label: { marginTop: 8, fontSize: 16, color: '#193937' },
  row: { flexDirection: 'row', alignItems: 'center' },
  input: { borderWidth: 1, borderColor: '#648480', borderRadius: 10, paddingHorizontal: 14, minHeight: 52, fontSize: 16, color: '#193937' },
  button: { minHeight: 52, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  submit: { backgroundColor: '#006E69', borderRadius: 10, marginTop: 16 },
  error: { fontSize: 16, color: '#A02626' }
});
