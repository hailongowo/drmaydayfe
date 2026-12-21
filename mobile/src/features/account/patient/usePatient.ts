import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodePatientProfile,
  initialPatientDraft,
  patientChanges,
  type PatientDraft,
  patientFieldProblems,
  type PatientProblems,
  type PatientProfile,
} from './patient';

export type PatientScope = {
  client: ReturnType<typeof createClient>;
  owner: number;
  onSynced?: (profile: PatientProfile) => void;
  fallback?: PatientProfile;
};

type Notice = { state: 'success'; message: string } | { state: 'error'; message: string; blocked?: boolean };
type Result = { profile?: PatientProfile; error?: string; notice?: Notice; blocked?: boolean; offlineFallback?: boolean };

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem thông tin hành chính này.';
    if (error.status === 429) return 'Đã đạt giới hạn yêu cầu. Vui lòng quay lại sau.';
    if (error.code === '1004') return 'Không tìm thấy thông tin hành chính bệnh nhân.';
    if (error.kind === 'network') return 'Không thể kết nối. Hãy kiểm tra mạng.';
    if (error.kind === 'timeout') return 'Tải thông tin hành chính quá thời gian chờ.';
    if (error.kind === 'malformed') return 'Không thể xác minh thông tin hành chính của bạn.';
  }
  return 'Không tải được thông tin hành chính.';
}

export function usePatient({ client, owner, onSynced, fallback }: PatientScope) {
  const [result, set] = useState<Result>({});
  const [request, reload] = useReducer(
    (previous: { notice?: Notice; tick: number }, notice?: Notice) => ({ notice, tick: previous.tick + 1 }),
    { tick: 0 },
  );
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
        const query = client.get('A10', {}, decodePatientProfile(owner));
        release = query.release;
        const profile = await (request.tick > 0 ? withMinDelay(query.promise) : query.promise);
        if (live) {
          onSyncedRef.current?.(profile);
          set({ profile, notice: request.notice });
        }
      } catch (error) {
        if (live) {
          client.invalidate('A10');
          const blocked = error instanceof RequestError && (error.status === 403 || error.status === 429);
          const isNet = error instanceof RequestError && (error.kind === 'network' || error.kind === 'timeout');
          if (isNet && fallbackRef.current) {
            set({ profile: fallbackRef.current, offlineFallback: true });
          } else {
            set({ error: readError(error), notice: blocked ? undefined : request.notice, blocked });
          }
        }
      }
    }
    void read();
    return () => {
      live = false;
      release?.();
    };
  }, [client, owner, request]);

  const refresh = useCallback(
    (notice?: Notice) => {
      client.invalidate('A10');
      if (notice?.state === 'error' && notice.blocked) {
        set({ error: notice.message, blocked: true });
        return;
      }
      set({});
      reload(notice);
    },
    [client],
  );

  return { ...result, refresh };
}

type Editor = { draft?: PatientDraft; errors?: PatientProblems; message?: string; saving?: boolean };

export function useUpdatePatient(
  { client, owner }: Pick<PatientScope, 'client' | 'owner'>,
  profile: PatientProfile | undefined,
  refresh: (notice: Notice) => void,
) {
  const [editor, update] = useState<Editor>({});
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const locked = useRef(false);
  const { draft } = editor;
  const diff = profile && draft ? patientChanges(profile, draft) : undefined;

  function edit(key: keyof PatientDraft, value: string) {
    if (!draft || locked.current) return;
    update({ draft: { ...draft, [key]: value }, errors: { ...editor.errors, [key]: undefined } });
  }

  async function save() {
    if (!live.current || !profile || !draft || !diff?.valid || locked.current) return;
    locked.current = true;
    update({ draft, saving: true });
    try {
      await client.write('A11', { body: diff.body }, decodePatientProfile(owner));
      if (!live.current) return;
      update({});
      refresh({ state: 'success', message: 'Đã lưu thông tin hành chính.' });
    } catch (error) {
      if (!live.current) return;
      if (error instanceof RequestError && (error.status === 403 || error.status === 429)) {
        update({});
        refresh({ state: 'error', message: readError(error), blocked: true });
        return;
      }
      if (error instanceof RequestError && error.kind === 'session') {
        update({});
        refresh({ state: 'error', message: 'Phiên bị gián đoạn. Kiểm tra lại trước khi sửa tiếp.' });
        return;
      }
      if (error instanceof RequestError && (error.status === 400 || error.code === '1001')) {
        update({ draft, errors: patientFieldProblems(error), message: 'Kiểm tra lại thông tin trước khi lưu.' });
      } else {
        update({});
        refresh({
          state: 'error',
          message:
            error instanceof RequestError && error.kind === 'timeout'
              ? 'Quá thời gian chờ. Chưa xác nhận được thay đổi. Hãy tải lại trước khi sửa tiếp.'
              : 'Chưa xác nhận được thay đổi. Hãy tải lại thông tin hành chính trước khi sửa tiếp.',
        });
      }
    } finally {
      locked.current = false;
    }
  }

  return {
    ...editor,
    edit,
    save,
    errors: { ...editor.errors, ...diff?.errors },
    dirty: !!diff?.dirty,
    valid: diff?.valid && !Object.values(editor.errors ?? {}).some(Boolean),
    open: () => profile && update({ draft: initialPatientDraft(profile) }),
    cancel: () => update({}),
  };
}
