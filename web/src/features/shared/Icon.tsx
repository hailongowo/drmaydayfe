import type { CSSProperties, ReactNode } from 'react';

const glyphs = {
  clipboard: <path d="M7 4H4v18h16V4h-3 M8 2h8v5H8Z M8 12h8M8 16h6" />,
  stethoscope: (
    <g>
      <path d="M5 3v6a5 5 0 0 0 10 0V3M3 3h4M13 3h4M10 14v3a4 4 0 0 0 8 0v-2" />
      <circle cx="18" cy="13" r="2" />
    </g>
  ),
  'heart-pulse': <path d="M12 21C-9 7 6-2 12 6 18-2 33 7 12 21Z M3 12h5l2-3 3 6 2-3h6" />,
  image: <path d="M2 4h20v16H2Z M3 17l6-6 6 6 3-3 4 4 M17 9a1 1 0 1 0-2 0 1 1 0 1 0 2 0" />,
  person: <path d="M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 1 1 16 0Z" />,
  'staff-id': (
    <g>
      <rect x="2" y="5" width="20" height="15" rx="3" />
      <circle cx="8.5" cy="11" r="2" />
      <path d="M5 16.5a4 4 0 0 1 7 0M15 10h4m-4 4h3" />
    </g>
  ),
  lock: (
    <g>
      <rect x="4" y="10" width="16" height="11" rx="3" />
      <path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2" />
    </g>
  ),
  eye: (
    <g>
      <path d="M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Z" />
      <circle cx="12" cy="12" r="3.25" />
    </g>
  ),
  'eye-off': (
    <path d="M3 3l18 18M9 5.5Q10.4 5 12 5q6 0 10 7-1.1 2-2.7 3.6M6 6.9Q3.7 8.8 2 12q4 7 10 7 3.2 0 5.9-1.9M9.7 9.7a3.25 3.25 0 0 0 4.6 4.6" />
  ),
  'alert-circle': (
    <g>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 7v6m0 3.5v.1" />
    </g>
  ),
  refresh: (
    <g>
      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <path d="M21 3v5h-5" />
    </g>
  ),
  'chevron-left': <path d="M15 6l-6 6 6 6" />,
  'chevron-right': <path d="M9 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M18 6L6 18M6 6l12 12" />,
  check: <path d="M5 13l4 4L19 7" />,
  'check-circle': (
    <g>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5.5" />
    </g>
  ),
  info: (
    <g>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 16v-4m0-4h.01" />
    </g>
  ),
  edit: <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />,
  trash: <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />,
  save: (
    <g>
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M17 21v-8H7v8M7 3v5h8" />
    </g>
  ),
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  search: (
    <g>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.35-4.35" />
    </g>
  ),
  calendar: (
    <g>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </g>
  ),
  clock: (
    <g>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </g>
  ),
  pill: (
    <path d="M10.5 20.5 20.5 10.5a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7" />
  ),
  flask: (
    <path d="M9 3h6M10 3v5.5L4.5 19a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 8.5V3M7.5 15h9" />
  ),
  bell: (
    <g>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </g>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  dashboard: (
    <g>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
    </g>
  ),
  users: (
    <g>
      <circle cx="9" cy="7.5" r="3.25" />
      <path d="M3 19.5a6 6 0 0 1 12 0" />
      <circle cx="16.5" cy="8.5" r="2.5" />
      <path d="M16.5 13.5a4.5 4.5 0 0 1 4.5 4.5v1.5" />
    </g>
  ),
  shield: <path d="M12 3l7.5 3v6c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V6L12 3Z M9 12l2 2 4-4" />,
  building: (
    <g>
      <path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M2 21h20M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-5h4v5" />
    </g>
  ),
  book: (
    <g>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5v-13Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20" />
    </g>
  ),
  'file-text': (
    <g>
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" />
      <path d="M14 3v6h6M8 13h8M8 17h5" />
    </g>
  ),
  'arrow-right': <path d="M5 12h14M13 6l6 6-6 6" />,
  'arrow-up': <path d="M12 19V5M6 11l6-6 6 6" />,
  'arrow-down': <path d="M12 5v14M6 13l6 6 6-6" />,
  circle: <circle cx="12" cy="12" r="9.5" />,
  sparkles: (
    <path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3ZM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
  ),
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  copy: (
    <g>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </g>
  ),
  'rotate-ccw': (
    <g>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </g>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof glyphs;

export function Icon({
  name,
  size = 18,
  color = 'currentColor',
  style,
}: {
  name: IconName;
  size?: number;
  color?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle', ...style }}
    >
      {glyphs[name]}
    </svg>
  );
}
