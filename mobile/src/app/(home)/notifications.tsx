import { useIsFocused } from 'expo-router';

import { permits } from '@/core/policy/access';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { useTabMounted } from '@/navigation/useTabMounted';

export default function NotificationsTab() {
  const { client } = useActions();
  const { generation, personId, tree, phase } = useSession();
  const focused = useIsFocused();
  const mounted = useTabMounted(focused, generation);

  if (!mounted || phase !== 'active' || !permits(tree, 'N') || !personId) return null;

  return <NotificationsScreen key={`notif-${generation}`} client={client} owner={personId} />;
}
