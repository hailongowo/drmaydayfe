import { useContext } from 'react';
import { StyleSheet, Text } from 'react-native';

import { family, FontsReady } from '@/design/Fonts';
import { colors, typography } from '@/design/tokens';

export type FieldLabelProps = {
  text: string;
  required?: boolean;
  variant?: 'body' | 'action';
};

export function FieldLabel({ text, required = false, variant = 'body' }: FieldLabelProps) {
  const loaded = useContext(FontsReady);
  const { fontWeight, ...metrics } = typography[variant];

  return (
    <Text
      accessible
      allowFontScaling
      accessibilityRole="text"
      style={[
        metrics,
        loaded ? { fontFamily: family[fontWeight] } : { fontWeight },
        styles.base,
      ]}
    >
      {text}
      {required && (
        <>
          {' ('}
          <Text style={styles.star}>*</Text>
          {')'}
        </>
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    color: colors.ink,
    textAlign: 'left',
  },
  star: {
    color: colors.danger,
  },
});
