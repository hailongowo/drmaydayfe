import { FontProvider } from '@/design/Fonts';
import { LaunchScreen } from '@/features/triage/LaunchScreen';
import { RootStack } from '@/navigation/RootStack';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SessionProvider, useSession } from '@/navigation/providers/SessionProvider';

function AppShell() {
  const { phase } = useSession();
  const ready = phase !== 'restoring' && phase !== 'refreshing';
  return (
    <LaunchScreen ready={ready}>
      <RootStack />
    </LaunchScreen>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SessionProvider>
          <StatusBar style="dark" />
          <FontProvider><AppShell /></FontProvider>
        </SessionProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
