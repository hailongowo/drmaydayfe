import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import type { createClient } from '@/core/http/client';
import { decodePerson, type Person } from '@/features/account/person/person';
import { decodeEligibility, type Uas7Eligibility } from '@/features/diary/diary';
import {
  countUnread,
  decodeNotificationPage,
  type NotificationItem,
} from '@/features/notifications/notifications';
import { setUnreadNotificationsCount } from '@/features/notifications/unreadStore';
import { decodeRedAlertHistory, type RedAlertHistoryItem } from '@/features/triage/redAlertHistory';
import { decodePatientRecordPage, isRecordClosed } from '@/features/visits/records';
import { decodeExamHistoryList, type ExamHistoryItem } from '@/features/visits/visits';
import { calendarDay } from '@/shared/forms/values';
import { waitMinDelay } from '@/shared/utils/reloadDelay';

export type PatientHomeData = {
  loading: boolean;
  person: Person | null;
  eligibility: Uas7Eligibility | null;
  upcomingFollowUp: ExamHistoryItem | null;
  latestVisit: ExamHistoryItem | null;
  latestRedAlert: RedAlertHistoryItem | null;
  hasOpenRecord: boolean | null;
  openRecordId: number | null;
  openRecordType: 'CAP' | 'MAN' | null;
  recentNotifications: NotificationItem[];
  unreadCount: number;
  error: string;
};

export function usePatientHome(
  client: ReturnType<typeof createClient>,
  owner: number,
  refreshSignal = 0,
) {
  const [state, setState] = useState<PatientHomeData>(() => {
    const anyCoreCached =
      client.hasCached('A12', {}) ||
      client.hasCached('A87', {}) ||
      client.hasCached('A70', { path: { patient_id: String(owner) } }) ||
      client.hasCached('N01', { query: { page: 1, page_size: 20 } }) ||
      client.hasCached('A71', { query: { page: 1 } });
    return {
      loading: !anyCoreCached,
      person: null,
      eligibility: null,
      upcomingFollowUp: null,
      latestVisit: null,
      latestRedAlert: null,
      hasOpenRecord: null,
      openRecordId: null,
      openRecordType: null,
      recentNotifications: [],
      unreadCount: 0,
      error: '',
    };
  });
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const loadedOnceRef = useRef(false);
  const prevRefreshSignalRef = useRef(refreshSignal);
  const prevTickRef = useRef(tick);

  const refresh = useCallback(() => {
    client.invalidate('A12');
    client.invalidate('A87');
    client.invalidate('A70');
    client.invalidate('A71');
    client.invalidate('A55');
    client.invalidate('N01');
    setState(cur => ({ ...cur, loading: true, error: '' }));
    reload();
  }, [client]);

  useEffect(() => {
    let live = true;
    const signalChanged = refreshSignal !== prevRefreshSignalRef.current;
    const tickChanged = tick !== prevTickRef.current;
    prevRefreshSignalRef.current = refreshSignal;
    prevTickRef.current = tick;
    const isSilent = loadedOnceRef.current && signalChanged && !tickChanged;
    const startedAt = Date.now();

    const qPerson = client.get('A12', {}, decodePerson(owner));
    const qEligibility = client.get('A87', {}, decodeEligibility);
    const qVisits = client.get('A70', { path: { patient_id: String(owner) } }, decodeExamHistoryList());
    const qNotifs = client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);
    const qRecords = client.get('A71', { query: { page: 1 } }, decodePatientRecordPage);
    const qAlerts = client.get(
      'A55',
      { query: { patient_id: String(owner), has_anaphylaxis_risk: true } },
      decodeRedAlertHistory,
    );
    const allCached =
      qPerson.cached &&
      qEligibility.cached &&
      qVisits.cached &&
      qNotifs.cached &&
      qRecords.cached &&
      qAlerts.cached;
    const skipDelay = isSilent || allCached;

    void Promise.allSettled([
      qPerson.promise,
      qEligibility.promise,
      qVisits.promise,
      qNotifs.promise,
      qRecords.promise,
      qAlerts.promise,
    ]).then(async ([personRes, eligRes, visitsRes, notifsRes, recordsRes, alertsRes]) => {
      if (!skipDelay) {
        await waitMinDelay(startedAt);
      }
      if (!live) return;
      loadedOnceRef.current = true;

      const person = personRes.status === 'fulfilled' ? personRes.value : null;
      const eligibility = eligRes.status === 'fulfilled' ? eligRes.value : null;
      const visits = visitsRes.status === 'fulfilled' ? visitsRes.value : [];
      const notifs = notifsRes.status === 'fulfilled' ? notifsRes.value.content : [];
      const unread = countUnread(notifs);
      if (notifsRes.status === 'fulfilled') {
        setUnreadNotificationsCount(owner, unread);
      }

      const records = recordsRes.status === 'fulfilled' ? recordsRes.value : null;
      const openRecord = records?.find(r => !isRecordClosed(r.status)) ?? null;
      const hasOpenRecord = records === null ? null : openRecord !== null;
      const openRecordId = openRecord?.recordId ?? null;
      const openRecordType =
        openRecord?.recordType === 'MAN' || openRecord?.recordType === 'CAP'
          ? openRecord.recordType
          : null;
      const alerts = alertsRes.status === 'fulfilled' ? alertsRes.value : [];
      const latestRedAlert = alerts.find(a => a.hasAnaphylaxisRisk) ?? null;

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

      setState(cur => ({
        loading: false,
        person: person ?? (isSilent ? cur.person : null),
        eligibility: eligibility ?? (isSilent ? cur.eligibility : null),
        upcomingFollowUp: visitsRes.status === 'fulfilled' ? upcoming : (isSilent ? cur.upcomingFollowUp : null),
        latestVisit: visitsRes.status === 'fulfilled' ? latestVisit : (isSilent ? cur.latestVisit : null),
        latestRedAlert: alertsRes.status === 'fulfilled' ? latestRedAlert : (isSilent ? cur.latestRedAlert : null),
        hasOpenRecord: records !== null ? hasOpenRecord : (isSilent ? cur.hasOpenRecord : null),
        openRecordId: records !== null ? openRecordId : (isSilent ? cur.openRecordId : null),
        openRecordType: records !== null ? openRecordType : (isSilent ? cur.openRecordType : null),
        recentNotifications: notifsRes.status === 'fulfilled' ? notifs.slice(0, 2) : (isSilent ? cur.recentNotifications : []),
        unreadCount: notifsRes.status === 'fulfilled' ? unread : (isSilent ? cur.unreadCount : 0),
        error: allFailed && !isSilent ? 'Không thể tải dữ liệu trang chủ. Vui lòng kiểm tra mạng và thử lại.' : '',
      }));
    });

    return () => {
      live = false;
      qPerson.release();
      qEligibility.release();
      qVisits.release();
      qNotifs.release();
      qRecords.release();
      qAlerts.release();
    };
  }, [client, owner, tick, refreshSignal]);

  const markNotificationReadLocal = useCallback((id: number) => {
    setState(cur => {
      const target = cur.recentNotifications.find(n => n.id === id);
      if (!target || target.isRead) return cur;
      const nextRecent = cur.recentNotifications.map(n =>
        n.id === id ? { ...n, isRead: true } : n,
      );
      const nextUnread = Math.max(0, cur.unreadCount - 1);
      setUnreadNotificationsCount(owner, nextUnread);
      return {
        ...cur,
        recentNotifications: nextRecent,
        unreadCount: nextUnread,
      };
    });
  }, [owner]);

  return { ...state, refresh, markNotificationReadLocal };
}
