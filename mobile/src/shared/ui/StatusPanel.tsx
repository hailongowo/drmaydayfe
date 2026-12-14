import { View } from 'react-native';

import { space } from '@/design/tokens';
import { ActionButton } from './ActionButton';
import { TextBlock } from './TextBlock';

export type StatusPanelProps = { message: string } & (
  | { state: 'loading' | 'empty' | 'success' }
  | { state: 'saved'; updatedAt: string }
  | { state: 'error'; retry?: () => void }
);

export function StatusPanel(props: StatusPanelProps) {
  const error = props.state === 'error';
  const text = props.state === 'saved'
    ? `${props.message}\nBản lưu lúc ${props.updatedAt}` : props.message;
  return <View style={{ gap: space.gap }}>
    <TextBlock announce role={error ? 'alert' : 'text'} tone={error ? 'danger' : 'ink'} text={text} />
    {error && props.retry && <ActionButton variant="secondary" label="Thử lại" onPress={props.retry} />}
  </View>;
}
