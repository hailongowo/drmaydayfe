import { router } from 'expo-router';

import { RegisterScreen } from '@/features/auth/register/RegisterScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';

export default function Register() {
  const { phase } = useSession();
  const { client, announce, setPrefillLoginId } = useActions();
  if (phase === 'active') return null;
  return (
    <RegisterScreen
      client={client}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace(href('L'));
      }}
      onSuccess={username => {
        if (username) setPrefillLoginId(username);
        announce('Tài khoản đã sẵn sàng. Nhập mật khẩu để đăng nhập.');
        if (router.canGoBack()) router.back();
        else router.replace(href('L'));
      }}
    />
  );
}
