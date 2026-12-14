import { View } from 'react-native';
import { space } from '@/design/tokens';
import { TextBlock } from './TextBlock';

export type SourceValueProps = {
  label: string;
  value: string | number | boolean | null | undefined;
  source?: string;
  unit?: string;
};

export function SourceValue({ label, value, source, unit }: SourceValueProps) {
  const missing = value == null || (typeof value === 'string' && !value.trim());
  const display = typeof value === 'boolean' ? value ? 'Có' : 'Không' : String(value);
  return <View style={{ gap: space.gap }}>
    <TextBlock variant="action" text={label} />
    <TextBlock text={missing ? 'Chưa có kết quả' : unit ? display + ' ' + unit : display} />
    {source && <TextBlock variant="caption" text={'Nguồn: ' + source} />}
  </View>;
}
