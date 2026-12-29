import { fireEvent, render, screen } from '@testing-library/react-native';

import { ResourceList } from './ResourceList';
import { SourceValue } from './SourceValue';

test('source values distinguish absent, false and zero without showing units for missing data', async () => {
  await render(<>
    <SourceValue label="A" value={0} unit="kg" source="Phiếu" />
    <SourceValue label="B" value={false} />
    <SourceValue label="C" value={null} unit="kg" />
  </>);
  for (const text of ['0 kg', 'Nguồn: Phiếu', 'Không', 'Chưa có kết quả']) expect(screen.getByText(text)).toBeVisible();
});

test('a failed next page retains the previous row and only retries on request', async () => {
  const loadMore = jest.fn();
  const base = {
    rows: ['a'], keyOf: (row: string) => row, emptyMessage: 'Chưa có dòng nào',
    renderRow: (row: string) => <SourceValue label="Dòng" value={row} />, loadMore,
  };
  await render(<ResourceList {...base} moreError="Không tải được trang sau" />);
  expect(screen.getByText('a')).toBeVisible();
  expect(screen.getByRole('alert')).toBeVisible();
  expect(loadMore).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Thử lại'));
  expect(loadMore).toHaveBeenCalledTimes(1);
  await screen.rerender(<ResourceList {...base} loadingMore />);
  expect(screen.getByText('a')).toBeVisible();
  expect(screen.queryByText('Thử lại')).toBeNull();
  await screen.rerender(<ResourceList {...base} rows={[]} error="Lỗi tải" />);
  expect(screen.queryByText(base.emptyMessage)).toBeNull();
  await screen.rerender(<ResourceList {...base} rows={[]} />);
  expect(screen.getByText(base.emptyMessage)).toBeVisible();
});

type JsonNode = { type?: string; props?: Record<string, unknown>; children?: unknown[] };

function findHostNode(node: unknown, type: string): JsonNode | undefined {
  if (!node || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findHostNode(child, type);
      if (hit) return hit;
    }
    return undefined;
  }
  const el = node as JsonNode;
  if (el.type === type) return el;
  return findHostNode(el.children, type);
}

test('ResourceList enables elastic overscroll on top and bottom with and without refresh', async () => {
  const base = {
    rows: ['a'],
    keyOf: (row: string) => row,
    emptyMessage: 'Trống',
    renderRow: (row: string) => <SourceValue label="Dòng" value={row} />,
  };
  await render(<ResourceList {...base} />);
  const plainList = findHostNode(screen.toJSON(), 'RCTScrollView');
  expect(plainList?.props?.bounces).toBe(true);
  expect(plainList?.props?.alwaysBounceVertical).toBe(true);
  expect(plainList?.props?.overScrollMode).toBe('always');

  await screen.rerender(<ResourceList {...base} refresh={jest.fn()} />);
  const refreshList = findHostNode(screen.toJSON(), 'RCTScrollView');
  expect(refreshList?.props?.overScrollMode).toBe('always');
});

test('ResourceList shows list skeleton during initial loading and during refresh even with existing rows', async () => {
  const base = {
    rows: ['a', 'b'],
    keyOf: (row: string) => row,
    emptyMessage: 'Trống',
    renderRow: (row: string) => <SourceValue label="Dòng" value={row} />,
  };

  await render(<ResourceList {...base} rows={[]} loading />);
  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();

  await screen.rerender(<ResourceList {...base} loading={false} refreshing={false} />);
  expect(screen.getByText('a')).toBeVisible();
  expect(screen.queryByTestId('skeleton-list', { includeHiddenElements: true })).toBeNull();

  await screen.rerender(<ResourceList {...base} loading={false} refreshing />);
  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('a')).toBeNull();

  await screen.rerender(<ResourceList {...base} loading={false} refreshing={false} loadingMore />);
  expect(screen.getByText('a')).toBeVisible();
  expect(screen.getByTestId('skeleton-inline', { includeHiddenElements: true })).toBeTruthy();
});
