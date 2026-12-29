import { router } from 'expo-router';
import { useEffect, useSyncExternalStore } from 'react';
import { BackHandler } from 'react-native';
import { useOfflineGuard } from '@/core/network/offline';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { LaunchScreen } from '@/features/triage/LaunchScreen';
import { useSession, useActions } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';

export default function Login() {
  const { phase, expiredReason } = useSession();
  const { signIn, leave, gate, retry, notice, announce, prefillLoginId } = useActions();
  const { guardOffline } = useOfflineGuard();
  const { binding } = useSyncExternalStore(gate.subscribe, gate.snapshot);
  useEffect(() => {
    if (phase !== 'active') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { leave(); return true; });
    return () => listener.remove();
  }, [phase, leave]);
  if (phase === 'active') {
    if (binding !== 'blocked' && binding !== 'retry') {
      return (
        <LaunchScreen
          ready={false}
          testID="session-binding-screen"
          caption={null}
          holdMs={0}
          animateEnter={false}
        />
      );
    }
    return <ScreenFrame overlay="ambient" centered>
      <TextBlock announce text={binding === 'blocked' ? 'Không thể xác minh chủ phiên sàng lọc.' :
        'Chưa gắn được phiên sàng lọc. Kiểm tra kết nối rồi thử lại.'} />
      {binding === 'retry' && (
        <ActionButton
          label="Thử lại"
          onPress={() => {
            if (guardOffline('Cần có kết nối mạng để gắn phiên sàng lọc.')) return;
            retry();
          }}
        />
      )}
      <ActionButton variant="text" label="Đăng xuất và về sàng lọc" onPress={leave} />
    </ScreenFrame>;
  }
  return (
    <LoginScreen
      submit={signIn}
      back={leave}
      expired={phase === 'expired'}
      expiredReason={expiredReason}
      notice={notice}
      initialIdentifier={prefillLoginId}
      onRegister={() => {
        announce('');
        router.push(href('R'));
      }}
      onRecovery={() => {
        announce('');
        router.push(href('F'));
      }}
    />
  );
}
