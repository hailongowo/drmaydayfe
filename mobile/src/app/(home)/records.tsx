import { useIsFocused } from 'expo-router';
import { useState } from 'react';

import { permits } from '@/core/policy/access';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { RecordsListScreen } from '@/features/records/list/RecordsListScreen';
import type { MedicalRecordItem } from '@/features/records/records';
import { WorkspaceScreen } from '@/features/records/workspace/WorkspaceScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';
import { VisitFormScreen } from '@/features/visits/form/VisitFormScreen';
import { VisitHistoryList } from '@/features/visits/history/VisitHistoryList';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

type SubView =
  | { kind: 'workspace' }
  | { kind: 'visit'; examId: number }
  | { kind: 'createVisit' }
  | { kind: 'prescriptions' }
  | { kind: 'gallery' };

export default function Records() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [selected, setSelected] = useState<MedicalRecordItem | null>(null);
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

  return (
    <RecordsListScreen
      key={`list-${generation}`}
      client={client}
      refreshSignal={refreshSignal}
      onSelect={rec => {
        setSelected(rec);
        setSubView({ kind: 'workspace' });
      }}
    />
  );
}
