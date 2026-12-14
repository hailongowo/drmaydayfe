import { useFonts } from 'expo-font';
import { createContext, type ReactNode } from 'react';

export const family = {
  400: 'BeVietnamPro-Regular', 600: 'BeVietnamPro-SemiBold', 700: 'BeVietnamPro-Bold',
} as const;

const sources = {
  [family[400]]: require('../../assets/fonts/BeVietnamPro-Regular.ttf'),
  [family[600]]: require('../../assets/fonts/BeVietnamPro-SemiBold.ttf'),
  [family[700]]: require('../../assets/fonts/BeVietnamPro-Bold.ttf'),
};

export const FontsReady = createContext(false);

export function FontProvider({ children }: { children: ReactNode }) {
  const [loaded] = useFonts(sources);
  return <FontsReady.Provider value={loaded}>{children}</FontsReady.Provider>;
}
