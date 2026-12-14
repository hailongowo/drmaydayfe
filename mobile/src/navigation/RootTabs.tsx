import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useContext, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { permits } from '@/core/policy/access';
import { colors, sizes, space } from '@/design/tokens';
import { createSheetGuard, SheetGuard } from '@/shared/forms/FormSheet';
import { TextBlock } from '@/shared/ui/TextBlock';
import { useTree } from './RootStack';

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const guard = useContext(SheetGuard);
  return <View style={[styles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
    {state.routes.map((route, index) => {
      const selected = state.index === index;
      const title = descriptors[route.key].options.title ?? route.name;
      function activate() {
        const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (!selected && !event.defaultPrevented) navigateToTab(route.key);
      }
      return <Pressable key={route.key} accessibilityRole="tab" accessibilityLabel={title}
        accessibilityState={{ selected }} onPress={() => guard ? guard.request(activate) : activate()}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
        style={({ pressed }) => [styles.tab, (selected || pressed) && styles.active, selected && styles.selected]}>
        <TextBlock text={title} variant="caption" tone={selected ? 'primary' : 'ink'} />
      </Pressable>;
    })}
  </View>;
}

export function RootTabs() {
  const tree = useTree();
  const [guard] = useState(createSheetGuard);
  if (tree === 'public') return null;
  return <SheetGuard.Provider value={guard}>
    <Tabs key={tree} backBehavior="initialRoute" tabBar={props => <TabBar {...props} />}
      screenOptions={{ headerTintColor: colors.ink, sceneStyle: { backgroundColor: colors.surface } }}>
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
    </Tabs>
  </SheetGuard.Provider>;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.surface },
  tab: {
    flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: sizes.target,
    padding: space.gap, borderTopWidth: sizes.focus, borderTopColor: colors.divider
  },
  active: { backgroundColor: colors.selected },
  selected: { borderTopColor: colors.primary },
});
