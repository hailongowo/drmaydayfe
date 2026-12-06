import { useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';
import { InputFocus, useKeyboardScroll } from './FocusedInput';

export function Overlay({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const { scroll, scrollOffset, revealInput, keyboardVisible } = useKeyboardScroll();
  return <Modal transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
      <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
      <View style={styles.card} accessibilityViewIsModal>
        <View style={styles.row}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng" style={styles.close} onPress={close}>
            <Text aria-hidden style={styles.label}>×</Text>
          </Pressable>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16} onScroll={({ nativeEvent }) => { scrollOffset.current = nativeEvent.contentOffset.y; }}
          contentContainerStyle={[styles.body, keyboardVisible && { paddingBottom: 64 }]}>
          <InputFocus.Provider value={revealInput}>{children}</InputFocus.Provider>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function SectionTabs<T extends string>({ items, selected, select }: {
  items: readonly { id: T; label: string }[]; selected: T; select: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const options = items.map(({ id, label }) => <Pressable key={id} accessibilityRole="tab"
    accessibilityState={{ selected: selected === id }} style={[styles.tab, selected === id && styles.selected]}
    onPress={() => { setOpen(false); select(id); }}>
    <Text style={styles.label}>{label}</Text>
  </Pressable>);
  if (items.length < 2) return null;
  if (items.length <= 3) return <View accessibilityRole="tablist" style={styles.row}>{options}</View>;
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={items.find(({ id }) => id === selected)?.label}
      accessibilityHint="Chọn mục" accessibilityState={{ expanded: open }}
      style={[styles.tab, styles.selected]} onPress={() => { Keyboard.dismiss(); setOpen(true); }}>
      <Text style={styles.label}>{items.find(({ id }) => id === selected)?.label} ▾</Text>
    </Pressable>
    {open && <Overlay title="Chọn mục" close={() => setOpen(false)}>{options}</Overlay>}
  </>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: '#0007' },
  card: { alignSelf: 'center', width: '100%', maxWidth: 520, maxHeight: '90%', borderRadius: 14, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { flex: 1, paddingLeft: 16, color: colors.ink, fontSize: 17, fontWeight: '700' },
  close: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 10 },
  tab: { minHeight: 48, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 8, justifyContent: 'center' },
  selected: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600' },
});
