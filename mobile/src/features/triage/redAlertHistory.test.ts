import { decodeRedAlertHistory, routingResultLabel } from './redAlertHistory';

describe('redAlertHistory helpers', () => {
  test('maps known routing result codes to clean Vietnamese labels', () => {
    expect(routingResultLabel('CHUYEN_BUOC_1')).toBe('Chuyển sang bước 1');
    expect(routingResultLabel('chuyen_buoc_1')).toBe('Chuyển sang bước 1');
    expect(routingResultLabel('NGUY_CO_PHAN_VE')).toBe('Nguy cơ phản vệ');
    expect(routingResultLabel('CUSTOM_STEP')).toBe('CUSTOM STEP');
    expect(routingResultLabel('')).toBeUndefined();
    expect(routingResultLabel(null)).toBeUndefined();
  });

  test('decodes red alert history rows', () => {
    const rows = decodeRedAlertHistory([
      {
        screening_id: 73,
        application_session_id: 'sess-1',
        patient_id: 2,
        questionnaire_version: 'APP_GD1_V1',
        has_anaphylaxis_risk: false,
        routing_result: 'CHUYEN_BUOC_1',
        confirmed_emergency_call: false,
        emergency_call_button_pressed: false,
        completed_at: '2026-12-27T13:15:00Z',
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].routingResult).toBe('CHUYEN_BUOC_1');
  });
});
