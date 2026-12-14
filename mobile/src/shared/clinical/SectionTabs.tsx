import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, sizes, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

export type SectionTabItem<T extends string> = {
  id: T;
  label: string;
};

type Props<T extends string> = {
  tabs: readonly SectionTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
};

export function SectionTabs<T extends string>({ tabs, active, onChange }: Props<T>) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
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
            <TextBlock
              variant="caption"
              tone={selected ? 'onStrong' : 'primary'}
              text={tab.label}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  tab: {
    minHeight: sizes.target,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabSelected: {
    backgroundColor: colors.primary,
  },
  tabPressed: {
    opacity: 0.85,
  },
});
