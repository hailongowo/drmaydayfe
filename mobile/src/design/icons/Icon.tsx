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
  'refresh': (
    <G>
      <Path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <Path d="M21 3v5h-5" />
    </G>
  ),
  'chevron-down': <Path d="M6 9l6 6 6-6" />,
  'chevron-up': <Path d="M18 15l-6-6-6 6" />,
  'chevron-right': <Path d="M9 6l6 6-6 6" />,
  'plus': <Path d="M12 5v14M5 12h14" />,
  'minus': <Path d="M5 12h14" />,
  'close': <Path d="M18 6L6 18M6 6l12 12" />,
  'check': <Path d="M5 13l4 4L19 7" />,
  'check-circle': (
    <G>
      <Circle cx="12" cy="12" r="9.5" />
      <Path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
    </G>
  ),
  'info': (
    <G>
      <Circle cx="12" cy="12" r="9.5" />
      <Path d="M12 16v-4m0-4h.01" />
    </G>
  ),
  'edit': (
    <G>
      <Path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </G>
  ),
  'trash': (
    <G>
      <Path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />
    </G>
  ),
  'save': (
    <G>
      <Path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <Path d="M17 21v-8H7v8M7 3v5h8" />
    </G>
  ),
  'logout': (
    <G>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
    </G>
  ),
  'filter': <Path d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" />,
  'search': (
    <G>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M21 21l-4.35-4.35" />
    </G>
  ),
  'calendar': (
    <G>
      <Rect x="3" y="5" width="18" height="16" rx="2" />
      <Path d="M16 3v4M8 3v4M3 10h18" />
    </G>
  ),
  'clock': (
    <G>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </G>
  ),
  'pill': (
    <G>
      <Path d="M10.5 20.5 20.5 10.5a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7" />
    </G>
  ),
  'stethoscope': (
    <G>
      <Path d="M4 3v5a5 5 0 0 0 10 0V3M9 13v3a5 5 0 0 0 10 0v-2" />
      <Circle cx="19" cy="12" r="2" />
    </G>
  ),
  'thermometer': (
    <G>
      <Path d="M14 14.76V5a2 2 0 0 0-4 0v9.76a4 4 0 1 0 4 0Z" />
      <Path d="M12 18h.01" />
    </G>
  ),
  'activity': <Path d="M2 12h4l3-7 5 14 3-7h5" />,
  'flask': (
    <G>
      <Path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.75 3h10.5A2 2 0 0 0 19 18l-5-9V3" />
      <Path d="M7.5 14h9" />
    </G>
  ),
  'user-plus': (
    <G>
      <Circle cx="9" cy="7" r="4" />
      <Path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6" />
    </G>
  ),
  'key': (
    <G>
      <Circle cx="7.5" cy="15.5" r="4.5" />
      <Path d="M10.8 12.2 20 3M17 6l2 2M14.5 8.5l2 2" />
    </G>
  ),
  'map-pin': (
    <G>
      <Path d="M12 21s-7-5.5-7-11a7 7 0 1 1 14 0c0 5.5-7 11-7 11Z" />
      <Circle cx="12" cy="10" r="2.5" />
    </G>
  ),
  'folder': <Path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z" />,
  'zoom-in': (
    <G>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M21 21l-4.35-4.35M11 8v6M8 11h6" />
    </G>
  ),
  'zoom-out': (
    <G>
      <Circle cx="11" cy="11" r="7" />
      <Path d="M21 21l-4.35-4.35M8 11h6" />
    </G>
  ),
  'compare': (
    <G>
      <Rect x="3" y="4" width="18" height="16" rx="2" />
      <Path d="M12 4v16" />
    </G>
  ),
  'building': (
    <G>
      <Rect x="4" y="3" width="16" height="18" rx="2" />
      <Path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3" />
    </G>
  ),
  'sliders': (
    <G>
      <Path d="M4 7h16M4 17h16" />
      <Circle cx="9" cy="7" r="2" />
      <Circle cx="15" cy="17" r="2" />
    </G>
  ),
  'bell': (
    <G>
      <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <Path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </G>
  ),
  'home': (
    <G>
      <Path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1Z" />
    </G>
  ),
};

export type IconName = keyof typeof glyphs;

export function Icon({ name, color = colors.primary, size = sizes.icon }: { name: IconName; color?: string; size?: number }) {
  return (
    <Svg accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke={color} strokeWidth={sizes.stroke} strokeLinecap="round" strokeLinejoin="round">
      {glyphs[name]}
    </Svg>
  );
}
