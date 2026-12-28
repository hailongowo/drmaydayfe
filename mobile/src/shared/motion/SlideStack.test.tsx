import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';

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

test('SlideStack edge swipe gesture scopes to left edge and only activates on rightward drag', async () => {
  const calls: Record<string, unknown[][]> = {};
  const makeTrackedGesture = () => {
    const g: Record<string, unknown> = {};
    for (const method of [
      'enabled', 'hitSlop', 'manualActivation', 'activeOffsetX', 'activeOffsetY', 'failOffsetX', 'failOffsetY',
      'onTouchesDown', 'onTouchesMove', 'onTouchesUp', 'onTouchesCancelled',
      'onBegin', 'onStart', 'onUpdate', 'onEnd', 'onFinalize',
    ]) {
      g[method] = (...args: unknown[]) => {
        (calls[method] ??= []).push(args);
        return g;
      };
    }
    return g;
  };
  const panSpy = jest.spyOn(Gesture, 'Pan').mockImplementation(makeTrackedGesture as never);
  try {
    await render(
      <SlideStack
        base={<Text>Base</Text>}
        layers={[{ key: 'detail', content: <Text>Detail</Text> }]}
        onPop={jest.fn()}
      />,
    );
    expect(calls.hitSlop).toEqual([[{ left: 0, width: 36 }]]);
    // Must be a single positive offset so vertical drags (translationX = 0) never activate edgePan.
    expect(calls.activeOffsetX).toEqual([[10]]);
    expect(calls.failOffsetX).toEqual([[-10]]);
    expect(calls.failOffsetY).toEqual([[[-18, 18]]]);
  } finally {
    panSpy.mockRestore();
  }
});

test('SlideStack swipe-back commits pop cleanly without snapping back or firing duplicate pop', async () => {
  const handlers: Record<string, (...args: unknown[]) => void> = {};
  const makeTrackedGesture = () => {
    const g: Record<string, unknown> = {};
    for (const method of [
      'enabled', 'hitSlop', 'manualActivation', 'activeOffsetX', 'activeOffsetY', 'failOffsetX', 'failOffsetY',
      'onTouchesDown', 'onTouchesMove', 'onTouchesUp', 'onTouchesCancelled',
      'onBegin', 'onStart', 'onUpdate', 'onEnd', 'onFinalize',
    ]) {
      g[method] = (...args: unknown[]) => {
        if (method.startsWith('on') && typeof args[0] === 'function') {
          handlers[method] = args[0] as (...a: unknown[]) => void;
        }
        return g;
      };
    }
    return g;
  };
  const panSpy = jest.spyOn(Gesture, 'Pan').mockImplementation(makeTrackedGesture as never);
  const onPop = jest.fn();
  try {
    await render(
      <SlideStack
        base={<Text>Base</Text>}
        layers={[{ key: 'detail', content: <Text>Detail</Text> }]}
        onPop={onPop}
      />,
    );
    await act(async () => {
      handlers.onBegin?.({ x: 12 });
      handlers.onStart?.();
      handlers.onUpdate?.({ translationX: 180 });
      handlers.onEnd?.({ translationX: 180, velocityX: 900 });
      handlers.onFinalize?.({}, true);
    });
    expect(onPop).toHaveBeenCalledTimes(1);
  } finally {
    panSpy.mockRestore();
  }
});
