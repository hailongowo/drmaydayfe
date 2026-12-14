import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { readEnvironment } from '@/core/config/environment';

export default function BootstrapScreen() {
  const config = readEnvironment(
    process.env.EXPO_PUBLIC_APP_ENV,
    process.env.EXPO_PUBLIC_API_BASE_URL,
  );

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>DrMayDay</Text>
        <Text style={styles.body}>Ứng dụng đã khởi động.</Text>
        <Text style={styles.body}>Môi trường · {config.name ?? 'Chưa cấu hình đúng'}</Text>
        <Text style={styles.body}>
          {config.origin ? 'Địa chỉ API hợp lệ.' : 'Cần cấu hình địa chỉ API.'}
        </Text>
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
