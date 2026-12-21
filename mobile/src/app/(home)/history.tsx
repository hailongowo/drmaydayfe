import { router, useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { permits } from '@/core/policy/access';
import { Icon } from '@/design/icons/Icon';
import { colors, space } from '@/design/tokens';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { IntakeFlowScreen } from '@/features/intake/IntakeFlowScreen';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { RedAlertHistoryScreen } from '@/features/triage/RedAlertHistoryScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';
import { VisitHistoryList } from '@/features/visits/history/VisitHistoryList';
import type { ExamHistoryItem } from '@/features/visits/visits';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { computeFollowUpSlots, syncFollowUpReminders } from '@/platform/notifications/reminders';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

type SubView =
  | { kind: 'list' }
  | { kind: 'visit'; item: ExamHistoryItem }
  | { kind: 'prescriptions'; recordId: number }
  | { kind: 'gallery'; recordId: number }
  | { kind: 'notifications' }
  | { kind: 'intake' }
  | { kind: 'redAlertHistory' };

export default function History() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [subView, setSubView] = useState<SubView>({ kind: 'list' });
  const [followUpDates, setFollowUpDates] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [reminderMsg, setReminderMsg] = useState('');
  const focused = useIsFocused();

  const onDatesLoaded = useCallback((dates: string[]) => {
    setFollowUpDates(dates);
  }, []);

  if (!focused || phase !== 'active' || !permits(tree, 'H') || !personId) return null;

  const upcomingCount = computeFollowUpSlots(followUpDates).length;

  async function enableFollowUpReminders() {
    if (syncing) return;
    setSyncing(true);
    setReminderMsg('');
    try {
      const res = await syncFollowUpReminders(followUpDates);
      if (!res.ok) {
        setReminderMsg('Chưa được cấp quyền thông báo để đặt lịch nhắc tái khám.');
      } else if (res.scheduledCount === 0) {
        setReminderMsg('Chưa có lịch hẹn tái khám sắp tới để đặt nhắc.');
      } else {
        setReminderMsg(`Đã bật ${res.scheduledCount} nhắc lịch trước ngày tái khám.`);
      }
    } finally {
      setSyncing(false);
    }
  }

  if (subView.kind === 'visit') {
    return (
      <VisitDetailScreen
        key={`v-${generation}-${subView.item.examId}`}
        client={client}
        role="PATIENT"
        currentPersonId={personId}
        recordId={subView.item.recordId}
        examId={subView.item.examId}
        onBack={() => setSubView({ kind: 'list' })}
      />
    );
  }

  if (subView.kind === 'prescriptions') {
    return (
      <PrescriptionsScreen
        key={`q-${generation}-${subView.recordId}`}
        client={client}
        role="PATIENT"
        recordId={subView.recordId}
        onBack={() => setSubView({ kind: 'list' })}
      />
    );
  }

  if (subView.kind === 'gallery') {
    return (
      <GalleryScreen
        key={`g-${generation}-${subView.recordId}`}
        client={client}
        role="PATIENT"
        recordId={subView.recordId}
        onBack={() => setSubView({ kind: 'list' })}
      />
    );
  }

  if (subView.kind === 'notifications') {
    return (
      <NotificationsScreen
        key={`notif-${generation}`}
        client={client}
        onBack={() => setSubView({ kind: 'list' })}
      />
    );
  }

  if (subView.kind === 'intake') {
    return (
      <IntakeFlowScreen
        key={`intake-${generation}`}
        client={client}
        onBack={() => setSubView({ kind: 'list' })}
      />
    );
  }

  if (subView.kind === 'redAlertHistory') {
    return (
      <RedAlertHistoryScreen
        key={`red-${generation}`}
        client={client}
        onBack={() => setSubView({ kind: 'list' })}
      />
    );
  }

  return (
    <ScreenFrame overlay="calm" safeInsets={{ top: 0, bottom: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.gap }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.gap }}>
          <Icon name="clock" color={colors.primary} size={22} />
          <TextBlock role="header" variant="action" tone="primary" text="Lịch sử lần khám" />
        </View>
        <IconButton
          icon="info"
          label="Hộp thư thông báo"
          variant="tinted"
          onPress={() => setSubView({ kind: 'notifications' })}
        />
      </View>
      <ActionButton
        variant="secondary"
        icon="clipboard"
        trailingIcon="chevron-right"
        label="Khai báo triệu chứng mới"
        onPress={() => setSubView({ kind: 'intake' })}
      />
      <ActionButton
        variant="secondary"
        icon="alert-circle"
        trailingIcon="chevron-right"
        label="Lịch sử sàng lọc báo động đỏ"
        onPress={() => setSubView({ kind: 'redAlertHistory' })}
      />
      {upcomingCount > 0 && (
        <ActionButton
          variant="secondary"
          icon="calendar"
          label="Bật nhắc lịch tái khám"
          busy={syncing}
          onPress={() => { void enableFollowUpReminders(); }}
        />
      )}
      {!!reminderMsg && <StatusPanel state="success" message={reminderMsg} />}
      <VisitHistoryList
        key={`h-${generation}`}
        client={client}
        patientId={personId}
        onFollowUpDatesLoaded={onDatesLoaded}
        onSelectVisit={item => setSubView({ kind: 'visit', item })}
        onOpenPrescriptions={recordId => setSubView({ kind: 'prescriptions', recordId })}
        onOpenGallery={recordId => setSubView({ kind: 'gallery', recordId })}
        onEmptyGoBack={() => router.navigate(href('J'))}
        emptyGoBackLabel="Về Nhật ký"
      />
    </ScreenFrame>
  );
}
