import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useNetworkState } from 'expo-network';

import { createClient } from '@/core/http/client';
import { Environment } from '@/core/http/raw';

import { RequestError } from '@/core/http/contracts/decode';
import { checkRemote } from './api/config';
import type { Gate } from './gate';

type Status = 'ready' | 'invalid' | 'error' | 'offline';

export function useConfigStatus({ name, origin }: Environment, gate?: Gate, retryKey = 0) {
  const [status, setStatus] = useState<Status>('offline');
  const { isConnected, isInternetReachable } = useNetworkState();
  const connected = isConnected === true && isInternetReachable !== false;
  useEffect(() => {
    if (!origin || !connected) {
      gate?.configure();
      return;
    }
    const client = createClient({ name, origin });
    let sequence = 0;
    let release: (() => void) | undefined;
    function load() {
      const current = ++sequence;
      release?.();
      setStatus('offline');
      const request = client.get('A54', {}, checkRemote);
      release = request.release;
      request.promise.then(
        pack => {
          if (current !== sequence) return;
          gate?.configure(pack);
          setStatus('ready');
        },
        error => {
          if (current !== sequence) return;
          gate?.configure();
          setStatus(error instanceof RequestError && error.kind === 'malformed' ? 'invalid' : 'error');
        },
      );
    }
    load();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') load();
    });
    return () => {
      sequence++;
      listener.remove();
      release?.();
      client.clear();
    };
  }, [name, origin, gate, connected, retryKey]);
  return connected && origin ? status : 'offline';
}
