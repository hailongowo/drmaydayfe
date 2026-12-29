import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { calendarDay } from '@/shared/forms/values';
import { waitMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodeCycleDetail,
  decodeEligibility,
  decodeScoreLogList,
  mergeCycleLogsWithPatientScores,
  type Uas7CycleDetail,
  type Uas7Eligibility,
  type Uas7ScoreLog,
} from '../diary';

export type DiaryScope = {
  client: ReturnType<typeof createClient>;
  owner: number;
  refreshSignal?: number;
};

type State = {
  loading: boolean;
  eligibility?: Uas7Eligibility;
  cycle?: Uas7CycleDetail;
  allScores: Uas7ScoreLog[];
  error?: string;
  cycleError?: string;
  blocked?: boolean;
  noActiveRecord?: boolean;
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

export function useDiaryToday({ client, owner, refreshSignal = 0 }: DiaryScope) {
  const [state, setState] = useState<State>(() => ({
    loading: !client.hasCached('A87', {}),
    allScores: [],
    dayStamp: calendarDay(new Date()),
  }));
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const dayRef = useRef(calendarDay(new Date()));
  const loadedOnceRef = useRef(false);
  const prevRefreshSignalRef = useRef(refreshSignal);
  const prevTickRef = useRef(tick);

  const refresh = useCallback(() => {
    client.invalidate('A87');
    client.invalidate('A86');
    client.invalidate('A89');
    dayRef.current = calendarDay(new Date());
    setState(cur => ({ ...cur, loading: true, error: undefined, cycleError: undefined, dayStamp: dayRef.current }));
    reload();
  }, [client]);

  useEffect(() => {
    let live = true;
    let releaseA87: (() => void) | undefined;
    let releaseA86: (() => void) | undefined;
    let releaseA89: (() => void) | undefined;
    const signalChanged = refreshSignal !== prevRefreshSignalRef.current;
    const tickChanged = tick !== prevTickRef.current;
    prevRefreshSignalRef.current = refreshSignal;
    prevTickRef.current = tick;

    async function load() {
      const isSilent = loadedOnceRef.current && signalChanged && !tickChanged;
      const startedAt = Date.now();
      try {
        const q87 = client.get('A87', {}, decodeEligibility);
        releaseA87 = q87.release;
        const eligibility = await q87.promise;
        if (!live) return;

        // Fetch A89 (all patient scores without date filters per BE-11) to handle BE-14 scores from cancelled/completed cycles.
        const q89 = client.get('A89', { path: { patient_id: String(owner) } }, decodeScoreLogList);
        releaseA89 = q89.release;
        const scoresPromise = q89.promise.catch(() => [] as Uas7ScoreLog[]);

        if (!eligibility.activeCycleId) {
          const allScores = await scoresPromise;
          if (!isSilent && !(q87.cached && q89.cached)) await waitMinDelay(startedAt);
          if (!live) return;
          loadedOnceRef.current = true;
          setState({ loading: false, eligibility, allScores, dayStamp: dayRef.current });
          return;
        }

        try {
          const q86 = client.get('A86', { path: { id: eligibility.activeCycleId } }, decodeCycleDetail(owner));
          releaseA86 = q86.release;
          const [rawCycle, allScores] = await Promise.all([q86.promise, scoresPromise]);
          const cycle = mergeCycleLogsWithPatientScores(rawCycle, allScores);
          if (!isSilent && !(q87.cached && q89.cached && q86.cached)) await waitMinDelay(startedAt);
          if (!live) return;
          loadedOnceRef.current = true;
          setState({ loading: false, eligibility, cycle, allScores, dayStamp: dayRef.current });
        } catch (err86) {
          const allScores = await scoresPromise;
          if (!isSilent) await waitMinDelay(startedAt);
          if (!live) return;
          loadedOnceRef.current = true;
          setState(cur =>
            isSilent && cur.cycle
              ? { ...cur, loading: false, eligibility, allScores, dayStamp: dayRef.current }
              : {
                loading: false,
                eligibility,
                allScores,
                cycleError: readError(err86),
                dayStamp: dayRef.current,
              },
          );
        }
      } catch (err87) {
        if (!isSilent) await waitMinDelay(startedAt);
        if (!live) return;
        loadedOnceRef.current = true;
        const blocked = err87 instanceof RequestError && (err87.status === 403 || err87.status === 429);
        const noActiveRecord = err87 instanceof RequestError && (err87.code === '1005' || err87.status === 409);
        setState(cur =>
          isSilent && cur.eligibility
            ? { ...cur, loading: false, dayStamp: dayRef.current }
            : { loading: false, allScores: [], error: readError(err87), blocked, noActiveRecord, dayStamp: dayRef.current },
        );
      }
    }

    void load();
    return () => {
      live = false;
      releaseA87?.();
      releaseA86?.();
      releaseA89?.();
    };
  }, [client, owner, tick, refreshSignal]);

  let todayLog: Uas7ScoreLog | undefined;
  let editIntegrityError = false;
  if (state.eligibility?.scoredToday) {
    const scoreId = state.eligibility.todayScoreId;
    todayLog =
      (scoreId ? state.cycle?.logs.find(log => log.uas7Id === scoreId) : undefined) ??
      (scoreId ? state.allScores.find(log => log.uas7Id === scoreId) : undefined) ??
      state.allScores.find(log => log.scoreDate.slice(0, 10) === state.dayStamp);
    if (!todayLog || Boolean(state.cycle?.hasDuplicateDays)) {
      editIntegrityError = true;
    }
  }

  return {
    ...state,
    todayLog,
    editIntegrityError,
    refresh,
  };
}
