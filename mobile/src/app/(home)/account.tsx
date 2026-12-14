import { Logout } from '@/features/account/session/Logout';
import { useActions } from '@/navigation/providers/SessionProvider';
export default function Account() {
  const { signOut } = useActions();
  return <Logout onPress={signOut} />;
}
