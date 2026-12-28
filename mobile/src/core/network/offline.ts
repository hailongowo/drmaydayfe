import { useNetworkState } from 'expo-network';
import { useCallback } from 'react';

export const DEFAULT_OFFLINE_MESSAGE =
  'Thiết bị hiện không có kết nối mạng. Vui lòng kiểm tra kết nối và thử lại.';

type NetworkLike = {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
};

export type OfflinePopupState = {
  visible: boolean;
  seq: number;
  detail?: string;
  afterModalClose?: boolean;
};

let state: OfflinePopupState = { visible: false, seq: 0 };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(listener => listener());
}

export function isNetworkOffline(network: NetworkLike): boolean {
  return network.isConnected === false || network.isInternetReachable === false;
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
  const network = useNetworkState();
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
