import { colors, sizes, space, typography } from './index';

function luminance(hex: string) {
  const [red, green, blue] = [1, 3, 5].map(index => {
    const c = parseInt(hex.slice(index, index + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test.each([colors.primary, colors.danger, colors.ink, colors.inkMuted, colors.disabled])('%s meets text and outline contrast', tone => {
  for (const surface of [colors.surface, colors.canvas, colors.onStrong, colors.selected]) {
    expect((luminance(surface) + 0.05) / (luminance(tone) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
});

test('logical targets and spacing leave room for Vietnamese marks', () => {
  expect(sizes.target).toBeGreaterThanOrEqual(52);
  for (const { fontSize, lineHeight } of Object.values(typography)) {
    expect(fontSize).toBeGreaterThanOrEqual(15);
    expect(lineHeight / fontSize).toBeGreaterThanOrEqual(1.45);
  }
});

test('inactive actions retain legible labels and visible outlines', () => {
  expect((luminance(colors.disabledSurface) + 0.05) / (luminance(colors.ink) + 0.05)).toBeGreaterThan(4.5);
  expect((luminance(colors.disabledSurface) + 0.05) / (luminance(colors.disabled) + 0.05)).toBeGreaterThan(3);
});

test('spacing tokens strictly follow an 8px grid', () => {
  for (const value of Object.values(space)) {
    expect(value).toBeGreaterThan(0);
    expect(value % 8).toBe(0);
  }
});
