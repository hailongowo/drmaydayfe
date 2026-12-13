import { FocusedInput } from '../ui/FocusedInput';
import { useScreenPanel } from '../ui/screenNavigation';
import { colors } from '../ui/theme';
import { useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { messages } from '../auth/issues';
import { phonePattern } from '../auth/contracts';
import { genders } from './contracts';
import type { Gender } from './contracts';
import type { RecoveryFlow } from './state';

type Snapshot = ReturnType<RecoveryFlow['getSnapshot']>;
type Field = keyof NonNullable<Snapshot['errors']>;
type ActionProps = {
  label: string;
  onPress: () => void;
  pending?: boolean;
  disabled?: boolean;
  secondary?: boolean;
};
type FeedbackProps = { children: ReactNode; error?: boolean };

const titles = {
  forgot: 'Quên mật khẩu',
  reset: 'Đặt lại mật khẩu',
  change: 'Đổi mật khẩu',
};
const genderLabels: Record<Gender, string> = { male: 'Nam', female: 'Nữ', other: 'Khác' };

export function recoveryNotice(notice: NonNullable<Snapshot['notice']>) {
  if (typeof notice === 'object') return `Đã tạo tài khoản bệnh nhân. Hãy đăng nhập bằng số ${notice.signupPhone}.`;
  if (notice === 'signupUnconfirmed') return 'Khi có mạng, hãy đăng nhập để kiểm tra tài khoản vừa đăng ký.';
  if (notice === 'reset') return 'Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.';
  if (notice === 'change') return 'Đã đổi mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.';
  return 'Chưa xác nhận kết quả. Khi có mạng, hãy đăng nhập để kiểm tra mật khẩu.';
}

export function RecoveryScreen({ flow, state, online, Action, Feedback }: {
  flow: RecoveryFlow;
  state: Snapshot;
  online: boolean;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<FeedbackProps>;
}) {
  if (!state.screen) return null;
  const screen = state.screen;
  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>{screen === 'signup' ? flow.signupTitle : titles[screen]}</Text>
      <View style={styles.card}>
        {!online && <Feedback>{messages.offline}</Feedback>}
        {state.feedback && <Feedback error>{state.feedback}</Feedback>}
        {!state.unconfirmed && <RecoveryForm {...{ flow, state, screen, online, Action, Feedback }} />}
      </View>
    </>
  );
}

function RecoveryForm({ flow, state, screen, online, Action, Feedback }: {
  flow: RecoveryFlow;
  state: Snapshot;
  screen: NonNullable<Snapshot['screen']>;
  online: boolean;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<FeedbackProps>;
}) {
  const [values, setValues] = useState<Partial<Record<Field, string>>>({ phone: state.phone });
  const [otp, setOtp] = useState<{ value: string; version?: number }>({ value: '' });
  const [gender, setGender] = useState<Gender>();
  const otpValue = otp.version === state.codeVersion ? otp.value : '';
  useScreenPanel({ dirty: Boolean(otpValue || gender || Object.entries(values).some(([field, value]) =>
    value && (field !== 'phone' || value !== state.phone))) });
  const value = (field: Field) => values[field] ?? '';
  const busy = Boolean(state.pending);
  const disabled = busy || !online;

  const field = (name: Field, label: string, options?: TextInputProps) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput
        testID={`${screen}-${name}`}
        accessibilityLabel={label} editable={!busy} autoCapitalize="none"
        autoCorrect={false} autoComplete="off" importantForAutofill="no"
        value={value(name)} onChangeText={(text) => setValues((previous) => ({ ...previous, [name]: text }))}
        style={[styles.input, state.errors?.[name] && styles.invalid]}
        {...options}
      />
      {state.errors?.[name] && <Feedback error>{state.errors[name]}</Feedback>}
    </View>
  );

  const phone = () => field('phone', 'Số điện thoại', { keyboardType: 'phone-pad', autoFocus: screen === 'forgot' });
  const password = (name: 'current' | 'password' | 'confirm', label: string, autoFocus = false) =>
    field(name, label, { secureTextEntry: true, autoFocus });

  if (screen === 'forgot') {
    return (
      <>
        {phone()}
        <Action label="Gửi mã SMS" disabled={disabled} pending={state.pending === 'forgot'}
          secondary={!phonePattern.test(value('phone').trim())}
          onPress={() => void flow.forgot(value('phone'))} />
      </>
    );
  }

  if (screen === 'signup') {
    return (
      <>
        {field('name', 'Họ và tên', { autoFocus: true, autoCapitalize: 'words' })}
        {phone()}
        {field('username', 'Tên đăng nhập', { maxLength: 100 })}
        {password('password', 'Mật khẩu (ít nhất 8 ký tự)')}
        {password('confirm', 'Xác nhận mật khẩu')}
        <Text style={styles.label}>Giới tính (không bắt buộc)</Text>
        {genders.filter(option => option !== 'other').map((option) => (
          <Action key={option} label={genderLabels[option]} secondary={gender !== option} disabled={busy}
            onPress={() => setGender(gender === option ? undefined : option)} />
        ))}
        <Action label="Tạo tài khoản" disabled={disabled} pending={state.pending === 'signup'}
          secondary={!value('name').trim() || !phonePattern.test(value('phone').trim()) || !value('password').trim()}
          onPress={() => void flow.signup({
            username: value('username'), confirm: value('confirm'), name: value('name'), phone: value('phone'), password: value('password'), year: value('year'), gender,
          })} />
      </>
    );
  }

  const reset = screen === 'reset';
  const submit = () => {
    const input = { new_password: value('password'), confirm_password: value('confirm') };
    if (reset) void flow.reset({ ...input, reset_token: otpValue });
    else void flow.change({ ...input, current_password: value('current') });
  };
  return (
    <>
      {reset ? (
        <>
          <Feedback>Nhập mã SMS cho số {state.phone}.</Feedback>
          {state.qaCode && <Feedback>Mã SMS mô phỏng · {state.qaCode}</Feedback>}
          {field('otp', 'Mã xác thực sáu chữ số', {
            keyboardType: 'number-pad', maxLength: 6, autoFocus: true, value: otpValue, secureTextEntry: true,
            onChangeText: (text) => setOtp({ value: text, version: state.codeVersion }),
          })}
        </>
      ) : password('current', 'Mật khẩu hiện tại', true)}
      {password('password', 'Mật khẩu mới')}
      {password('confirm', 'Xác nhận mật khẩu mới')}
      <Action label={titles[screen]} disabled={disabled} pending={state.pending === screen}
        secondary={!value('password').trim() || value('password') !== value('confirm')
          || (reset ? !/^\d{6}$/.test(otpValue) : !value('current').trim())} onPress={submit} />
      {reset && <Action label="Yêu cầu mã mới" secondary disabled={disabled} pending={state.pending === 'forgot'}
        onPress={() => void flow.forgot(state.phone ?? '')} />}
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 36, fontWeight: '800' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, gap: 16, borderWidth: 1, borderColor: colors.divider },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  input: { color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10, minHeight: 52,
    paddingHorizontal: 12, fontSize: 17 },
  invalid: { borderColor: colors.error },
});
