import { useRef, useState } from 'react';
import { type HostInstance, View } from 'react-native';

import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';

export function Logout({ onPress }: { onPress: () => void }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const triggerRef = useRef<HostInstance>(null);

  return (
    <View ref={triggerRef}>
      <ActionButton
        icon="logout"
        label="Đăng xuất"
        variant="danger"
        onPress={() => setConfirmOpen(true)}
      />
      <ConfirmDialog
        visible={confirmOpen}
        summary="Đăng xuất khỏi tài khoản?"
        detail="Dữ liệu phiên hiện tại trên thiết bị sẽ được xóa an toàn. Bạn sẽ cần đăng nhập lại để tiếp tục."
        confirmLabel="Đăng xuất"
        danger
        trigger={triggerRef}
        cancel={() => setConfirmOpen(false)}
        confirm={() => {
          setConfirmOpen(false);
          onPress();
        }}
      />
    </View>
  );
}
