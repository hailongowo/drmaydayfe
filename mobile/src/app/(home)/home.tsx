import { router, useIsFocused } from 'expo-router';

import { permits } from '@/core/policy/access';
import { PatientHomeScreen } from '@/features/home/PatientHomeScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';
import { useTabMounted } from '@/navigation/useTabMounted';

export default function HomeTab() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  if (!mounted || phase !== 'active' || !permits(tree, 'HOME') || !personId) return null;

  return (
    <PatientHomeScreen
      key={`home-${generation}`}
      client={client}
      owner={personId}
      onOpenDiary={() => router.navigate(href('J'))}
      onOpenHistory={() => router.navigate(href('H'))}
      onOpenNotifications={() => router.navigate(href('N'))}
      onOpenAccount={() => router.navigate(href('A'))}
    />
  );
}
