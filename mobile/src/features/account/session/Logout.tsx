import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';

export function Logout({ onPress }: { onPress: () => void }) {
  return <ScreenFrame safeInsets={{ top: 0, bottom: 0 }}>
    <ActionButton label="Đăng xuất" variant="danger" onPress={onPress} />
  </ScreenFrame>;
}
