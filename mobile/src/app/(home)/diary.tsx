import { useIsFocused } from 'expo-router';
import { useState } from 'react';

import { permits } from '@/core/policy/access';
import { CycleHistorySection } from '@/features/diary/history/CycleHistorySection';
import { DiaryScreen } from '@/features/diary/today/DiaryScreen';
import { GalleryScreen } from '@/features/gallery/GalleryScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

export default function Diary() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const [galleryRecordId, setGalleryRecordId] = useState<number | null>(null);
  const focused = useIsFocused();

  if (!focused || phase !== 'active' || !permits(tree, 'J') || !personId) return null;

  if (galleryRecordId !== null) {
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
    <DiaryScreen
      key={generation}
      client={client}
      owner={personId}
      onOpenGallery={id => setGalleryRecordId(Number(id))}
      historySection={<CycleHistorySection key={`hist-${generation}`} client={client} patientId={personId} />}
    />
  );
}
