import { ActionButton } from '@/shared/ui/ActionButton';

export function Logout({ onPress }: { onPress: () => void }) {
  return <ActionButton icon="logout" label="Đăng xuất" variant="danger" onPress={onPress} />;
}
