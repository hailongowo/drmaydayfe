import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Environment, raw } from '@/core/http/raw';
import { isNetworkOffline, useLiveNetworkState } from '@/core/network/offline';

import { checkRemote } from './api/config';
import type { Gate } from './gate';

type Status = 'ready' | 'invalid' | 'error' | 'offline';

const REACHABILITY_PROBE_MS = 4000;
const PROBE_TIMEOUT_MS = 3500;

export function useConfigStatus({ name, origin }: Environment, gate?: Gate, retryKey = 0) {
  const [status, setStatus] = useState<Status>('offline');
  const network = useLiveNetworkState();
  const connected = network.isConnected === true && !isNetworkOffline(network);
  useEffect(() => {
    if (!origin || !name || !connected) {
      gate?.configure();
      return;
    }
    const activeEnv = { name, origin };
    const client = createClient(activeEnv);
    let sequence = 0;
    let release: (() => void) | undefined;
    let probeController: AbortController | undefined;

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

    async function probe() {
      if (AppState.currentState !== 'active') return;
      const current = sequence;
      probeController?.abort();
      const controller = new AbortController();
      probeController = controller;
      const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      try {
        const pack = await raw(activeEnv, 'A54', { signal: controller.signal }, checkRemote);
        if (current !== sequence || probeController !== controller) return;
        gate?.configure(pack);
        setStatus('ready');
      } catch (error) {
        if (current !== sequence || probeController !== controller) return;
        gate?.configure();
        setStatus(error instanceof RequestError && error.kind === 'malformed' ? 'invalid' : 'offline');
      } finally {
        clearTimeout(timer);
      }
    }

    load();

    if (process.env.NODE_ENV === 'test') {
      return () => {
        sequence++;
        release?.();
        client.clear();
      };
    }

    const interval = setInterval(() => {
      void probe();
    }, REACHABILITY_PROBE_MS);
    const appSub = AppState.addEventListener('change', nextState => {
      if (nextState === 'active') void probe();
    });

    return () => {
      sequence++;
      clearInterval(interval);
      appSub.remove();
      probeController?.abort();
      release?.();
      client.clear();
    };
  }, [name, origin, gate, connected, retryKey]);
  return connected && origin ? status : 'offline';
}
