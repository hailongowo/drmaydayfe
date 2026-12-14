import { router } from 'expo-router';

import { RegisterScreen } from '@/features/auth/register/RegisterScreen';
import { useActions, useSession } from '@/navigation/providers/SessionProvider';
import { href } from '@/navigation/routes';

export default function Register() {
  const { phase } = useSession();
  const { client, announce } = useActions();
  if (phase === 'active') return null;
  return (
    <RegisterScreen
      client={client}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace(href('L'));
      }}
      onSuccess={() => {
        announce('Đã tạo tài khoản bệnh nhân. Vui lòng đăng nhập.');
        if (router.canGoBack()) router.back();
        else router.replace(href('L'));
      }}
    />
  );
}
