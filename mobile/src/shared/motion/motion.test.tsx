import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { formatUnreadBadge } from '@/features/notifications/unreadStore';
import { ExpandableCard } from './ExpandableCard';
import { CheckMorphIcon, ChevronMorphIcon, EyeMorphIcon } from './MorphingIcons';
import { PressableScale } from './PressableScale';
import { appleSpring, projectMomentum, rubberband, SPRINGS } from './springs';

test('PressableScale fires onPress and respects disabled state', async () => {
  const onPress = jest.fn();
  const { rerender } = await render(
    <PressableScale accessibilityRole="button" accessibilityLabel="Lưu" onPress={onPress}>
      <Text>Lưu</Text>
    </PressableScale>,
  );

  const button = screen.getByRole('button', { name: 'Lưu' });
  await fireEvent(button, 'pressIn');
  await fireEvent(button, 'pressOut');
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);

  await rerender(
    <PressableScale accessibilityRole="button" accessibilityLabel="Lưu" disabled onPress={onPress}>
      <Text>Lưu</Text>
    </PressableScale>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('ExpandableCard toggles expanded state and reveals content', async () => {
  const onToggle = jest.fn();
  const { rerender } = await render(
    <ExpandableCard
      expanded={false}
      onToggle={onToggle}
      accessibilityLabel="Chu kỳ #1"
      header={<Text>Chu kỳ #1</Text>}
    >
      <Text>Chi tiết chu kỳ</Text>
    </ExpandableCard>,
  );

  const header = screen.getByRole('button', { name: 'Chu kỳ #1' });
  expect(header.props.accessibilityState).toEqual({ expanded: false });
  expect(screen.queryByText('Chi tiết chu kỳ')).toBeNull();

  await fireEvent.press(header);
  expect(onToggle).toHaveBeenCalledTimes(1);

  await rerender(
    <ExpandableCard
      expanded
      onToggle={onToggle}
      accessibilityLabel="Chu kỳ #1"
      header={<Text>Chu kỳ #1</Text>}
    >
      <Text>Chi tiết chu kỳ</Text>
    </ExpandableCard>,
  );

  expect(screen.getByRole('button', { name: 'Chu kỳ #1' }).props.accessibilityState).toEqual({ expanded: true });
  expect(screen.getByText('Chi tiết chu kỳ')).toBeTruthy();
});

test('morphing icons render cleanly in both states', async () => {
  const { rerender } = await render(
    <>
      <EyeMorphIcon slashed={false} />
      <ChevronMorphIcon expanded={false} />
      <CheckMorphIcon checked={false} />
    </>,
  );

  await rerender(
    <>
      <EyeMorphIcon slashed />
      <ChevronMorphIcon expanded />
      <CheckMorphIcon checked />
    </>,
  );
});

test('Apple spring physics helpers compute critically damped springs, momentum projection, and rubber-banding', () => {
  const critical = appleSpring(1.0, 0.35, { overshootClamping: true });
  expect(critical.mass).toBe(1);
  expect(critical.overshootClamping).toBe(true);
  // Critical damping: c ≈ 2 * sqrt(k * m)
  expect(critical.damping).toBeCloseTo(2 * Math.sqrt(critical.stiffness), 0);
  expect(SPRINGS.ui.overshootClamping).toBe(true);
  expect(SPRINGS.sheet.overshootClamping).toBeUndefined();

  // Momentum projection scales linearly with velocity and preserves sign
  expect(projectMomentum(0)).toBe(0);
  expect(projectMomentum(1000, 0.99)).toBeCloseTo(99, 1);
  expect(projectMomentum(-1000, 0.99)).toBeCloseTo(-99, 1);

  // Rubber-band resists progressively and never exceeds dimension
  expect(rubberband(0, 300)).toBe(0);
  const small = rubberband(50, 300);
  const large = rubberband(500, 300);
  expect(small).toBeGreaterThan(0);
  expect(small).toBeLessThan(50);
  expect(large).toBeGreaterThan(small);
  expect(large).toBeLessThan(300);
  expect(rubberband(-50, 300)).toBeCloseTo(-small, 5);
});

test('formatUnreadBadge formats 0, 1..8, and 9+ correctly', () => {
  expect(formatUnreadBadge(0)).toBeNull();
  expect(formatUnreadBadge(-1)).toBeNull();
  expect(formatUnreadBadge(1)).toBe('1');
  expect(formatUnreadBadge(8)).toBe('8');
  expect(formatUnreadBadge(9)).toBe('9+');
  expect(formatUnreadBadge(24)).toBe('9+');
});
