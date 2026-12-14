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
