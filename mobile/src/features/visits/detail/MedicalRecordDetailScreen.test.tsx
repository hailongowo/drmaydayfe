import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';

import { MedicalRecordDetailScreen } from './MedicalRecordDetailScreen';

jest.mock('@/shared/utils/reloadDelay', () => ({
  withMinDelay: <T,>(promise: Promise<T>) => promise,
}));

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

describe('MedicalRecordDetailScreen', () => {
  test('renders clinical sections as collapsed expandable cards in Vietnamese, keeps attachments open, and omits visit list', async () => {
    const client = makeClient();
    const getSpy = jest.spyOn(client, 'get').mockImplementation(((op: string) => {
      if (op === 'A69') {
        return {
          promise: Promise.resolve({
            recordId: 6,
            patientId: 100,
            recordType: 'MAN',
            status: 'in_progress',
            templateId: null,
            primaryDiagnosis: 'Phu mach don thuan',
            createdAt: '2026-12-01T08:00:00+07:00',
            updatedAt: '2026-12-02T08:00:00+07:00',
            referralDiagnosis: null,
            initialClinicDiagnosis: null,
            onsetWeeks: 8.5,
            firstExaminationAt: '2026-12-01',
            outpatientStart: null,
            outpatientEnd: null,
            treatedBeforeFirstVisit: true,
            familyHistory: 'Khong ro',
            familyHistoryDetails: null,
            insuranceOutcome: 'Do',
            diagnosis: {
              record_id: 6,
              csu_subtype: 'Khong xac dinh',
              dermographism: true,
            },
            selfHistory: {
              personal_history_id: 10,
              atopic_history: 'CO',
              allergic_rhinitis: true,
            },
            previousEpisodes: null,
            allergyContext: null,
            infectionStatus: null,
          }),
          release: jest.fn(),
        };
      }
      if (op === 'A101') {
        return {
          promise: Promise.resolve([]),
          release: jest.fn(),
        };
      }
      throw new Error(`Unexpected GET ${op}`);
    }) as never);

    await render(
      <MedicalRecordDetailScreen
        client={client}
        recordId={6}
        onBack={jest.fn()}
        onOpenPrescriptions={jest.fn()}
        onOpenGallery={jest.fn()}
        onOpenDeclaration={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Mày đay mạn tính')).toBeVisible();
    });

    // Does not render duplicate visit history section or fetch A70
    expect(screen.queryByText('Các lần khám thuộc hồ sơ')).toBeNull();
    expect(getSpy).not.toHaveBeenCalledWith('A70', expect.anything(), expect.anything());

    // Overview values normalized to Vietnamese
    expect(screen.getByText('8,5 tuần')).toBeVisible();
    expect(screen.getByText('Đỡ')).toBeVisible();
    expect(screen.getByText('Phù mạch đơn thuần')).toBeVisible();
    expect(screen.getByText('Không rõ')).toBeVisible();

    // Attachments section remains expanded by default
    expect(screen.getByText('Tệp đính kèm (0)')).toBeVisible();
    expect(screen.getByText('Chưa có tệp đính kèm nào trong hồ sơ này.')).toBeVisible();

    // Clinical detail sections start collapsed inside ExpandableCard
    const diagnosisHeader = screen.getByRole('button', { name: 'Chẩn đoán chi tiết, 2 mục' });
    expect(diagnosisHeader.props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByText('Chứng da vẽ nổi')).toBeNull();

    // Expanding shows localized Vietnamese rows without English keys
    await fireEvent.press(diagnosisHeader);
    expect(diagnosisHeader.props.accessibilityState).toEqual({ expanded: true });
    expect(screen.getByText('Phân nhóm CSU')).toBeVisible();
    expect(screen.getByText('Không xác định')).toBeVisible();
    expect(screen.getByText('Chứng da vẽ nổi')).toBeVisible();

    const historyHeader = screen.getByRole('button', { name: 'Tiền sử bản thân, 2 mục' });
    await fireEvent.press(historyHeader);
    expect(screen.getByText('Tiền sử cơ địa dị ứng')).toBeVisible();
    expect(screen.getByText('Viêm mũi dị ứng')).toBeVisible();
    expect(screen.queryByText(/personal history id/i)).toBeNull();
  });
});
