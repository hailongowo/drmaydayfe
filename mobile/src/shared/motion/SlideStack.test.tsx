import { fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SlideStack, type SlideLayer } from './SlideStack';

function StatefulBase({ onOpenChild, onMount }: { onOpenChild: () => void; onMount: () => void }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    onMount();
  }, [onMount]);
  return (
    <View>
      <Text>{`Base count: ${count}`}</Text>
      <Pressable accessibilityRole="button" onPress={() => setCount(n => n + 1)}>
        <Text>Tăng</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onOpenChild}>
        <Text>Mở trang con</Text>
      </Pressable>
    </View>
  );
}

function Harness({ onBaseMount }: { onBaseMount: () => void }) {
  const [open, setOpen] = useState(false);
  const layers: SlideLayer[] = open
    ? [
        {
          key: 'child',
          content: (
            <View>
              <Text>Trang con</Text>
              <Pressable accessibilityRole="button" onPress={() => setOpen(false)}>
                <Text>Quay lại</Text>
              </Pressable>
            </View>
          ),
        },
      ]
    : [];

  return (
    <SlideStack
      base={<StatefulBase onOpenChild={() => setOpen(true)} onMount={onBaseMount} />}
      layers={layers}
    />
  );
}

test('SlideStack keeps base screen mounted and preserves state when returning from pushed screen', async () => {
  const onBaseMount = jest.fn();
  await render(<Harness onBaseMount={onBaseMount} />);

  expect(onBaseMount).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Base count: 0')).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Tăng' }));
  expect(screen.getByText('Base count: 1')).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Mở trang con' }));
  expect(screen.getByText('Trang con')).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Quay lại' }));
  expect(screen.queryByText('Trang con')).toBeNull();
  expect(screen.getByText('Base count: 1')).toBeVisible();
  expect(onBaseMount).toHaveBeenCalledTimes(1);
});
