import type { ReactElement } from 'react';
import { FlatList } from 'react-native';

import { space } from '@/design/tokens';
import { StatusPanel } from './StatusPanel';

export type ResourceListProps<T> = {
  rows: readonly T[];
  keyOf: (row: T) => string;
  renderRow: (row: T) => ReactElement;
  emptyMessage: string;
  loading?: boolean;
  error?: string;
  retry?: () => void;
  refresh?: () => void;
  refreshing?: boolean;
  loadMore?: () => void;
  loadingMore?: boolean;
  moreError?: string;
  itemGap?: number;
};

export function ResourceList<T>({ rows, keyOf, renderRow, emptyMessage, loading, error, retry,
  refresh, refreshing = false, loadMore, loadingMore, moreError, itemGap = space.gap }: ResourceListProps<T>) {
  const pending = loading || refreshing || loadingMore;
  return <FlatList data={rows} keyExtractor={keyOf} renderItem={({ item }) => renderRow(item)}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={{ gap: itemGap, paddingVertical: space.padding }}
    onRefresh={refresh && !loading && !loadingMore ? refresh : undefined} refreshing={refreshing}
    onEndReached={rows.length && !pending && !moreError && !error ? loadMore : undefined}
    ListHeaderComponent={error && !pending ? <StatusPanel state="error" message={error} retry={retry} /> : undefined}
    ListEmptyComponent={pending ? <StatusPanel state="loading" skeleton="list" message="Đang tải…" /> :
      error ? undefined : <StatusPanel state="empty" message={emptyMessage} />}
    ListFooterComponent={loadingMore ? <StatusPanel state="loading" skeleton="inline" message="Đang tải thêm…" /> :
      moreError && !error && !pending ? <StatusPanel state="error" message={moreError} retry={loadMore} /> : undefined} />;
}
