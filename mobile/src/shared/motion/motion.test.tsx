import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ExpandableCard } from './ExpandableCard';
import { CheckMorphIcon, ChevronMorphIcon, EyeMorphIcon } from './MorphingIcons';
import { PressableScale } from './PressableScale';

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
