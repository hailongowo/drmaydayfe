import { useCallback, useEffect, useReducer, useState } from 'react';

import type { createClient } from '@/core/http/client';
import { decodePerson, type Person } from '@/features/account/person/person';
import { decodeEligibility, type Uas7Eligibility } from '@/features/diary/diary';
import {
  countUnread,
  decodeNotificationPage,
  type NotificationItem,
} from '@/features/notifications/notifications';
import { setUnreadNotificationsCount } from '@/features/notifications/unreadStore';
import { decodeExamHistoryList, type ExamHistoryItem } from '@/features/visits/visits';
import { calendarDay } from '@/shared/forms/values';
import { waitMinDelay } from '@/shared/utils/reloadDelay';

export type PatientHomeData = {
  loading: boolean;
  person: Person | null;
  eligibility: Uas7Eligibility | null;
  upcomingFollowUp: ExamHistoryItem | null;
  latestVisit: ExamHistoryItem | null;
  recentNotifications: NotificationItem[];
  unreadCount: number;
  error: string;
};

export function usePatientHome(client: ReturnType<typeof createClient>, owner: number) {
  const [state, setState] = useState<PatientHomeData>({
    loading: true,
    person: null,
    eligibility: null,
    upcomingFollowUp: null,
    latestVisit: null,
    recentNotifications: [],
    unreadCount: 0,
    error: '',
  });
  const [tick, reload] = useReducer((n: number) => n + 1, 0);

  const refresh = useCallback(() => {
    client.invalidate('A12');
    client.invalidate('A87');
    client.invalidate('A70');
    client.invalidate('N01');
    setState(cur => ({ ...cur, loading: true, error: '' }));
    reload();
  }, [client]);

  useEffect(() => {
    let live = true;
    const startedAt = Date.now();

    const qPerson = client.get('A12', {}, decodePerson(owner));
    const qEligibility = client.get('A87', {}, decodeEligibility);
    const qVisits = client.get('A70', { path: { patient_id: String(owner) } }, decodeExamHistoryList());
    const qNotifs = client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);

    void Promise.allSettled([
      qPerson.promise,
      qEligibility.promise,
      qVisits.promise,
      qNotifs.promise,
    ]).then(async ([personRes, eligRes, visitsRes, notifsRes]) => {
      await waitMinDelay(startedAt);
      if (!live) return;

      const person = personRes.status === 'fulfilled' ? personRes.value : null;
      const eligibility = eligRes.status === 'fulfilled' ? eligRes.value : null;
      const visits = visitsRes.status === 'fulfilled' ? visitsRes.value : [];
      const notifs = notifsRes.status === 'fulfilled' ? notifsRes.value.content : [];
      const unread = countUnread(notifs);
      if (notifsRes.status === 'fulfilled') {
        setUnreadNotificationsCount(owner, unread);
      }

      const todayIso = calendarDay(new Date());
      const upcoming = visits
        .filter(item => Boolean(item.followUpDate && item.followUpDate.slice(0, 10) >= todayIso))
        .sort((a, b) => (a.followUpDate ?? '').localeCompare(b.followUpDate ?? ''))[0] ?? null;
      const latestVisit = visits[0] ?? null;

      const allFailed =
        personRes.status === 'rejected' &&
        eligRes.status === 'rejected' &&
        visitsRes.status === 'rejected' &&
        notifsRes.status === 'rejected';

      setState({
        loading: false,
        person,
        eligibility,
        upcomingFollowUp: upcoming,
        latestVisit,
        recentNotifications: notifs.slice(0, 2),
        unreadCount: countUnread(notifs),
        error: allFailed ? 'Không thể tải dữ liệu trang chủ. Vui lòng kiểm tra mạng và thử lại.' : '',
      });
    });

    return () => {
      live = false;
      qPerson.release();
      qEligibility.release();
      qVisits.release();
      qNotifs.release();
    };
  }, [client, owner, tick]);

  return { ...state, refresh };
}
