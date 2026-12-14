import { Pressable, Text } from 'react-native';
export function Logout({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={{ margin: 24, minHeight: 52, justifyContent: 'center' }}>
    <Text style={{ fontSize: 16, fontWeight: '600', color: '#A02626' }}>Đăng xuất</Text>
  </Pressable>;
}
