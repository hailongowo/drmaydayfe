import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { colors, sizes } from '../tokens';

// Native paths from docs/assets/svg. Labels belong to the surrounding controls.
const glyphs = {
  'camera': <Path d="M2 7h5l2-3h6l2 3h5v14H2Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0" />,
  'clipboard': <Path d="M7 4H4v18h16V4h-3 M8 2h8v5H8Z M8 12h8M8 16h6" />,
  'heart-pulse': <Path d="M12 21C-9 7 6-2 12 6 18-2 33 7 12 21Z M3 12h5l2-3 3 6 2-3h6" />,
  'image': <Path d="M2 4h20v16H2Z M3 17l6-6 6 6 3-3 4 4 M17 9a1 1 0 1 0-2 0 1 1 0 1 0 2 0" />,
  'journal': <Path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15" />,
  'person': <Path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 1 1 16 0Z" />,
  'phone': <Path d="M3 3h5l2 5-3 3q2 4 6 6l3-3 5 2v5Q5 23 3 3Z" />,
  'shield-check': <Path d="M12 2 3 6v6q1 7 9 10 8-3 9-10V6Z M8 12l3 3 5-6" />,
  'staff-id': (
    <G>
      <Rect x="2" y="5" width="20" height="15" rx="3" />
      <Circle cx="8.5" cy="11" r="2" />
      <Path d="M5 16.5a4 4 0 0 1 7 0M15 10h4m-4 4h3" />
    </G>
  ),
  'lock': (
    <G>
      <Rect x="4" y="10" width="16" height="11" rx="3" />
      <Path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2" />
    </G>
  ),
  'eye': (
    <G>
      <Path d="M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Z" />
      <Circle cx="12" cy="12" r="3.25" />
    </G>
  ),
  'eye-off': (
    <G>
      <Path d="M3 3l18 18M9 5.5Q10.4 5 12 5q6 0 10 7-1.1 2-2.7 3.6M6 6.9Q3.7 8.8 2 12q4 7 10 7 3.2 0 5.9-1.9M9.7 9.7a3.25 3.25 0 0 0 4.6 4.6" />
    </G>
  ),
  'arrow-right': <Path d="M14 5l7 7-7 7M3 12h18" />,
  'arrow-left': (
    <G>
      <Path d="M10 5l-7 7 7 7M3 12h18" />
    </G>
  ),
  'alert-circle': (
    <G>
      <Circle cx="12" cy="12" r="9.5" />
      <Path d="M12 7v6m0 3.5v.1" />
    </G>
  ),
};

export type IconName = keyof typeof glyphs;

export function Icon({ name, color = colors.primary }: { name: IconName; color?: string }) {
  return (
    <Svg accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" width={sizes.icon} height={sizes.icon} viewBox="0 0 24 24"
      fill="none" stroke={color} strokeWidth={sizes.stroke} strokeLinecap="round" strokeLinejoin="round">
      {glyphs[name]}
    </Svg>
  );
}
