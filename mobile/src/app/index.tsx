import { Pressable, Text } from 'react-native';
import BootstrapScreen from '@/features/triage/BootstrapScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';

export default function Triage() {
  const { notice, enter } = useActions();
  const { phase } = useSession();
  const ready = phase === 'active' || phase === 'guest' || phase === 'expired';
  return <BootstrapScreen>
    {notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
    {ready && <Pressable accessibilityRole="button" onPress={enter} style={{ minHeight: 52, justifyContent: 'center' }}>
      <Text style={{ fontSize: 16, fontWeight: '600', color: '#006E69' }}>Dành cho nhân viên</Text>
    </Pressable>}
  </BootstrapScreen>;
}
