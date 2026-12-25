import type { SelectOption } from '@/shared/forms/SelectField';

export type BodySide = 'front' | 'back';

export const SIDE_LABELS: Record<BodySide, string> = {
  front: 'trước',
  back: 'sau',
};

export const BODY_SIDE_ITEMS = [
  { id: 'front', label: 'Mặt trước' },
  { id: 'back', label: 'Mặt sau' },
] as const;

export const FRONT_REGIONS: readonly string[] = [
  'Đỉnh đầu',
  'Mặt',
  'Mí mắt phải',
  'Mí mắt trái',
  'Môi',
  'Cổ',
  'Ngực phải',
  'Ngực trái',
  'Bụng trên',
  'Bụng dưới',
  'Vùng sinh dục',
  'Cánh tay phải',
  'Cánh tay trái',
  'Cẳng tay phải',
  'Cẳng tay trái',
  'Lòng bàn tay phải',
  'Lòng bàn tay trái',
  'Đùi phải',
  'Đùi trái',
  'Cẳng chân phải',
  'Cẳng chân trái',
  'Mu bàn chân phải',
  'Mu bàn chân trái',
];

export const BACK_REGIONS: readonly string[] = [
  'Đỉnh đầu',
  'Sau đầu',
  'Gáy',
  'Lưng trên trái',
  'Lưng trên phải',
  'Thắt lưng',
  'Mông trái',
  'Mông phải',
  'Cánh tay trái',
  'Cánh tay phải',
  'Cẳng tay trái',
  'Cẳng tay phải',
  'Mu bàn tay trái',
  'Mu bàn tay phải',
  'Đùi trái',
  'Đùi phải',
  'Bắp chân trái',
  'Bắp chân phải',
  'Gót chân trái',
  'Gót chân phải',
];

export const CUSTOM_REGION_ID = '__custom__';

export function regionLabels(side: BodySide): readonly string[] {
  return side === 'front' ? FRONT_REGIONS : BACK_REGIONS;
}

export function bodyLocationName(label: string, side: BodySide): string {
  return `${label.trim()} (${SIDE_LABELS[side]})`;
}

export function parseBodyLocation(value: string): { label: string; side: BodySide } | null {
  const match = /^(.*) \((trước|sau)\)$/.exec(value.trim());
  if (!match) return null;
  const side: BodySide = match[2] === 'trước' ? 'front' : 'back';
  const label = match[1].trim();
  if (!regionLabels(side).includes(label)) return null;
  return { label, side };
}

export function bodyRegionOptions(side: BodySide, legacyCustomValue?: string): SelectOption[] {
  const suffix = SIDE_LABELS[side];
  const base: SelectOption[] = regionLabels(side).map(label => ({
    id: label,
    label,
    subtitle: `${label} (${suffix})`,
  }));
  const trimmedLegacy = legacyCustomValue?.trim() ?? '';
  if (trimmedLegacy) {
    base.push({
      id: CUSTOM_REGION_ID,
      label: `Khác / Vị trí hiện tại: ${trimmedLegacy}`,
      subtitle: 'Giữ hoặc chỉnh sửa tên vị trí tùy chỉnh',
    });
  }
  return base;
}
