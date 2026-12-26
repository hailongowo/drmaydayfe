import { useContext, useEffect, type Ref } from 'react';
import { type HostInstance, type StyleProp, type TextStyle, AccessibilityInfo, Platform, Text, useWindowDimensions } from 'react-native';

import { family, FontsReady } from '@/design/Fonts';
import { colors, typography } from '@/design/tokens';

export type TextBlockProps = {
  text: string;
  variant?: keyof typeof typography;
  tone?: 'ink' | 'inkMuted' | 'primary' | 'danger' | 'onStrong' | 'online' | 'disabled';
  role?: 'text' | 'header' | 'alert';
  announce?: boolean;
  tabular?: boolean;
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
  ref?: Ref<HostInstance>;
};

export function TextBlock({ text, variant = 'body', tone = 'ink', role = 'text',
  announce = role === 'alert', tabular = false, numberOfLines, style, ref }: TextBlockProps) {
  const loaded = useContext(FontsReady);
  const { width, fontScale } = useWindowDimensions();
  const { fontWeight, ...metrics } = typography[variant === 'question' && width / fontScale < 360 ? 'compact' : variant];
  useEffect(() => {
    if (announce && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [announce, text]);

  return <Text ref={ref} accessible allowFontScaling accessibilityRole={role}
    numberOfLines={numberOfLines}
    accessibilityLiveRegion={announce ? role === 'alert' ? 'assertive' : 'polite' : 'none'}
    style={[metrics, loaded ? { fontFamily: family[fontWeight] } : { fontWeight },
      tabular && { fontVariant: ['tabular-nums'] },
      { color: colors[tone], textAlign: 'left' },
      style]}>{text}</Text>;
}
