import { useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, type HostInstance, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { TextBlock } from './TextBlock';

export type ActionButtonProps = {
  label: string;
  accessibilityLabel?: string;
  icon?: IconName;
  trailingIcon?: IconName;
  variant?: 'primary' | 'secondary' | 'danger' | 'text';
  size?: 'default' | 'compact';
  onPress: () => void;
  busy?: boolean;
  busyLabel?: string;
  busyIndicatorTestID?: string;
  disabled?: boolean;
  disabledReason?: string;
  hideDisabledReason?: boolean;
  content?: ReactNode;
  ref?: Ref<HostInstance>;
};

export function ActionButton({ label, accessibilityLabel, icon, trailingIcon, variant = 'primary', size = 'default', onPress, busy = false,
  busyLabel = 'Đang xử lý…', busyIndicatorTestID, disabled = false, disabledReason, hideDisabledReason = false, content, ref }: ActionButtonProps) {
  const [focused, setFocused] = useState(false);
  const locked = busy || disabled;
  const strong = variant === 'primary' || variant === 'danger';
  const inactive = disabled && !busy;
  const compact = size === 'compact';
  const tone = inactive ? 'disabled' : strong ? 'onStrong' : 'primary';
  const caption = busy ? busyLabel : label;
  const accessibleName = busy ? busyLabel : (accessibilityLabel ?? label);
  const iconSize = compact ? 18 : sizes.icon;
  return <View pointerEvents={locked ? 'none' : 'auto'}>
    <PressableScale ref={ref} scaleTo={0.965} accessibilityRole="button" accessibilityLabel={accessibleName}
      accessibilityHint={inactive ? (disabledReason ?? 'Tạm thời không khả dụng.') : undefined}
      accessibilityState={{ disabled: locked, busy }} disabled={locked}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onPress={locked ? undefined : onPress}
      style={({ pressed }) => [styles.button, compact && styles.compactButton, {
        backgroundColor: strong
          ? pressed
            ? (variant === 'danger' ? colors.dangerPressed : colors.primaryPressed)
            : colors[variant]
          : pressed ? colors.selected : colors.surface,
        borderColor: variant === 'secondary' ? colors.primary : 'transparent',
      }, inactive && (variant === 'text' ? styles.inactiveText : styles.inactive), focused && styles.focus]}>
      {content ?? <>
        {busy ? (
          <ActivityIndicator testID={busyIndicatorTestID} size="small" color={colors[tone]} />
        ) : (
          icon && <Icon name={icon} color={colors[tone]} size={iconSize} />
        )}
        <View style={compact ? styles.compactLabelWrap : styles.labelWrap}>
          <TextBlock variant="action" tone={tone} text={caption} style={compact ? styles.compactLabel : undefined} />
        </View>
        {!busy && trailingIcon && <Icon name={trailingIcon} color={colors[tone]} size={iconSize} />}
      </>}
    </PressableScale>
    {inactive && !hideDisabledReason && !compact && <TextBlock variant="caption" text={disabledReason ?? 'Tạm thời không khả dụng.'} />}
  </View>;
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row', gap: space.gap, minHeight: sizes.target, minWidth: sizes.target, paddingHorizontal: space.padding,
    paddingVertical: space.gap, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.control, borderWidth: sizes.focus,
  },
  compactButton: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
    borderWidth: 1.5,
  },
  labelWrap: { flexShrink: 1 },
  compactLabelWrap: { flexShrink: 0 },
  compactLabel: { fontSize: 15, lineHeight: 20 },
  inactive: { backgroundColor: colors.disabledSurface, borderColor: colors.disabled },
  inactiveText: { backgroundColor: 'transparent', borderColor: 'transparent' },
  focus: { outlineWidth: sizes.focus, outlineOffset: 2, outlineColor: colors.ink },
});
