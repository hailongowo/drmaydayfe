import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { findNodeHandle, Keyboard, ScrollView, TextInput, type TextInputProps } from 'react-native';
import type { ComponentRef, Ref } from 'react';
import { formatVietnameseDate, toIsoDateInput } from './vietnameseDate';

export const InputFocus = createContext<((target: number) => void) | undefined>(undefined);

export function useKeyboardScroll() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const focused = useRef<number | undefined>(undefined);
  const scrollOffset = useRef(0);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const revealInput = useCallback((target: number) => {
    focused.current = target;
    const keyboard = Keyboard.metrics();
    if (!keyboard) return;
    requestAnimationFrame(() => {
      const field = TextInput.State.currentlyFocusedInput();
      const viewport = scroll.current;
      if (!field || !viewport || focused.current !== target || findNodeHandle(field) !== target) return;
      viewport.measureInWindow((_left, top, _width, height) => {
        field.measureInWindow((_x, y, _fieldWidth, fieldHeight) => {
          if (focused.current !== target || !Keyboard.isVisible()) return;
          const bottom = Math.min(top + height, keyboard.screenY) - 48;
          const visibleFieldHeight = Math.min(fieldHeight, Math.max(0, bottom - top));
          const covered = y + visibleFieldHeight - bottom;
          if (covered > 0) viewport.scrollTo({ y: scrollOffset.current + covered, animated: true });
        });
      });
    });
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
      if (focused.current !== undefined) revealInput(focused.current);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, [revealInput]);
  return { scroll, scrollOffset, revealInput, keyboardVisible };
}

export function FocusedInput({ onFocus, ref, calendarDate, value, onChangeText, ...props }: TextInputProps & {
  ref?: Ref<ComponentRef<typeof TextInput>>; calendarDate?: boolean;
}) {
  const reveal = useContext(InputFocus);
  const display = calendarDate && value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatVietnameseDate(value) : value;
  return <TextInput {...props} ref={ref} value={display}
    onChangeText={calendarDate ? (text) => onChangeText?.(toIsoDateInput(text)) : onChangeText}
    onFocus={(event) => {
    onFocus?.(event);
    reveal?.(event.nativeEvent.target);
  }} />;
}
