import Svg, { Circle, G, Path } from 'react-native-svg';

import { colors } from '../tokens';

export type BackgroundVariant = 'wave' | 'calm' | 'none';

export function ScreenBackgroundOverlay({ variant = 'wave' }: { variant?: BackgroundVariant }) {
  if (variant === 'none') return null;

  if (variant === 'calm') {
    return (
      <Svg
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        width="100%"
        height="100%"
        viewBox="0 0 390 844"
        preserveAspectRatio="none"
      >
        <Path
          fill={colors.selected}
          opacity={0.55}
          d="M0 0h390v76C290 124 140 36 0 98Z"
        />
        <Circle cx="352" cy="52" r="64" fill={colors.primary} opacity={0.05} />
        <Path
          fill={colors.selected}
          opacity={0.45}
          d="M0 788c125-44 252 30 390-36v92H0Z"
        />
        <Path
          fill="none"
          stroke={colors.primary}
          strokeWidth="1.5"
          opacity={0.1}
          d="M0 106C136 48 286 132 390 84"
        />
      </Svg>
    );
  }

  return (
    <Svg
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      width="100%"
      height="100%"
      viewBox="0 0 390 844"
      preserveAspectRatio="none"
    >
      <Path
        fill={colors.selected}
        opacity={0.6}
        d="M0 0h390v64C272 128 130 42 0 102Z"
      />
      <G fill="none" stroke={colors.primary} strokeLinejoin="round">
        <Path opacity={0.12} strokeWidth="1.5" d="M0 112C132 50 274 138 390 74" />
        <Path opacity={0.18} strokeWidth="1.8" d="M210 46h64l8-13 10 26 8-13h90" />
      </G>
      <Path
        fill={colors.selected}
        opacity={0.42}
        d="M0 804c138-64 246 24 390-50v90H0Z"
      />
    </Svg>
  );
}
