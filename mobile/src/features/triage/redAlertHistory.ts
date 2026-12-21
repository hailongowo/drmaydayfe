import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type RedAlertHistoryItem = {
  screeningId: number;
  sessionId: string;
  patientId: number | null;
  questionnaireVersion: string;
  hasAnaphylaxisRisk: boolean;
  routingResult: string;
  confirmedEmergencyCall: boolean;
  emergencyCallButtonPressed: boolean;
  emergencyPhoneNumber: string | null;
  completedAt: string | null;
  startedAt: string | null;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

export function decodeRedAlertHistory(data: unknown): RedAlertHistoryItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!object(row)) throw new RequestError('malformed');
    const screeningId = positiveInt(row.screening_id);
    if (!screeningId || typeof row.application_session_id !== 'string' || typeof row.has_anaphylaxis_risk !== 'boolean') {
      throw new RequestError('malformed');
    }
    return {
      screeningId,
      sessionId: row.application_session_id,
      patientId: positiveInt(row.patient_id) ?? null,
      questionnaireVersion: typeof row.questionnaire_version === 'string' ? row.questionnaire_version : '',
      hasAnaphylaxisRisk: row.has_anaphylaxis_risk,
      routingResult: typeof row.routing_result === 'string' ? row.routing_result : '',
      confirmedEmergencyCall: Boolean(row.confirmed_emergency_call),
      emergencyCallButtonPressed: Boolean(row.emergency_call_button_pressed),
      emergencyPhoneNumber: optStr(row.emergency_phone_number),
      completedAt: optStr(row.completed_at),
      startedAt: optStr(row.started_at),
    };
  });
}
