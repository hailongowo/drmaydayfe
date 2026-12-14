import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { readEnvironment } from '@/core/config/environment';

import { useConfigStatus } from './useConfigStatus';

const messages = {
  loading: 'Đang tải cấu hình sàng lọc…',
  ready: 'Đã tải cấu hình sàng lọc.',
  error: 'Không thể tải cấu hình sàng lọc. Vui lòng kiểm tra kết nối.',
};

export default function BootstrapScreen({ children }: { children?: React.ReactNode }) {
  const config = readEnvironment(
    process.env.EXPO_PUBLIC_APP_ENV,
    process.env.EXPO_PUBLIC_API_BASE_URL,
  );
  const status = useConfigStatus(config);

  return (
    <ScreenFrame centered>
      <TextBlock role="header" variant="question" tone="primary" text="DrMayDay" />
      <StatusPanel state={!config.origin ? 'error' : status === 'ready' ? 'success' : status}
        message={config.origin ? messages[status] : 'Cần cấu hình địa chỉ API.'} />
      {config.origin ? children : null}
    </ScreenFrame>
  );
}
