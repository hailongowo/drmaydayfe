import { useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';

import { permits } from '@/core/policy/access';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import type { ResolvedNotificationScreen } from '@/features/notifications/notificationTarget';
import { NotificationTargetView } from '@/features/notifications/NotificationTargetView';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { useTabMounted } from '@/navigation/useTabMounted';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';

export default function NotificationsTab() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [stackState, setStackState] = useState<{
    generation: number;
    items: ResolvedNotificationScreen[];
  }>(() => ({ generation, items: [] }));
  const [focusSync, setFocusSync] = useState({ focused: false, tick: 0 });
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  const stack = stackState.generation === generation ? stackState.items : [];

  if (focusSync.focused !== focused) {
    const nextTick =
      focused &&
        mounted &&
        phase === 'active' &&
        permits(tree, 'N') &&
        personId &&
        !client.hasCached('N01', { query: { page: 1, page_size: 20 } })
        ? focusSync.tick + 1
        : focusSync.tick;
    setFocusSync({ focused, tick: nextTick });
  }

  const pushTarget = useCallback((target: ResolvedNotificationScreen) => {
    setStackState(cur => ({
      generation,
      items: [...(cur.generation === generation ? cur.items : []), target],
    }));
  }, [generation]);

  const popTarget = useCallback(() => {
    setStackState(cur => ({
      generation,
      items: (cur.generation === generation ? cur.items : []).slice(0, -1),
    }));
  }, [generation]);

  if (!mounted || phase !== 'active' || !permits(tree, 'N') || !personId) return null;

  const layers: SlideLayer[] = stack.map((target, idx) => {
    const idPart =
      target.kind === 'prescriptions'
        ? `${target.recordId}-${target.prescriptionId}`
        : `${target.recordId}-${target.examId}`;
    return {
      key: `notif-${generation}-${target.kind}-${idPart}-${idx}`,
      content: (
        <NotificationTargetView
          client={client}
          currentPersonId={personId}
          target={target}
          onBack={popTarget}
        />
      ),
    };
  });

  const base = (
    <NotificationsScreen
      key={`notif-${generation}`}
      client={client}
      owner={personId}
      refreshSignal={focusSync.tick}
      onOpenTarget={pushTarget}
    />
  );

  return <SlideStack base={base} layers={layers} onPop={popTarget} />;
}
