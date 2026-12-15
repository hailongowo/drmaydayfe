import { router, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { permits } from '@/core/policy/access';
import { Icon } from '@/design/icons/Icon';
import { colors, space } from '@/design/tokens';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { VisitDetailScreen } from '@/features/visits/detail/VisitDetailScreen';
import { VisitHistoryList } from '@/features/visits/history/VisitHistoryList';
import type { ExamHistoryItem } from '@/features/visits/visits';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';

type SubView =
  | { kind: 'list' }
  | { kind: 'visit'; item: ExamHistoryItem }
  | { kind: 'prescriptions'; recordId: number }
  | { kind: 'gallery'; recordId: number };

export default function History() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [subView, setSubView] = useState<SubView>({ kind: 'list' });
  const focused = useIsFocused();

  if (!focused || phase !== 'active' || !permits(tree, 'H') || !personId) return null;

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

  return (
    <ScreenFrame overlay="calm" safeInsets={{ top: 0, bottom: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.gap }}>
        <Icon name="clock" color={colors.primary} size={22} />
        <TextBlock role="header" variant="action" tone="primary" text="Lịch sử lần khám" />
      </View>
      <VisitHistoryList
        key={`h-${generation}`}
        client={client}
        patientId={personId}
        onSelectVisit={item => setSubView({ kind: 'visit', item })}
        onOpenPrescriptions={recordId => setSubView({ kind: 'prescriptions', recordId })}
        onOpenGallery={recordId => setSubView({ kind: 'gallery', recordId })}
        onEmptyGoBack={() => router.navigate(href('J'))}
        emptyGoBackLabel="Về Nhật ký"
      />
    </ScreenFrame>
  );
}
