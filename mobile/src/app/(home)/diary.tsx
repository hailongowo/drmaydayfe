import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { permits } from '@/core/policy/access';
import type { Aas7Log } from '@/features/aas7/aas7';
import { Aas7EntryScreen } from '@/features/aas7/Aas7EntryScreen';
import { Aas7Section } from '@/features/aas7/Aas7Section';
import { CycleHistorySection } from '@/features/diary/history/CycleHistorySection';
import { DiaryScreen } from '@/features/diary/today/DiaryScreen';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { useTabMounted } from '@/navigation/useTabMounted';
import { SlideStack, type SlideLayer } from '@/shared/motion/SlideStack';

type Aas7Mode =
  | { mode: 'create'; initialDate?: string }
  | { mode: 'edit'; log: Aas7Log };

export default function Diary() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [galleryRecordId, setGalleryRecordId] = useState<number | null>(null);
  const [aas7Mode, setAas7Mode] = useState<Aas7Mode | null>(null);
  const [aas7Banner, setAas7Banner] = useState('');
  const [aas7Refresh, setAas7Refresh] = useState(0);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [diaryFocusTick, setDiaryFocusTick] = useState(0);
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);
  const prevFocusedRef = useRef(focused);

  useEffect(() => {
    const wasFocused = prevFocusedRef.current;
    prevFocusedRef.current = focused;
    if (mounted && focused && !wasFocused) {
      setDiaryFocusTick(n => n + 1);
    }
  }, [focused, mounted]);

  if (!mounted || phase !== 'active' || !permits(tree, 'J') || !personId) return null;

  const layers: SlideLayer[] =
    galleryRecordId !== null
      ? [
        {
          key: `gal-${generation}-${galleryRecordId}`,
          content: (
            <GalleryScreen
              client={client}
              role="PATIENT"
              recordId={galleryRecordId}
              onBack={() => setGalleryRecordId(null)}
            />
          ),
        },
      ]
      : [];

  const base = (
    <View style={{ flex: 1 }}>
      <DiaryScreen
        key={generation}
        client={client}
        owner={personId}
        refreshSignal={diaryFocusTick}
        externalBanner={aas7Banner}
        onOpenGallery={id => setGalleryRecordId(Number(id))}
        onCyclesMutated={() => setHistoryRefresh(n => n + 1)}
        onRefreshAll={() => {
          setAas7Banner('');
          setAas7Refresh(n => n + 1);
          setHistoryRefresh(n => n + 1);
        }}
        aas7Section={
          <Aas7Section
            key={`aas7-sec-${generation}`}
            client={client}
            patientId={personId}
            refreshSignal={aas7Refresh}
            onCreateNew={initialDate => setAas7Mode({ mode: 'create', initialDate })}
            onEditLog={log => setAas7Mode({ mode: 'edit', log })}
          />
        }
        historySection={
          <CycleHistorySection
            key={`hist-${generation}`}
            client={client}
            patientId={personId}
            refreshSignal={historyRefresh}
          />
        }
      />
      {aas7Mode && (
        <Aas7EntryScreen
          key={`aas7-${generation}-${aas7Mode.mode}`}
          client={client}
          mode={aas7Mode.mode}
          initialDate={aas7Mode.mode === 'create' ? aas7Mode.initialDate : undefined}
          existing={aas7Mode.mode === 'edit' ? aas7Mode.log : undefined}
          onBack={() => setAas7Mode(null)}
          onSaved={message => {
            setAas7Mode(null);
            setAas7Banner(message);
            setAas7Refresh(n => n + 1);
          }}
        />
      )}
    </View>
  );

  return <SlideStack base={base} layers={layers} onPop={() => setGalleryRecordId(null)} />;
}
