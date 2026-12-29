import { getNetworkStateAsync, useNetworkState } from 'expo-network';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export const DEFAULT_OFFLINE_MESSAGE =
  'Thiết bị hiện không có kết nối mạng. Vui lòng kiểm tra kết nối và thử lại.';

const NETWORK_POLL_MS = 2000;

export type NetworkLike = {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
  type?: string | null;
};

export type OfflinePopupState = {
  visible: boolean;
  seq: number;
  detail?: string;
  afterModalClose?: boolean;
};

let state: OfflinePopupState = { visible: false, seq: 0 };
const listeners = new Set<() => void>();
let modalHostCount = 0;
const hostListeners = new Set<() => void>();
let networkSnapshot: NetworkLike | undefined;
const networkListeners = new Set<() => void>();

function emit() {
  listeners.forEach(listener => listener());
}

function emitHosts() {
  hostListeners.forEach(listener => listener());
}

function emitNetwork() {
  networkListeners.forEach(listener => listener());
}

export function registerOfflineModalHost(): () => void {
  modalHostCount += 1;
  emitHosts();
  let active = true;
  return () => {
    if (!active) return;
    active = false;
    modalHostCount = Math.max(0, modalHostCount - 1);
    emitHosts();
  };
}

export function subscribeOfflineModalHost(listener: () => void): () => void {
  hostListeners.add(listener);
  return () => {
    hostListeners.delete(listener);
  };
}

export function hasOfflineModalHost(): boolean {
  return modalHostCount > 0;
}

export function useHasOfflineModalHost(): boolean {
  return useSyncExternalStore(subscribeOfflineModalHost, hasOfflineModalHost);
}

export function isNetworkOffline(network: NetworkLike): boolean {
  return (
    network.isConnected === false ||
    network.isInternetReachable === false ||
    network.type === 'NONE'
  );
}

function sameNetwork(a?: NetworkLike, b?: NetworkLike): boolean {
  return (
    a?.isConnected === b?.isConnected &&
    a?.isInternetReachable === b?.isInternetReachable &&
    a?.type === b?.type
  );
}

export async function refreshLiveNetworkState(): Promise<NetworkLike | undefined> {
  if (process.env.NODE_ENV === 'test' || typeof getNetworkStateAsync !== 'function') return undefined;
  try {
    const next = await getNetworkStateAsync();
    if (!sameNetwork(networkSnapshot, next)) {
      networkSnapshot = next;
      emitNetwork();
    }
    return next;
  } catch {
    return undefined;
  }
}

export function useLiveNetworkState(): NetworkLike {
  const hookState = useNetworkState();
  const [polled, setPolled] = useState<{ base: NetworkLike; value: NetworkLike }>();

  useEffect(() => {
    if (process.env.NODE_ENV === 'test' || typeof getNetworkStateAsync !== 'function') return;
    let alive = true;
    const syncFromGlobal = () => {
      if (!alive || !networkSnapshot) return;
      const value = networkSnapshot;
      setPolled(prev => (prev?.base === hookState && sameNetwork(prev.value, value) ? prev : { base: hookState, value }));
    };
    networkListeners.add(syncFromGlobal);
    const poll = async () => {
      const next = await refreshLiveNetworkState();
      if (!alive || !next) return;
      setPolled(prev => (prev?.base === hookState && sameNetwork(prev.value, next) ? prev : { base: hookState, value: next }));
    };
    void poll();
    const timer = setInterval(() => {
      void poll();
    }, NETWORK_POLL_MS);
    return () => {
      alive = false;
      networkListeners.delete(syncFromGlobal);
      clearInterval(timer);
    };
  }, [hookState]);

  return polled && polled.base === hookState ? polled.value : hookState;
}

export function subscribeOfflinePopup(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getOfflinePopupSnapshot(): OfflinePopupState {
  return state;
}

export function showOfflinePopup(
  detail?: string,
  options?: { afterModalClose?: boolean },
): void {
  state = {
    visible: true,
    seq: state.seq + 1,
    detail,
    afterModalClose: options?.afterModalClose,
  };
  emit();
}

export function hideOfflinePopup(): void {
  if (!state.visible && state.detail === undefined && !state.afterModalClose) return;
  state = { visible: false, seq: state.seq };
  emit();
}

export function resetOfflinePopup(): void {
  hideOfflinePopup();
}

export function useOffline(): boolean {
  const network = useLiveNetworkState();
  return isNetworkOffline(network);
}

export function useOfflineGuard() {
  const offline = useOffline();

  const guardOffline = useCallback(
    (detail?: string, options?: { afterModalClose?: boolean }): boolean => {
      if (!offline) return false;
      showOfflinePopup(detail, options);
      return true;
    },
    [offline],
  );

  return { offline, guardOffline };
}
