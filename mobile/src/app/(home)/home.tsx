import { router, useIsFocused } from 'expo-router';
import { useCallback, useState } from 'react';

import { permits } from '@/core/policy/access';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { PatientHomeScreen } from '@/features/home/PatientHomeScreen';
import { IntakeFlowScreen } from '@/features/intake/IntakeFlowScreen';
import type { ResolvedNotificationScreen } from '@/features/notifications/notificationTarget';
import { NotificationTargetView } from '@/features/notifications/NotificationTargetView';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { useTabMounted } from '@/navigation/useTabMounted';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';

type HomeLayer =
  | { kind: 'gallery'; recordId: number }
  | { kind: 'intake' }
  | { kind: 'notificationTarget'; target: ResolvedNotificationScreen };

export default function HomeTab() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [stackState, setStackState] = useState<{ generation: number; items: HomeLayer[] }>(() => ({
    generation,
    items: [],
  }));
  const [homeRefreshTick, setHomeRefreshTick] = useState(0);
  const [focusSync, setFocusSync] = useState({ focused: false, tick: 0 });
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  const stack = stackState.generation === generation ? stackState.items : [];

  if (focusSync.focused !== focused) {
    const nextTick =
      focused &&
        mounted &&
        phase === 'active' &&
        permits(tree, 'HOME') &&
        personId &&
        !client.hasCached('N01', { query: { page: 1, page_size: 20 } })
        ? focusSync.tick + 1
        : focusSync.tick;
    setFocusSync({ focused, tick: nextTick });
  }

  const push = useCallback((layer: HomeLayer) => {
    setStackState(cur => ({
      generation,
      items: [...(cur.generation === generation ? cur.items : []), layer],
    }));
  }, [generation]);

  const pop = useCallback(() => {
    setStackState(cur => ({
      generation,
      items: (cur.generation === generation ? cur.items : []).slice(0, -1),
    }));
  }, [generation]);

  const resetStack = useCallback((items: HomeLayer[] = []) => {
    setStackState({ generation, items });
  }, [generation]);

  if (!mounted || phase !== 'active' || !permits(tree, 'HOME') || !personId) return null;

  const layers: SlideLayer[] = stack.map((item, idx) => {
    if (item.kind === 'gallery') {
      return {
        key: `home-gal-${generation}-${item.recordId}-${idx}`,
        content: (
          <GalleryScreen
            client={client}
            role="PATIENT"
            recordId={item.recordId}
            onBack={pop}
          />
        ),
      };
    }

    if (item.kind === 'notificationTarget') {
      const target = item.target;
      const idPart =
        target.kind === 'prescriptions'
          ? `${target.recordId}-${target.prescriptionId}`
          : `${target.recordId}-${target.examId}`;
      return {
        key: `home-notif-${generation}-${target.kind}-${idPart}-${idx}`,
        content: (
          <NotificationTargetView
            client={client}
            currentPersonId={personId}
            target={target}
            onBack={pop}
          />
        ),
      };
    }

    return {
      key: `home-intake-${generation}-${idx}`,
      content: (
        <IntakeFlowScreen
          client={client}
          onCompleted={() => {
            client.invalidate('A71');
            client.invalidate('A70');
            client.invalidate('A87');
            setHomeRefreshTick(n => n + 1);
          }}
          onOpenRecord={() => {
            resetStack();
            router.navigate(href('H'));
          }}
          onOpenDiary={() => {
            resetStack();
            router.navigate(href('J'));
          }}
          onOpenGallery={id => resetStack([{ kind: 'gallery', recordId: id }])}
          onBack={pop}
        />
      ),
    };
  });

  const base = (
    <PatientHomeScreen
      key={`home-${generation}`}
      client={client}
      owner={personId}
      refreshSignal={homeRefreshTick + focusSync.tick}
      onOpenDiary={() => router.navigate(href('J'))}
      onOpenIntake={() => push({ kind: 'intake' })}
      onOpenHistory={() => router.navigate(href('H'))}
      onOpenNotifications={() => router.navigate(href('N'))}
      onOpenNotificationTarget={target => push({ kind: 'notificationTarget', target })}
      onOpenAccount={() => router.navigate(href('A'))}
    />
  );

  return <SlideStack base={base} layers={layers} onPop={pop} />;
}
