import { ActionButton } from '@/shared/ui/ActionButton';

export function Logout({ onPress }: { onPress: () => void }) {
  return <ActionButton label="Đăng xuất" variant="danger" onPress={onPress} />;
}
