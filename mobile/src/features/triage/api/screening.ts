import { createClient } from '@/core/http/client';
import { object, RequestError } from '@/core/http/contracts/decode';
import { pickerDate } from '@/shared/forms/values';
import { keys, Pack, validatedPack } from './config';

export type Client = ReturnType<typeof createClient>;
export type Decision = { confirmed: boolean; pressedAt?: string };
export type Attempt = { id: string; pack: Pack; selected: string[]; started: number };
export type Saved = Attempt & { screeningId: number; decision?: Decision };

function callFields(pack: Pack, decision: Decision) {
  const { confirmed, pressedAt } = decision;
  if (pressedAt && !confirmed) throw new RequestError('configuration');
  return {
    confirmed_emergency_call: confirmed,
    emergency_call_button_pressed: !!pressedAt,
    ...(pressedAt && { emergency_phone_number: pack.default_emergency_phone, emergency_call_pressed_at: pressedAt }),
  };
}

function matchesCall(value: Record<string, unknown>, pack: Pack, decision?: Decision) {
  const { confirmed_emergency_call: confirmed, emergency_call_button_pressed: pressed,
    emergency_phone_number: phone, emergency_call_pressed_at: time } = value;
  if (decision ? confirmed !== decision.confirmed || pressed !== !!decision.pressedAt :
    confirmed != null || pressed !== false) return false;
  if (!decision?.pressedAt) return phone == null && time == null;
  return phone === pack.default_emergency_phone && typeof time === 'string' &&
    !!pickerDate(time, 'datetime') && Date.parse(time) === Date.parse(decision.pressedAt);
}

function verify(value: unknown, attempt: Attempt, patient?: number, decision?: Decision, expectedId?: number) {
  const risk = attempt.selected.length > 0;
  if (!object(value) || value.application_session_id !== attempt.id ||
    value.questionnaire_version !== attempt.pack.questionnaire_version ||
    (patient === undefined ? value.patient_id != null : value.patient_id !== patient) ||
    !Number.isSafeInteger(value.screening_id) || Number(value.screening_id) <= 0 ||
    (expectedId !== undefined && value.screening_id !== expectedId) ||
    (risk ? value.recommended_emergency_phone !== attempt.pack.default_emergency_phone :
      value.recommended_emergency_phone != null) ||
    keys.some(k => value[k] !== attempt.selected.includes(k)) ||
    value.has_anaphylaxis_risk !== risk ||
    value.routing_result !== (risk ? 'NGUY_CO_PHAN_VE' : 'CHUYEN_BUOC_1') ||
    !matchesCall(value, attempt.pack, decision)) {
    throw new RequestError('malformed');
  }
  return Number(value.screening_id);
}

export async function submit(client: Client, attempt: Attempt, decision?: Decision) {
  const { id, pack, selected, started } = attempt;
  const completed = Date.now();
  if (!validatedPack(pack) || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id) ||
    selected.some(k => !keys.includes(k)) || !!selected.length !== !!decision || started > completed) {
    throw new RequestError('configuration');
  }
  const screeningId = await client.write('A56', {
    body: {
      application_session_id: id,
      questionnaire_version: pack.questionnaire_version,
      ...Object.fromEntries(keys.map(key => [key, selected.includes(key)])),
      ...(decision && callFields(pack, decision)),
      started_at: new Date(started).toISOString(), completed_at: new Date(completed).toISOString(),
    }
  }, value => verify(value, attempt, undefined, decision));
  return { ...attempt, screeningId, decision };
}

export async function recordPress(client: Client, attempt: Saved, pressedAt: string): Promise<Saved> {
  const decision: Decision = { confirmed: true, pressedAt };
  await client.write('A57', { path: { session_id: attempt.id }, body: callFields(attempt.pack, decision) },
    value => verify(value, attempt, undefined, decision, attempt.screeningId));
  return { ...attempt, decision };
}

export function attach(client: Client, attempt: Saved, personId: number) {
  return client.write('A53', { path: { session_id: attempt.id } },
    value => verify(value, attempt, personId, attempt.decision, attempt.screeningId));
}
