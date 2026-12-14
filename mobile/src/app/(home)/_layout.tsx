import { Tabs } from 'expo-router';
import { permits } from '@/core/policy/access';
import { useTree } from '@/navigation/RootStack';

export default function Home() {
  const tree = useTree();
  if (tree === 'public') return null;
  return <Tabs key={tree} backBehavior="initialRoute"
    screenOptions={{ tabBarActiveTintColor: '#006E69', tabBarIcon: () => null, tabBarIconStyle: { display: 'none' }, tabBarLabelStyle: { fontSize: 15 } }}>
    <Tabs.Protected guard={permits(tree, 'D')}>
      <Tabs.Screen name="records" options={{ title: 'Bệnh án' }} />
    </Tabs.Protected>
    <Tabs.Protected guard={permits(tree, 'J')}>
      <Tabs.Screen name="diary" options={{ title: 'Nhật ký' }} />
      <Tabs.Screen name="history" options={{ title: 'Lịch sử' }} />
    </Tabs.Protected>
    <Tabs.Protected guard={permits(tree, 'A')}>
      <Tabs.Screen name="account" options={{ title: 'Tài khoản' }} />
    </Tabs.Protected>
  </Tabs>;
}
