import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { readEnvironment } from '@/core/config/environment';

import { useConfigStatus } from './useConfigStatus';

const messages = {
  loading: 'Đang tải cấu hình sàng lọc…',
  ready: 'Đã tải cấu hình sàng lọc.',
  error: 'Không thể tải cấu hình sàng lọc. Vui lòng kiểm tra kết nối.',
};

export default function BootstrapScreen({ children }: { children?: React.ReactNode }) {
  const config = readEnvironment(
    process.env.EXPO_PUBLIC_APP_ENV,
    process.env.EXPO_PUBLIC_API_BASE_URL,
  );
  const status = useConfigStatus(config);

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>DrMayDay</Text>
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {config.origin ? messages[status] : 'Cần cấu hình địa chỉ API.'}
        </Text>
        {config.origin ? children : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, justifyContent: 'center', gap: 8, padding: 24 },
  title: { fontSize: 24, lineHeight: 36, fontWeight: '700', color: '#006E69' },
  body: { fontSize: 16, lineHeight: 24, color: '#193937' },
});
