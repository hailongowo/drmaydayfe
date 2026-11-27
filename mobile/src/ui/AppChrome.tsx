import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Route } from '../auth/session';
import { colors } from './theme';

export type Tab = { route: Route; label: string; unread?: number };

export function AppHeader({ title, demo, back, busy }: {
  title: string; demo: boolean; back?: () => void; busy?: boolean;
}) {
  return <View style={styles.header}>
    {back && <Pressable accessibilityRole="button" accessibilityLabel="Quay lại"
      accessibilityState={{ disabled: Boolean(busy) }} disabled={busy} onPress={back}
      style={({ pressed }) => [styles.back, pressed && styles.selected, busy && styles.dim]}>
      <Text style={styles.icon} aria-hidden>‹</Text>
      <Text style={styles.backLabel}>Quay lại</Text>
    </Pressable>}
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    {demo && <Text style={styles.demo}>Bản thử nghiệm</Text>}
  </View>;
}

export function TabBar({ tabs, active, open }: {
  tabs: Tab[]; active: Route; open: (route: Route) => void;
}) {
  return <View accessibilityRole="tablist" style={styles.tabs}>
    {tabs.map(({ route, label, unread }) => {
      const selected = route === active;
      return <Pressable key={route} accessibilityRole="tab" accessibilityState={{ selected }}
        accessibilityLabel={unread ? `${label}, ${unread} chưa đọc` : label}
        onPress={() => open(route)} style={({ pressed }) => [styles.tab, (selected || pressed) && styles.selected]}>
        <Text style={[styles.tabLabel, selected && styles.activeLabel]}>{label}</Text>
        {!!unread && <Text aria-hidden style={styles.count}>{unread > 99 ? '99+' : unread}</Text>}
      </Pressable>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  header: { minHeight: 58, paddingHorizontal: 14, paddingVertical: 5, alignItems: 'center', flexDirection: 'row',
    flexWrap: 'wrap', gap: 8, borderBottomWidth: 1, borderColor: colors.divider, backgroundColor: colors.surface },
  back: { minHeight: 48, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8 },
  backLabel: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  icon: { color: colors.accent, fontSize: 29, lineHeight: 32 },
  title: { flex: 1, flexBasis: 88, color: colors.ink, fontSize: 17, fontWeight: '700' },
  demo: { color: colors.accent, backgroundColor: colors.accentTint, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 5 },
  tabs: { paddingHorizontal: 6, paddingVertical: 4, flexDirection: 'row', gap: 3, borderTopWidth: 1,
    borderColor: colors.divider, backgroundColor: colors.surface },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, paddingVertical: 6,
    minHeight: 48, borderRadius: 8 },
  tabLabel: { color: colors.muted, fontSize: 13, textAlign: 'center', fontWeight: '500' },
  activeLabel: { color: colors.accent, fontWeight: '700' },
  count: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  selected: { backgroundColor: colors.accentTint },
  dim: { opacity: 0.65 },
});
