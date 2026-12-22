import { type CSSProperties } from 'react';

const SLASH_LENGTH = 26;
const CHECK_LENGTH = 22;

/**
 * Eye icon that smoothly morphs between visible (eye) and hidden (eye-off)
 * by drawing/retracting a diagonal cutout slash and subtly adjusting the pupil.
 * Ported from mobile/src/shared/motion/MorphingIcons.tsx.
 */
export function EyeMorphIcon({
  slashed,
  color = 'currentColor',
  surfaceColor = 'var(--surface-tint, #edf5f4)',
  size = 18,
}: {
  slashed: boolean;
  color?: string;
  surfaceColor?: string;
  size?: number;
}) {
  const dashOffset = slashed ? 0 : SLASH_LENGTH;
  const pupilRadius = slashed ? 2.5 : 3.25;
  const slashOpacity = slashed ? 1 : 0;

  const lineStyle: CSSProperties = {
    transition: 'stroke-dashoffset 210ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease',
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="morph-svg"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <path
        d="M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r={pupilRadius}
        stroke={color}
        strokeWidth={1.8}
        style={{ transition: 'r 210ms cubic-bezier(0.22, 1, 0.36, 1)' }}
      />
      <line
        x1="3"
        y1="3"
        x2="21"
        y2="21"
        stroke={surfaceColor}
        strokeWidth={4.2}
        strokeLinecap="round"
        strokeDasharray={SLASH_LENGTH}
        strokeDashoffset={dashOffset}
        opacity={slashOpacity}
        style={lineStyle}
      />
      <line
        x1="3"
        y1="3"
        x2="21"
        y2="21"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeDasharray={SLASH_LENGTH}
        strokeDashoffset={dashOffset}
        opacity={slashOpacity}
        style={lineStyle}
      />
    </svg>
  );
}

/**
 * Chevron icon that smoothly rotates 180 degrees between collapsed (down) and expanded (up).
 * Ported from mobile/src/shared/motion/MorphingIcons.tsx.
 */
export function ChevronMorphIcon({
  expanded,
  color = 'var(--pri, #006e69)',
  size = 20,
}: {
  expanded: boolean;
  color?: string;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`chevron-morph ${expanded ? 'expanded' : ''}`}
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/**
 * Checkmark icon that draws its stroke when checked.
 * Ported from mobile/src/shared/motion/MorphingIcons.tsx.
 */
export function CheckMorphIcon({
  checked,
  color = 'currentColor',
  size = 14,
}: {
  checked: boolean;
  color?: string;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="morph-svg"
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      <path
        d="M5 13l4 4L19 7"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_LENGTH}
        strokeDashoffset={checked ? 0 : CHECK_LENGTH}
        opacity={checked ? 1 : 0}
        style={{
          transition: 'stroke-dashoffset 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 120ms ease',
        }}
      />
    </svg>
  );
}
