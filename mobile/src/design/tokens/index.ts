export const colors = {
  online: '#15743D', onlineSurface: '#E2F7E9', offlineSurface: '#FDE9EB',
  canvas: '#F4F8F7', surface: '#FFFFFF', surfaceMuted: '#E9F2F0',
  ink: '#193937', inkMuted: '#476462',
  primary: '#006E69', primaryPressed: '#005551', selected: '#E1F7F2',
  danger: '#B72936', dangerPressed: '#921E29', onStrong: '#FFFFFF',
  divider: '#DAE7E5', disabled: '#526D6A', disabledSurface: '#E5E7E7',
  scrim: 'rgba(25,57,55,0.48)',
} as const;

export const space = { gap: 8, padding: 16, group: 24, section: 32 } as const;
export const radius = { control: 12, card: 16, sheet: 24, pill: 999 } as const;
export const sizes = { target: 52, icon: 24, stroke: 1.8, focus: 2, column: 680 } as const;
export const shadows = {
  flat: { elevation: 0 },
  card: {
    elevation: 1, shadowColor: colors.ink, shadowOpacity: 0.06,
    shadowRadius: 10, shadowOffset: { width: 0, height: 2 },
  },
  pill: {
    elevation: 2, shadowColor: colors.ink, shadowOpacity: 0.08,
    shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  overlay: {
    elevation: 4, shadowColor: colors.ink, shadowOpacity: 0.12,
    shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
} as const;

export const typography = {
  question: { fontSize: 24, lineHeight: 36, fontWeight: '700', letterSpacing: -0.35 },
  compact: { fontSize: 22, lineHeight: 32, fontWeight: '700', letterSpacing: -0.25 },
  heading: { fontSize: 18, lineHeight: 27, fontWeight: '600', letterSpacing: -0.2 },
  action: { fontSize: 16, lineHeight: 24, fontWeight: '600', letterSpacing: -0.1 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400', letterSpacing: 0 },
  caption: { fontSize: 15, lineHeight: 22, fontWeight: '400', letterSpacing: 0.15 },
} as const;
