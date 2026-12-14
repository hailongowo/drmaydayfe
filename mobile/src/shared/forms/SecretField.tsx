import { useState } from 'react';
import { Pressable } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes } from '@/design/tokens';
import { Field, type FieldProps } from './Field';

export type SecretFieldProps = Pick<FieldProps, 'ref' | 'label' | 'value' | 'onChange' | 'disabled' | 'error' | 'invalid' | 'onSubmitEditing' | 'returnKeyType'>;

export function SecretField(props: SecretFieldProps) {
  const [visible, reveal] = useState(false);
  if (props.disabled && visible) reveal(false);
  return <Field {...props} onChange={value => {
    if (!value) reveal(false);
    props.onChange(value);
  }} autoCapitalize="none" icon="lock" secret secure={!visible || props.disabled}
    trailing={<Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
      onPress={() => reveal(!visible)} disabled={props.disabled}
      style={({ pressed }) => ({
        height: sizes.target, width: sizes.target, alignItems: 'center', justifyContent: 'center',
        borderRadius: radius.control, backgroundColor: pressed ? colors.selected : colors.surface,
      })}>
      <Icon name={visible ? 'eye-off' : 'eye'} />
    </Pressable>} />;
}
