import { TextBlock } from '@/shared/ui/TextBlock';
import BootstrapScreen from '@/features/triage/BootstrapScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

export default function Triage() {
  const { notice, gate } = useActions();
  const { phase } = useSession();
  if (phase === 'restoring' || phase === 'refreshing') return null;
  return <BootstrapScreen gate={gate}>
    {notice ? <TextBlock announce text={notice} /> : null}
  </BootstrapScreen>;
}
