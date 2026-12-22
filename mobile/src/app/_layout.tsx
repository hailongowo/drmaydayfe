import { FontProvider } from '@/design/Fonts';
import { RootStack } from '@/navigation/RootStack';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SessionProvider } from '@/navigation/providers/SessionProvider';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SessionProvider>
        <StatusBar style="dark" />
        <FontProvider><RootStack /></FontProvider>
      </SessionProvider>
    </GestureHandlerRootView>
  );
}
