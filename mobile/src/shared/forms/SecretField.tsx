import { useState } from 'react';

import { colors, radius, sizes } from '@/design/tokens';
import { EyeMorphIcon } from '@/shared/motion/MorphingIcons';
import { PressableScale } from '@/shared/motion/PressableScale';
import { Field, type FieldProps } from './Field';

export type SecretFieldProps = Pick<FieldProps, 'ref' | 'label' | 'required' | 'value' | 'onChange' | 'disabled' | 'error' | 'invalid' | 'onSubmitEditing' | 'returnKeyType' | 'textContentType'>;

export function SecretField(props: SecretFieldProps) {
  const [visible, reveal] = useState(false);
  if (props.disabled && visible) reveal(false);
  return <Field {...props} onChange={value => {
    if (!value) reveal(false);
    props.onChange(value);
  }} autoCapitalize="none" icon="lock" secret secure={!visible || props.disabled}
    trailing={<PressableScale scaleTo={0.9} accessibilityRole="button" accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
      onPress={() => reveal(!visible)} disabled={props.disabled}
      style={({ pressed }) => ({
        height: sizes.target, width: sizes.target, alignItems: 'center', justifyContent: 'center',
        borderRadius: radius.control, backgroundColor: pressed ? colors.selected : colors.surface,
      })}>
      <EyeMorphIcon slashed={visible} />
    </PressableScale>} />;
}
