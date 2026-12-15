import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

export type SectionTabItem<T extends string> = {
  id: T;
  label: string;
  icon?: IconName;
};

type Props<T extends string> = {
  tabs: readonly SectionTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
};

export function SectionTabs<T extends string>({ tabs, active, onChange }: Props<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
    >
      {tabs.map(tab => {
        const selected = tab.id === active;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.id)}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.tabSelected,
              pressed && styles.tabPressed,
            ]}
          >
            {tab.icon && (
              <Icon name={tab.icon} color={selected ? colors.onStrong : colors.primary} size={18} />
            )}
            <TextBlock
              variant="caption"
              tone={selected ? 'onStrong' : 'primary'}
              text={tab.label}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.gap,
    paddingVertical: 2,
  },
  tab: {
    flexDirection: 'row',
    minHeight: sizes.target,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  tabSelected: {
    backgroundColor: colors.primary,
  },
  tabPressed: {
    opacity: 0.85,
  },
});
