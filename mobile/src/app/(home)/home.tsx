import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { permits } from '@/core/policy/access';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { PatientHomeScreen } from '@/features/home/PatientHomeScreen';
import { IntakeFlowScreen } from '@/features/intake/IntakeFlowScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { useTabMounted } from '@/navigation/useTabMounted';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';

type HomeLayer =
  | { kind: 'gallery'; recordId: number }
  | { kind: 'intake' };

export default function HomeTab() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [stack, setStack] = useState<HomeLayer[]>([]);
  const [homeRefreshTick, setHomeRefreshTick] = useState(0);
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);
  const prevFocusedRef = useRef(focused);

  useEffect(() => {
    const wasFocused = prevFocusedRef.current;
    prevFocusedRef.current = focused;
    if (mounted && focused && !wasFocused) {
      setHomeRefreshTick(n => n + 1);
    }
  }, [focused, mounted]);

  if (!mounted || phase !== 'active' || !permits(tree, 'HOME') || !personId) return null;

  const pop = () => setStack(cur => cur.slice(0, -1));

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
            setStack([]);
            router.navigate(href('H'));
          }}
          onOpenDiary={() => {
            setStack([]);
            router.navigate(href('J'));
          }}
          onOpenGallery={id => setStack([{ kind: 'gallery', recordId: id }])}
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
      refreshSignal={homeRefreshTick}
      onOpenDiary={() => router.navigate(href('J'))}
      onOpenGallery={id => setStack(cur => [...cur, { kind: 'gallery', recordId: Number(id) }])}
      onOpenIntake={() => setStack(cur => [...cur, { kind: 'intake' }])}
      onOpenHistory={() => router.navigate(href('H'))}
      onOpenNotifications={() => router.navigate(href('N'))}
      onOpenAccount={() => router.navigate(href('A'))}
    />
  );

  return <SlideStack base={base} layers={layers} onPop={pop} />;
}
