import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { withMinDelay } from '@/shared/utils/reloadDelay';
import { changes, decodePerson, fieldProblems, initialDraft, matchesUpdate, type Draft, type Person, type Problems } from './person';

export type Scope = {
  client: ReturnType<typeof createClient>;
  owner: number;
  onSynced?: (person: Person) => void;
  fallback?: Person;
};
type Notice = { state: 'success'; message: string; verified: Person } | { state: 'error'; message: string; blocked?: boolean };
type Result = { person?: Person; error?: string; notice?: Notice; blocked?: boolean; offlineFallback?: boolean };

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem hồ sơ này.';
    if (error.status === 429) return 'Đã đạt giới hạn yêu cầu. Vui lòng quay lại sau.';
    if (error.code === '1004') return 'Không tìm thấy hồ sơ cá nhân.';
    if (error.kind === 'network') return 'Không thể kết nối. Hãy kiểm tra mạng.';
    if (error.kind === 'timeout') return 'Tải hồ sơ quá thời gian chờ.';
    if (error.kind === 'malformed') return 'Không thể xác minh hồ sơ của bạn.';
  }
  return 'Không tải được hồ sơ cá nhân.';
}

export function usePerson({ client, owner, onSynced, fallback }: Scope) {
  const [result, set] = useState<Result>({});
  const [request, reload] = useReducer(
    (previous: { notice?: Notice; tick: number }, notice?: Notice) => ({
      notice: notice ?? (previous.notice?.state === 'success' ? previous.notice : undefined),
      tick: previous.tick + 1,
    }),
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
        const query = client.get('A12', {}, decodePerson(owner));
        release = query.release;
        const person = await (request.tick > 0 ? withMinDelay(query.promise) : query.promise);
        const notice = request.notice;
        const mismatch = notice?.state === 'success' && (Object.keys(person) as (keyof Person)[])
          .some(key => person[key] !== notice.verified[key]);
        if (live) {
          onSyncedRef.current?.(person);
          set({
            person, notice: mismatch ?
              { state: 'error', message: 'Hồ sơ đã thay đổi. Hãy kiểm tra lại thông tin mới nhất.' } : notice
          });
        }
      } catch (error) {
        if (live) {
          client.invalidate('A12');
          const blocked = error instanceof RequestError && (error.status === 403 || error.status === 429);
          const isNet = error instanceof RequestError && (error.kind === 'network' || error.kind === 'timeout');
          if (isNet && fallbackRef.current) {
            set({ person: fallbackRef.current, offlineFallback: true });
          } else {
            set({ error: readError(error), notice: blocked ? undefined : request.notice, blocked });
          }
        }
      }
    }
    void read();
    return () => { live = false; release?.(); };
  }, [client, owner, request]);
  const refresh = useCallback((notice?: Notice) => {
    client.invalidate('A12');
    if (notice?.state === 'error' && notice.blocked) {
      set({ error: notice.message, blocked: true });
      return;
    }
    set({});
    reload(notice);
  }, [client]);
  return { ...result, refresh };
}

type Editor = { draft?: Draft; errors?: Problems; message?: string; saving?: boolean };
export function useUpdatePerson({ client, owner }: Scope, person: Person | undefined, refresh: (notice: Notice) => void) {
  const [editor, update] = useState<Editor>({});
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const locked = useRef(false);
  const { draft } = editor;
  const diff = person && draft ? changes(person, draft) : undefined;

  function edit(key: keyof Draft, value: string) {
    if (!draft || locked.current) return;
    update({ draft: { ...draft, [key]: value }, errors: { ...editor.errors, [key]: undefined } });
  }
  async function save() {
    if (!live.current || !person || !draft || !diff?.valid || locked.current) return;
    locked.current = true;
    update({ draft, saving: true });
    try {
      const updated = await client.write('A13', { body: diff.body }, decodePerson(owner));
      if (!live.current) return;
      if (!matchesUpdate(person, diff.body, updated)) throw new RequestError('malformed');
      update({});
      refresh({ state: 'success', message: 'Đã lưu thông tin cá nhân.', verified: updated });
    } catch (error) {
      if (!live.current) return;
      if (error instanceof RequestError && (error.status === 403 || error.status === 429)) {
        update({});
        refresh({ state: 'error', message: readError(error), blocked: true });
        return;
      }
      if (error instanceof RequestError && error.kind === 'session') {
        update({});
        refresh({ state: 'error', message: 'Phiên bị gián đoạn. Kiểm tra lại hồ sơ trước khi sửa tiếp.' });
        return;
      }
      if (error instanceof RequestError && error.status === 400 && error.code === '1001') {
        update({ draft, errors: fieldProblems(error), message: 'Kiểm tra lại thông tin trước khi lưu.' });
      } else {
        update({});
        refresh({
          state: 'error', message: error instanceof RequestError && error.kind === 'timeout'
            ? 'Quá thời gian chờ. Chưa xác nhận được thay đổi. Hệ thống có thể vẫn đang lưu. Hãy tải lại trước khi sửa tiếp.'
            : 'Chưa xác nhận được thay đổi. Hãy tải lại hồ sơ trước khi sửa tiếp.'
        });
      }
    } finally {
      locked.current = false;
    }
  }
  return {
    ...editor, edit, save, errors: { ...editor.errors, ...diff?.errors },
    dirty: !!diff?.dirty, valid: diff?.valid && !Object.values(editor.errors ?? {}).some(Boolean),
    open: () => person && update({ draft: initialDraft(person) }), cancel: () => update({}),
  };
}
