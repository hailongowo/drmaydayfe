import { LoginScreen } from '@/features/auth/LoginScreen';
import { useSession, useActions } from '@/navigation/providers/SessionProvider';

export default function Login() {
  const { phase } = useSession();
  const { signIn, leave } = useActions();
  return <LoginScreen submit={signIn} back={leave} expired={phase === 'expired'} />;
}
