import type { createClient } from '@/core/http/client';
import { ClinicalDataScreen } from '@/features/clinical/ClinicalDataScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';

import type { ResolvedNotificationScreen } from './notificationTarget';

type Props = {
  client: ReturnType<typeof createClient>;
  currentPersonId: number;
  target: ResolvedNotificationScreen;
  onBack: () => void;
};

export function NotificationTargetView({ client, currentPersonId, target, onBack }: Props) {
  if (target.kind === 'visit') {
    return (
      <VisitDetailScreen
        client={client}
        role="PATIENT"
        currentPersonId={currentPersonId}
        recordId={target.recordId}
        examId={target.examId}
        onBack={onBack}
      />
    );
  }

  if (target.kind === 'clinicalData') {
    return (
      <ClinicalDataScreen
        client={client}
        role="PATIENT"
        recordId={target.recordId}
        recordType={target.recordType}
        examId={target.examId}
        onBack={onBack}
      />
    );
  }

  return (
    <PrescriptionsScreen
      client={client}
      role="PATIENT"
      recordId={target.recordId}
      initialExpandedId={target.prescriptionId}
      onBack={onBack}
    />
  );
}
