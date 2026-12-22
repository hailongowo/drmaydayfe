import { useContext, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { family, FontsReady } from '@/design/Fonts';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space, typography } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';
import { FieldLabel } from './FieldLabel';

export type FieldProps = {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  required?: boolean;
  value: string;
  onChange: (text: string) => void;
  error?: string;
  invalid?: boolean;
  disabled?: boolean;
  icon?: IconName;
  trailing?: ReactNode;
  secure?: boolean;
  secret?: boolean;
} & Pick<TextInputProps, 'keyboardType' | 'returnKeyType' | 'onSubmitEditing' | 'autoCapitalize' | 'maxLength' | 'multiline' | 'textContentType'>;

export function Field({ ref, label, required, value, onChange, error, invalid, disabled, icon, trailing,
  secure, secret, keyboardType, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const loaded = useContext(FontsReady);
  const accessory = Platform.OS === 'ios' && keyboardType &&
    ['decimal-pad', 'number-pad', 'phone-pad', 'numeric'].includes(keyboardType);
  return <View style={styles.group}>
    <FieldLabel text={label} required={required} />
    <View style={[styles.row, focused && styles.focus, error || invalid ? styles.error : null]}>
      {icon && <View style={{ paddingLeft: space.padding }}><Icon name={icon} /></View>}
      <TextInput {...input} ref={ref} accessibilityLabel={label} accessibilityHint={error}
        accessibilityState={{ disabled }} editable={!disabled} value={value} onChangeText={onChange}
        autoCorrect={false} secureTextEntry={secure} keyboardType={keyboardType}
        autoComplete={secret ? 'off' : undefined} importantForAutofill={secret ? 'no' : 'auto'}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        inputAccessoryViewButtonLabel={accessory ? 'Xong' : undefined}
        style={[styles.input, loaded && { fontFamily: family[400] }]} />
      {trailing}
    </View>
    {error && <TextBlock role="alert" tone="danger" text={error} />}
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: space.gap },
  row: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: colors.primary,
    backgroundColor: colors.surface, borderRadius: radius.control,
  },
  focus: { outlineWidth: sizes.focus, outlineColor: colors.primary, outlineOffset: 2 },
  error: { borderColor: colors.danger },
  input: { ...typography.body, flex: 1, minHeight: sizes.target, paddingHorizontal: space.padding, color: colors.ink },
});
