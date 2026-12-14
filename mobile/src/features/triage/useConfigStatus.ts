import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { createClient } from '@/core/http/client';
import { Environment } from '@/core/http/raw';

import { decodeConfig } from './api/config';

type Status = 'loading' | 'ready' | 'error';

export function useConfigStatus({ name, origin }: Environment) {
  const [status, setStatus] = useState<Status>('loading');
  useEffect(() => {
    if (!origin) return;
    const client = createClient({ name, origin });
    let sequence = 0;
    let release: (() => void) | undefined;
    function load() {
      const current = ++sequence;
      release?.();
      setStatus('loading');
      const request = client.get('A54', {}, decodeConfig);
      release = request.release;
      request.promise.then(
        () => { if (current === sequence) setStatus('ready'); },
        () => { if (current === sequence) setStatus('error'); },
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
  }, [name, origin]);
  return status;
}
