import { useState, useSyncExternalStore } from 'react';

import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { readEnvironment } from '@/core/config/environment';
import { useOffline } from '@/core/network/offline';

import { Gate } from './gate';
import { Questionnaire } from './Questionnaire';
import { useConfigStatus } from './useConfigStatus';

const messages = {
  offline: 'Bạn đang ngoại tuyến. Đang dùng bộ câu hỏi có sẵn.',
  ready: 'Đã tải cấu hình sàng lọc.',
  invalid: 'Cấu hình sàng lọc không hợp lệ.',
  error: 'Không thể tải cấu hình sàng lọc. Vui lòng kiểm tra kết nối.',
};

export default function BootstrapScreen({ gate, children }: { gate?: Gate; children?: React.ReactNode }) {
  const [retryKey, setRetryKey] = useState(0);
  const config = readEnvironment(
    process.env.EXPO_PUBLIC_APP_ENV,
    process.env.EXPO_PUBLIC_API_BASE_URL,
  );
  const status = useConfigStatus(config, gate, retryKey);
  const offline = useOffline();
  const pack = useSyncExternalStore(gate?.subscribe ?? (() => () => { }), () => gate?.pack);
  const online = !!config.origin && !offline && status === 'ready' && !!gate?.canSubmit();
  if (gate && pack) return <Questionnaire gate={gate} pack={pack}
    online={online}
    message={!config.origin ? 'Ứng dụng chưa được kết nối hệ thống.' : status === 'invalid' || status === 'ready' && !online
      ? 'Bộ câu hỏi sàng lọc đã thay đổi. Vui lòng tải lại trước khi gửi kết quả.'
      : status === 'offline' || status === 'error' ? '' : messages[status]}>{config.origin ? children : null}</Questionnaire>;

  const panelState = !config.origin || status === 'invalid' || status === 'offline' ? 'error' : status === 'ready' ? 'success' : status;

  return (
    <ScreenFrame overlay="ambient" centered>
      <TextBlock role="header" variant="question" tone="primary" text="DrMayDay" />
      <StatusPanel
        state={panelState}
        message={config.origin ? messages[status] : 'Ứng dụng chưa được kết nối hệ thống.'}
        retry={config.origin && panelState === 'error' ? () => setRetryKey(k => k + 1) : undefined}
      />
      <TextBlock text="Chưa có bộ câu hỏi được phê duyệt trên thiết bị." />
      {config.origin ? children : null}
    </ScreenFrame>
  );
}
