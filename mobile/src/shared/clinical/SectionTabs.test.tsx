import { fireEvent, render, screen } from '@testing-library/react-native';

import { SectionTabs, type SectionTabItem } from './SectionTabs';

const tabs: readonly SectionTabItem<'A' | 'B' | 'D' | 'C'>[] = [
  { id: 'A', label: 'Hành chính', icon: 'clipboard' },
  { id: 'B', label: 'Lâm sàng', icon: 'stethoscope' },
  { id: 'D', label: 'Ảnh MAN', icon: 'image' },
  { id: 'C', label: 'Lịch sử khám', icon: 'clock' },
];

test('shows visible labels for all tabs and updates selection on switch', async () => {
  const onChange = jest.fn();
  await render(<SectionTabs tabs={tabs} active="A" onChange={onChange} />);

  for (const tab of tabs) {
    expect(screen.getByText(tab.label)).toBeVisible();
  }
  expect(screen.getByRole('tab', { name: 'Hành chính', selected: true })).toBeVisible();

  await fireEvent.press(screen.getByRole('tab', { name: 'Lâm sàng' }));
  expect(onChange).toHaveBeenCalledWith('B');

  await screen.rerender(<SectionTabs tabs={tabs} active="B" onChange={onChange} />);
  expect(screen.getByRole('tab', { name: 'Lâm sàng', selected: true })).toBeVisible();
  expect(screen.getByRole('tab', { name: 'Hành chính', selected: false })).toBeVisible();
});
