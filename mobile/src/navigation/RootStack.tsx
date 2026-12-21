import { href } from './routes';
import { Stack } from 'expo-router';
import { createContext, useContext } from 'react';
import { Tree } from '@/core/policy/access';
import { useSession, useActions } from './providers/SessionProvider';

const Access = createContext<Tree>('public');
export const useTree = () => useContext(Access);

export function RootStack() {
  const { tree, generation } = useSession();
  const { showLogin } = useActions();
  return <Access.Provider value={tree}>
    <Stack key={generation} screenOptions={{ headerShown: false, animation: 'none' }}>
      <Stack.Protected guard={tree === 'public' && !showLogin} redirectTo={href(showLogin ? 'L' : tree === 'doctor' ? 'D' : 'J')}><Stack.Screen name="index" /></Stack.Protected>
      <Stack.Protected guard={tree !== 'public'} redirectTo={href('T')}><Stack.Screen name="(home)" options={{ animation: 'slide_from_right' }} /></Stack.Protected>
      <Stack.Protected guard={tree === 'public' && showLogin} redirectTo={href(tree === 'doctor' ? 'D' : tree === 'patient' ? 'J' : 'T')}><Stack.Screen name="login" /></Stack.Protected>
      <Stack.Protected guard={tree === 'public' && showLogin} redirectTo={href(tree === 'doctor' ? 'D' : tree === 'patient' ? 'J' : 'T')}><Stack.Screen name="register" /></Stack.Protected>
      <Stack.Protected guard={tree === 'public' && showLogin} redirectTo={href(tree === 'doctor' ? 'D' : tree === 'patient' ? 'J' : 'T')}><Stack.Screen name="recovery" /></Stack.Protected>
    </Stack>
  </Access.Provider>;
}
