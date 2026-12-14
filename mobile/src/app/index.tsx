import { ActionButton } from '@/shared/ui/ActionButton';
import { TextBlock } from '@/shared/ui/TextBlock';
import BootstrapScreen from '@/features/triage/BootstrapScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

export default function Triage() {
  const { notice, enter, gate } = useActions();
  const { phase } = useSession();
  if (phase === 'restoring' || phase === 'refreshing') return null;
  const ready = phase === 'active' || phase === 'guest' || phase === 'expired';
  return <BootstrapScreen gate={gate}>
    {notice && <TextBlock announce text={notice} />}
    {ready && <ActionButton variant="text" onPress={enter} label="Đăng nhập ngay" trailingIcon="arrow-right" />}
  </BootstrapScreen>;
}
