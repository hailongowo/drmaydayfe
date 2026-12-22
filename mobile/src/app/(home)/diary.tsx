import { useIsFocused } from 'expo-router';
import { useState } from 'react';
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

type Aas7Mode =
  | { mode: 'create'; initialDate?: string }
  | { mode: 'edit'; log: Aas7Log };

export default function Diary() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [galleryRecordId, setGalleryRecordId] = useState<number | null>(null);
  const [aas7Mode, setAas7Mode] = useState<Aas7Mode | null>(null);
  const [aas7Refresh, setAas7Refresh] = useState(0);
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  if (!mounted || phase !== 'active' || !permits(tree, 'J') || !personId) return null;

  if (focused && galleryRecordId !== null) {
    return (
      <GalleryScreen
        key={`gal-${generation}-${galleryRecordId}`}
        client={client}
        role="PATIENT"
        recordId={galleryRecordId}
        onBack={() => setGalleryRecordId(null)}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <DiaryScreen
        key={generation}
        client={client}
        owner={personId}
        onOpenGallery={id => setGalleryRecordId(Number(id))}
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
        historySection={<CycleHistorySection key={`hist-${generation}`} client={client} patientId={personId} />}
      />
      {aas7Mode && (
        <Aas7EntryScreen
          key={`aas7-${generation}-${aas7Mode.mode}`}
          client={client}
          mode={aas7Mode.mode}
          initialDate={aas7Mode.mode === 'create' ? aas7Mode.initialDate : undefined}
          existing={aas7Mode.mode === 'edit' ? aas7Mode.log : undefined}
          onBack={() => setAas7Mode(null)}
          onSaved={() => {
            setAas7Mode(null);
            setAas7Refresh(n => n + 1);
          }}
        />
      )}
    </View>
  );
}
