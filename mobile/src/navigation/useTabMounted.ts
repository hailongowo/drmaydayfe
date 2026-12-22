import { useState } from 'react';

/**
 * Lazily mounts a tab on first focus and keeps it mounted across tab switches
 * within the same session generation so revisiting a tab does not flicker or reload.
 * Resets cleanly whenever the session generation changes.
 */
export function useTabMounted(focused: boolean, generation: number): boolean {
  const [state, setState] = useState(() => ({ generation, mounted: focused }));
  if (state.generation !== generation) {
    setState({ generation, mounted: focused });
    return focused;
  }
  if (focused && !state.mounted) {
    setState({ generation, mounted: true });
    return true;
  }
  return state.mounted;
}
