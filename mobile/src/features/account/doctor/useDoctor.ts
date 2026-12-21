import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { decodeEmployeeProfile, type EmployeeProfile } from './doctor';

export type DoctorScope = {
  client: ReturnType<typeof createClient>;
  owner: number;
  onSynced?: (profile: EmployeeProfile) => void;
  fallback?: EmployeeProfile;
};

type Result = { profile?: EmployeeProfile; error?: string; blocked?: boolean; empty?: boolean };

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem đơn vị công tác.';
    if (error.status === 429) return 'Đã đạt giới hạn yêu cầu. Vui lòng quay lại sau.';
    if (error.kind === 'network') return 'Không thể kết nối. Hãy kiểm tra mạng.';
    if (error.kind === 'timeout') return 'Tải thông tin đơn vị quá thời gian chờ.';
    if (error.kind === 'malformed') return 'Không thể xác minh thông tin đơn vị của bạn.';
  }
  return 'Không tải được thông tin đơn vị công tác.';
}

export function useDoctor({ client, owner, onSynced, fallback }: DoctorScope) {
  const [result, set] = useState<Result>({});
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const onSyncedRef = useRef(onSynced);
  const fallbackRef = useRef(fallback);
  useEffect(() => {
    onSyncedRef.current = onSynced;
    fallbackRef.current = fallback;
  }, [onSynced, fallback]);

  useEffect(() => {
    let live = true;
    let release: (() => void) | undefined;
    async function read() {
      try {
        const query = client.get('A08', {}, decodeEmployeeProfile(owner));
        release = query.release;
        const profile = await (tick > 0 ? withMinDelay(query.promise) : query.promise);
        if (live) {
          onSyncedRef.current?.(profile);
          set({ profile, empty: profile.branchId === null });
        }
      } catch (error) {
        if (live) {
          client.invalidate('A08');
          if (error instanceof RequestError && (error.code === '1004' || error.status === 404)) {
            set({ empty: true });
            return;
          }
          const isNet = error instanceof RequestError && (error.kind === 'network' || error.kind === 'timeout');
          if (isNet && fallbackRef.current) {
            set({ profile: fallbackRef.current, empty: fallbackRef.current.branchId === null });
            return;
          }
          const blocked = error instanceof RequestError && (error.status === 403 || error.status === 429);
          set({ error: readError(error), blocked });
        }
      }
    }
    void read();
    return () => {
      live = false;
      release?.();
    };
  }, [client, owner, tick]);

  const refresh = useCallback(() => {
    client.invalidate('A08');
    set({});
    reload();
  }, [client]);

  return { ...result, refresh };
}
