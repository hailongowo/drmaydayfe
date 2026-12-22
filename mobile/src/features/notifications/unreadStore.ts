import { useSyncExternalStore } from 'react';

type UnreadState = {
  owner: number | null;
  count: number;
};

let state: UnreadState = { owner: null, count: 0 };
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function setUnreadNotificationsCount(owner: number | null, count: number) {
  const safeCount = Math.max(0, Math.floor(count));
  if (state.owner === owner && state.count === safeCount) return;
  state = { owner, count: safeCount };
  emit();
}

export function clearUnreadNotificationsCount() {
  if (state.owner === null && state.count === 0) return;
  state = { owner: null, count: 0 };
  emit();
}

export function formatUnreadBadge(count: number): string | null {
  if (count <= 0) return null;
  return count >= 9 ? '9+' : String(count);
}

export function useUnreadNotificationsCount(owner: number | null): number {
  const snapshot = useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
  if (owner === null || snapshot.owner !== owner) return 0;
  return snapshot.count;
}
