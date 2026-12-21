import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { calendarDay } from '@/shared/forms/values';
import { waitMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodeCycleDetail,
  decodeEligibility,
  type Uas7CycleDetail,
  type Uas7Eligibility,
  type Uas7ScoreLog,
} from '../diary';

export type DiaryScope = {
  client: ReturnType<typeof createClient>;
  owner: number;
};

type State = {
  loading: boolean;
  eligibility?: Uas7Eligibility;
  cycle?: Uas7CycleDetail;
  error?: string;
  cycleError?: string;
  blocked?: boolean;
  dayStamp: string;
};

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.code === '1005' || error.status === 409) {
      return 'Bạn chưa có hồ sơ mày đay mạn tính đang hoạt động nên chưa đủ điều kiện ghi nhật ký UAS7.';
    }
    if (error.status === 403) return 'Bạn không có quyền truy cập nhật ký này.';
    if (error.status === 429) return 'Đã đạt giới hạn yêu cầu. Vui lòng thử lại sau.';
    if (error.kind === 'network') return 'Không thể kết nối. Hãy kiểm tra mạng.';
    if (error.kind === 'timeout') return 'Tải nhật ký quá thời gian chờ.';
    if (error.kind === 'malformed') return 'Dữ liệu nhật ký không hợp lệ.';
  }
  return 'Không tải được trạng thái nhật ký hôm nay.';
}

export function useDiaryToday({ client, owner }: DiaryScope) {
  const [state, setState] = useState<State>({ loading: true, dayStamp: calendarDay(new Date()) });
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const dayRef = useRef(calendarDay(new Date()));

  const refresh = useCallback(() => {
    client.invalidate('A87');
    client.invalidate('A86');
    dayRef.current = calendarDay(new Date());
    setState(cur => ({ ...cur, loading: true, error: undefined, cycleError: undefined, dayStamp: dayRef.current }));
    reload();
  }, [client]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        const nowDay = calendarDay(new Date());
        if (nowDay !== dayRef.current) {
          refresh();
        }
      }
    });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    let live = true;
    let releaseA87: (() => void) | undefined;
    let releaseA86: (() => void) | undefined;

    async function load() {
      const startedAt = Date.now();
      const enforceDelay = tick > 0;
      try {
        const q87 = client.get('A87', {}, decodeEligibility);
        releaseA87 = q87.release;
        const eligibility = await q87.promise;
        if (!live) return;

        if (!eligibility.activeCycleId) {
          if (enforceDelay) await waitMinDelay(startedAt);
          if (!live) return;
          setState({ loading: false, eligibility, dayStamp: dayRef.current });
          return;
        }

        try {
          const q86 = client.get('A86', { path: { id: eligibility.activeCycleId } }, decodeCycleDetail(owner));
          releaseA86 = q86.release;
          const cycle = await q86.promise;
          if (enforceDelay) await waitMinDelay(startedAt);
          if (!live) return;
          setState({ loading: false, eligibility, cycle, dayStamp: dayRef.current });
        } catch (err86) {
          if (enforceDelay) await waitMinDelay(startedAt);
          if (!live) return;
          client.invalidate('A86');
          setState({
            loading: false,
            eligibility,
            cycleError: readError(err86),
            dayStamp: dayRef.current,
          });
        }
      } catch (err87) {
        if (enforceDelay) await waitMinDelay(startedAt);
        if (!live) return;
        client.invalidate('A87');
        const blocked = err87 instanceof RequestError && (err87.status === 403 || err87.status === 429);
        setState({ loading: false, error: readError(err87), blocked, dayStamp: dayRef.current });
      }
    }

    void load();
    return () => {
      live = false;
      releaseA87?.();
      releaseA86?.();
    };
  }, [client, owner, tick]);

  let todayLog: Uas7ScoreLog | undefined;
  let editIntegrityError = false;
  if (state.eligibility?.scoredToday) {
    if (!state.eligibility.todayScoreId || !state.cycle || state.cycle.hasDuplicateDays) {
      editIntegrityError = true;
    } else {
      todayLog = state.cycle.logs.find(log => log.uas7Id === state.eligibility?.todayScoreId);
      if (!todayLog) editIntegrityError = true;
    }
  }

  return {
    ...state,
    todayLog,
    editIntegrityError,
    refresh,
  };
}
