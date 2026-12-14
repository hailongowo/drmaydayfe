import { keys } from '@/features/triage/api/config';

export const pack = {
  questionnaire_version: 'APP_GD1_V1', emergency_warning_message: 'Fixture warning',
  default_emergency_phone: '0000000000',
  questions: keys.map((field_key, index) => ({ field_key, label: 'Fixture ' + index, description: 'Description ' + index })),
};
export const uuid = 'a3456789-1234-4234-8234-123456789abc';

export function response(status: number, data: unknown, code = '1000') {
  return { status, json: async () => ({ code, message: '', data }) } as Response;
}
export function result(body: Record<string, unknown>) {
  const risk = keys.some(key => body[key]);
  return {
    emergency_call_button_pressed: false, recommended_emergency_phone: risk ? pack.default_emergency_phone : null,
    ...body, screening_id: 3, has_anaphylaxis_risk: risk,
    routing_result: risk ? 'NGUY_CO_PHAN_VE' : 'CHUYEN_BUOC_1'
  };
}
