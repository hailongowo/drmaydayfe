import { FontProvider } from '@/design/Fonts';
import { RootStack } from '@/navigation/RootStack';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider } from '@/navigation/providers/SessionProvider';

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <FontProvider><RootStack /></FontProvider>
    </SessionProvider>
  );
}
