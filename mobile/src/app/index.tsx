import { ActionButton } from '@/shared/ui/ActionButton';
import { TextBlock } from '@/shared/ui/TextBlock';
import BootstrapScreen from '@/features/triage/BootstrapScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

export default function Triage() {
  const { notice, enter } = useActions();
  const { phase } = useSession();
  const ready = phase === 'active' || phase === 'guest' || phase === 'expired';
  return <BootstrapScreen>
    {notice && <TextBlock announce text={notice} />}
    {ready && <ActionButton variant="text" onPress={enter} label="Dành cho nhân viên" />}
  </BootstrapScreen>;
}
