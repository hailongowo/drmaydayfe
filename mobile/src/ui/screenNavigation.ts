import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

export type Panel = {
  id?: string;
  back?: () => void;
  busy?: boolean;
  detail?: boolean;
  dirty?: boolean;
};

export const ScreenNavigation = createContext<null | ((panel: Panel) => () => void)>(null);

export function useScreenPanel(panel: Panel) {
  const register = useContext(ScreenNavigation);
  const action = useRef(panel.back);
  useLayoutEffect(() => { action.current = panel.back; }, [panel.back]);
  const { id, busy, detail, dirty, back } = panel;
  const hasBack = Boolean(back);
  useLayoutEffect(() => register?.({
    id, busy, detail, dirty, back: hasBack ? () => action.current?.() : undefined,
  }), [register, id, busy, detail, dirty, hasBack]);
}

export function confirmDiscard(proceed: () => void) {
  Alert.alert('Rời biểu mẫu?', 'Nội dung chưa lưu sẽ bị mất.', [
    { text: 'Tiếp tục chỉnh sửa', style: 'cancel' },
    { text: 'Rời biểu mẫu', style: 'destructive', onPress: proceed },
  ]);
}

export const ScreenMemory = createContext<Map<string, unknown> | undefined>(undefined);

export function useRememberedState<T>(key: string, initial: T) {
  const memory = useContext(ScreenMemory);
  const [value, setValue] = useState<T>(() => memory?.has(key) ? memory.get(key) as T : initial);
  useLayoutEffect(() => { memory?.set(key, value); }, [memory, key, value]);
  return [value, setValue] as const;
}
