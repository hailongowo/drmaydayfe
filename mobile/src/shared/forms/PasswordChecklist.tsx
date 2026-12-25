import { StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

type Rule = {
  key: string;
  label: string;
  passed: boolean;
};

export function evaluatePasswordStrength(password: string): Rule[] {
  return [
    { key: 'length', label: 'Từ 8 đến 72 ký tự', passed: password.length >= 8 && password.length <= 72 },
    { key: 'lower', label: 'Có ít nhất 1 chữ thường (a–z)', passed: /[a-z]/.test(password) },
    { key: 'upper', label: 'Có ít nhất 1 chữ hoa (A–Z)', passed: /[A-Z]/.test(password) },
    { key: 'digit', label: 'Có ít nhất 1 chữ số (0–9)', passed: /\d/.test(password) },
  ];
}

export function PasswordChecklist({ password }: { password: string }) {
  const rules = evaluatePasswordStrength(password);
  return (
    <View style={styles.box}>
      <TextBlock variant="caption" tone="primary" text="Tiêu chí mật khẩu mạnh" />
      {rules.map(rule => (
        <View key={rule.key} style={styles.row}>
          <Icon
            name={rule.passed ? 'check-circle' : 'info'}
            color={rule.passed ? colors.online : colors.disabled}
            size={16}
          />
          <TextBlock
            variant="caption"
            tone={rule.passed ? 'online' : 'ink'}
            text={rule.label}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 6,
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
});
