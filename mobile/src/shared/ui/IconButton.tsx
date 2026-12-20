import { useState, type Ref } from 'react';
import { type HostInstance, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, sizes } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';

export type IconButtonProps = {
  icon: IconName;
  label: string;
  onPress: () => void;
  variant?: 'ghost' | 'tinted' | 'outlined' | 'danger' | 'dark';
  disabled?: boolean;
  badge?: boolean;
  size?: number;
  ref?: Ref<HostInstance>;
};

export function IconButton({
  icon,
  label,
  onPress,
  variant = 'ghost',
  disabled = false,
  badge = false,
  size = sizes.icon,
  ref,
}: IconButtonProps) {
  const [focused, setFocused] = useState(false);

  const iconColor = disabled
    ? colors.disabled
    : variant === 'danger'
      ? colors.danger
      : variant === 'dark'
        ? colors.onStrong
        : colors.primary;

  return (
    <PressableScale
      ref={ref}
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'tinted' && styles.tinted,
        variant === 'outlined' && styles.outlined,
        variant === 'danger' && styles.danger,
        variant === 'dark' && styles.dark,
        pressed && (variant === 'dark' ? styles.darkPressed : styles.pressed),
        disabled && styles.disabled,
        focused && styles.focus,
      ]}
    >
      <Icon name={icon} color={iconColor} size={size} />
      {badge && <View style={styles.badge} />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: sizes.target,
    minHeight: sizes.target,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  tinted: {
    backgroundColor: colors.selected,
  },
  outlined: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  danger: {
    backgroundColor: colors.offlineSurface,
    borderColor: colors.danger,
  },
  dark: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  pressed: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  darkPressed: {
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  disabled: {
    backgroundColor: colors.disabledSurface,
    borderColor: colors.disabled,
    opacity: 0.7,
  },
  focus: {
    outlineWidth: sizes.focus,
    outlineOffset: 2,
    outlineColor: colors.ink,
  },
  badge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
});
