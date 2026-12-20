import { fireEvent, render, screen } from '@testing-library/react-native';

import { SectionTabs, type SectionTabItem } from './SectionTabs';

const tabs: readonly SectionTabItem<'A' | 'B' | 'D' | 'C'>[] = [
  { id: 'A', label: 'Hành chính', icon: 'clipboard' },
  { id: 'B', label: 'Lâm sàng', icon: 'stethoscope' },
  { id: 'D', label: 'Ảnh MAN', icon: 'image' },
  { id: 'C', label: 'Lịch sử khám', icon: 'clock' },
];

test('shows label only for active tab and collapses previous tab to icon-only on switch', async () => {
  const onChange = jest.fn();
  await render(<SectionTabs tabs={tabs} active="A" onChange={onChange} />);

  // Only active tab shows visible text; inactive tabs stay accessible by label as icons
  expect(screen.getByText('Hành chính')).toBeVisible();
  expect(screen.queryByText('Lâm sàng')).toBeNull();
  expect(screen.queryByText('Ảnh MAN')).toBeNull();
  expect(screen.queryByText('Lịch sử khám')).toBeNull();

  await fireEvent.press(screen.getByRole('tab', { name: 'Lâm sàng' }));
  expect(onChange).toHaveBeenCalledWith('B');

  await screen.rerender(<SectionTabs tabs={tabs} active="B" onChange={onChange} />);
  expect(screen.getByText('Lâm sàng')).toBeVisible();
  expect(screen.queryByText('Hành chính')).toBeNull();
});
