import type { ReactElement } from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { space } from '@/design/tokens';
import { PullToRefresh, type PullScrollProps } from '@/shared/motion/PullToRefresh';
import { StatusPanel } from './StatusPanel';
import { useFloatingTabBarInset, useTabBarVisibility } from './tabBarInset';

export type ResourceListProps<T> = {
  rows: readonly T[];
  keyOf: (row: T) => string;
  renderRow: (row: T) => ReactElement;
  emptyMessage: string;
  loading?: boolean;
  error?: string;
  retry?: () => void;
  refresh?: () => void | Promise<void>;
  refreshing?: boolean;
  loadMore?: () => void;
  loadingMore?: boolean;
  moreError?: string;
  itemGap?: number;
};

export function ResourceList<T>({ rows, keyOf, renderRow, emptyMessage, loading, error, retry,
  refresh, refreshing = false, loadMore, loadingMore, moreError, itemGap = space.gap }: ResourceListProps<T>) {
  const tabBarInset = useFloatingTabBarInset();
  const tabBarVisibility = useTabBarVisibility();
  const showingSkeleton = Boolean(loading || refreshing);
  const pending = showingSkeleton || Boolean(loadingMore);
  const renderList = (pullProps?: PullScrollProps) => (
    <FlatList
      style={styles.list}
      data={showingSkeleton ? [] : rows}
      keyExtractor={keyOf}
      renderItem={({ item }) => renderRow(item)}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { gap: itemGap, paddingBottom: space.padding + tabBarInset },
      ]}
      onScroll={event => {
        pullProps?.onScroll(event);
        tabBarVisibility?.onScroll(event);
      }}
      onScrollEndDrag={pullProps?.onScrollEndDrag}
      scrollEventThrottle={pullProps?.scrollEventThrottle ?? 16}
      bounces={pullProps?.bounces ?? true}
      alwaysBounceVertical={pullProps?.alwaysBounceVertical ?? true}
      overScrollMode={pullProps?.overScrollMode ?? 'always'}
      onEndReached={rows.length && !pending && !moreError && !error ? loadMore : undefined}
      ListHeaderComponent={error && !pending ? <StatusPanel state="error" message={error} retry={retry} /> : undefined}
      ListEmptyComponent={showingSkeleton ? <StatusPanel state="loading" skeleton="list" message="Đang tải…" /> :
        error ? undefined : <StatusPanel state="empty" message={emptyMessage} />}
      ListFooterComponent={loadingMore && !showingSkeleton ? <StatusPanel state="loading" skeleton="inline" message="Đang tải thêm…" /> :
        moreError && !error && !pending ? <StatusPanel state="error" message={moreError} retry={loadMore} /> : undefined}
    />
  );

  if (refresh) {
    return (
      <PullToRefresh onRefresh={() => { if (!loadingMore) return refresh(); }} refreshing={refreshing}>
        {pullProps => renderList(pullProps)}
      </PullToRefresh>
    );
  }
  return renderList();
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { flexGrow: 1, paddingVertical: space.padding },
});
