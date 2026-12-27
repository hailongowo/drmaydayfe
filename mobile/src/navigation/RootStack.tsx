import { Stack } from 'expo-router';
import { createContext, useContext } from 'react';
import { Tree } from '@/core/policy/access';
import { useSession, useActions } from './providers/SessionProvider';

const Access = createContext<Tree>('public');
export const useTree = () => useContext(Access);

export function RootStack() {
  const { tree, generation } = useSession();
  const { showLogin } = useActions();
  const authRedirect = tree === 'patient' ? '(home)' : 'index';
  return <Access.Provider value={tree}>
    <Stack key={generation} screenOptions={{ headerShown: false, animation: 'none' }}>
      <Stack.Protected guard={tree === 'public' && !showLogin} redirectTo={showLogin ? 'login' : '(home)'}><Stack.Screen name="index" /></Stack.Protected>
      <Stack.Protected guard={tree !== 'public'} redirectTo="index"><Stack.Screen name="(home)" options={{ animation: 'slide_from_right' }} /></Stack.Protected>
      <Stack.Protected guard={tree === 'public' && showLogin} redirectTo={authRedirect}><Stack.Screen name="login" /></Stack.Protected>
      <Stack.Protected guard={tree === 'public' && showLogin} redirectTo={authRedirect}><Stack.Screen name="register" /></Stack.Protected>
      <Stack.Protected guard={tree === 'public' && showLogin} redirectTo={authRedirect}><Stack.Screen name="recovery" /></Stack.Protected>
    </Stack>
  </Access.Provider>;
}
