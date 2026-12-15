import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius } from '@/design/tokens';
import { ActionButton } from './ActionButton';
import { TextBlock } from './TextBlock';

export type StatusPanelProps = { message: string } & (
  | { state: 'loading' | 'empty' | 'success' }
  | { state: 'saved'; updatedAt: string }
  | { state: 'error'; retry?: () => void }
);

export function StatusPanel(props: StatusPanelProps) {
  const error = props.state === 'error';
  const success = props.state === 'success' || props.state === 'saved';
  const loading = props.state === 'loading';
  const text = props.state === 'saved'
    ? `${props.message}\nBản lưu lúc ${props.updatedAt}`
    : props.message;

  return (
    <View
      style={[
        styles.card,
        error && styles.errorCard,
        success && styles.successCard,
        !error && !success && styles.neutralCard,
      ]}
    >
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          {loading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : error ? (
            <Icon name="alert-circle" color={colors.danger} size={22} />
          ) : success ? (
            <Icon name="check-circle" color={colors.online} size={22} />
          ) : (
            <Icon name="info" color={colors.primary} size={22} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <TextBlock
            announce
            role={error ? 'alert' : 'text'}
            tone={error ? 'danger' : success ? 'online' : 'ink'}
            text={text}
          />
        </View>
      </View>
      {error && props.retry && (
        <ActionButton variant="secondary" icon="refresh" label="Thử lại" onPress={props.retry} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  iconWrap: {
    paddingTop: 1,
  },
  errorCard: {
    backgroundColor: colors.offlineSurface,
    borderColor: colors.danger,
  },
  successCard: {
    backgroundColor: colors.onlineSurface,
    borderColor: colors.online,
  },
  neutralCard: {
    backgroundColor: colors.selected,
    borderColor: colors.divider,
  },
});
