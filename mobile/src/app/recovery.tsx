import { router } from 'expo-router';

import { RecoveryScreen } from '@/features/auth/recovery/RecoveryScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';

export default function Recovery() {
  const { phase } = useSession();
  const { client, announce } = useActions();
  if (phase === 'active') return null;
  return (
    <RecoveryScreen
      client={client}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace(href('L'));
      }}
      onSuccess={() => {
        announce('Đã đặt lại mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.');
        if (router.canGoBack()) router.back();
        else router.replace(href('L'));
      }}
    />
  );
}
