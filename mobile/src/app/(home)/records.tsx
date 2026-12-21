import { useIsFocused } from 'expo-router';
import { useState } from 'react';

import { permits } from '@/core/policy/access';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { RecordContextScreen } from '@/features/records/context/RecordContextScreen';
import { RecordsListScreen } from '@/features/records/list/RecordsListScreen';
import { DoctorPatientSearchScreen } from '@/features/records/patients/DoctorPatientSearchScreen';
import type { MedicalRecordItem } from '@/features/records/records';
import { WorkspaceScreen } from '@/features/records/workspace/WorkspaceScreen';
import { RedAlertHistoryScreen } from '@/features/triage/RedAlertHistoryScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';
import { VisitFormScreen } from '@/features/visits/form/VisitFormScreen';
import { VisitHistoryList } from '@/features/visits/history/VisitHistoryList';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

type SubView =
  | { kind: 'workspace' }
  | { kind: 'visit'; examId: number }
  | { kind: 'createVisit' }
  | { kind: 'prescriptions' }
  | { kind: 'gallery' }
  | { kind: 'context' }
  | { kind: 'redAlertHistory' };

export default function Records() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [selected, setSelected] = useState<MedicalRecordItem | null>(null);
  const [patientsOpen, setPatientsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [subView, setSubView] = useState<SubView>({ kind: 'workspace' });
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [visitRefreshSignal, setVisitRefreshSignal] = useState(0);
  const focused = useIsFocused();

  if (!focused || phase !== 'active' || !permits(tree, 'D') || !personId) return null;

  if (selected) {
    if (subView.kind === 'createVisit') {
      return (
        <VisitFormScreen
          key={`x-${generation}-${selected.recordId}`}
          client={client}
          recordId={selected.recordId}
          onBack={() => setSubView({ kind: 'workspace' })}
          onSaved={created => {
            setVisitRefreshSignal(n => n + 1);
            setSubView({ kind: 'visit', examId: created.examId });
          }}
        />
      );
    }

    if (subView.kind === 'visit') {
      return (
        <VisitDetailScreen
          key={`v-${generation}-${selected.recordId}-${subView.examId}`}
          client={client}
          role="DOCTOR"
          currentPersonId={personId}
          recordId={selected.recordId}
          examId={subView.examId}
          onBack={() => setSubView({ kind: 'workspace' })}
          onChanged={() => setVisitRefreshSignal(n => n + 1)}
        />
      );
    }

    if (subView.kind === 'prescriptions') {
      return (
        <PrescriptionsScreen
          key={`q-${generation}-${selected.recordId}`}
          client={client}
          role="DOCTOR"
          recordId={selected.recordId}
          patientId={selected.patientId}
          patientName={selected.fullName}
          onBack={() => setSubView({ kind: 'workspace' })}
        />
      );
    }

    if (subView.kind === 'gallery' && selected.recordType === 'MAN') {
      return (
        <GalleryScreen
          key={`g-${generation}-${selected.recordId}`}
          client={client}
          role="DOCTOR"
          recordId={selected.recordId}
          onBack={() => setSubView({ kind: 'workspace' })}
        />
      );
    }

    if (subView.kind === 'context') {
      return (
        <RecordContextScreen
          key={`ctx-${generation}-${selected.recordId}`}
          client={client}
          recordId={selected.recordId}
          recordType={selected.recordType === 'MAN' ? 'MAN' : 'CAP'}
          onBack={() => setSubView({ kind: 'workspace' })}
          onDiagnosisUpdated={() => setRefreshSignal(n => n + 1)}
        />
      );
    }

    if (subView.kind === 'redAlertHistory') {
      return (
        <RedAlertHistoryScreen
          key={`red-${generation}-${selected.patientId}`}
          client={client}
          patientId={selected.patientId}
          onBack={() => setSubView({ kind: 'workspace' })}
        />
      );
    }

    return (
      <WorkspaceScreen
        key={`ws-${generation}-${selected.recordId}`}
        client={client}
        record={selected}
        onUpdated={next => {
          setSelected(next);
          setRefreshSignal(n => n + 1);
        }}
        onBack={() => {
          setSelected(null);
          setSubView({ kind: 'workspace' });
        }}
        onCreateVisit={() => setSubView({ kind: 'createVisit' })}
        onOpenPrescriptions={() => setSubView({ kind: 'prescriptions' })}
        onOpenGallery={selected.recordType === 'MAN' ? () => setSubView({ kind: 'gallery' }) : undefined}
        onOpenContext={() => setSubView({ kind: 'context' })}
        onOpenRedAlertHistory={() => setSubView({ kind: 'redAlertHistory' })}
        visitsSection={
          <VisitHistoryList
            key={`vh-${generation}-${selected.recordId}`}
            client={client}
            patientId={selected.patientId}
            filterRecordId={selected.recordId}
            refreshSignal={visitRefreshSignal}
            onSelectVisit={item => setSubView({ kind: 'visit', examId: item.examId })}
          />
        }
      />
    );
  }

  if (notificationsOpen) {
    return (
      <NotificationsScreen
        key={`notif-${generation}`}
        client={client}
        onBack={() => setNotificationsOpen(false)}
      />
    );
  }

  if (patientsOpen) {
    return (
      <DoctorPatientSearchScreen
        key={`dp-${generation}`}
        client={client}
        onBack={() => setPatientsOpen(false)}
        onRecordCreated={rec => {
          setPatientsOpen(false);
          setSelected(rec);
          setSubView({ kind: 'workspace' });
          setRefreshSignal(n => n + 1);
        }}
      />
    );
  }

  return (
    <RecordsListScreen
      key={`list-${generation}`}
      client={client}
      refreshSignal={refreshSignal}
      onOpenPatients={() => setPatientsOpen(true)}
      onOpenNotifications={() => setNotificationsOpen(true)}
      onSelect={rec => {
        setSelected(rec);
        setSubView({ kind: 'workspace' });
      }}
    />
  );
}
