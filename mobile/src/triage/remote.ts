import { isObject } from '../auth/contracts.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import type { ScreeningSource } from './repository.ts';

export function remoteScreening(
  origin: string | undefined,
  fetch: Parameters<typeof requestApi>[0],
  allowLocalHttp = false,
): ScreeningSource {
  return async (input, signal) => {
    const reply = await requestApi(fetch, apiOrigin(origin, allowLocalHttp) + '/api/v1/triage/red-alert', 10_000, {
      method: 'POST', signal, body: {
        application_session_id: input.ma_phien_ung_dung,
        questionnaire_version: input.phien_ban_bo_cau_hoi,
        has_breathing_difficulty: input.co_kho_tho_kho_khe_nghen_hong,
        has_dizziness_or_chest_tightness: input.co_chong_mat_tuc_nguc_sap_ngat,
        has_lip_tongue_or_throat_swelling: input.co_sung_moi_luoi_co_hong,
        has_abdominal_pain_or_persistent_vomiting: input.co_dau_bung_non_lien_tuc,
      },
    });
    const { body } = reply;
    if (!isObject(body) || !isObject(body.data)) return reply;
    return { ...reply, body: { ...body, data: {
      ma_luot_sang_loc: body.data.screening_id, co_nguy_co_phan_ve: body.data.has_anaphylaxis_risk,
    } } };
  };
}

export function redAlertActions(origin: string | undefined, fetch: Parameters<typeof requestApi>[0],
  local: boolean, auth: Pick<import('../auth/session.ts').AuthSession, 'withPatientToken'>) {
  const url = () => apiOrigin(origin, local) + '/api/v1/triage/red-alert';
  async function send(path: string, options: Parameters<typeof requestApi>[3]) {
    const { status, body } = await requestApi(fetch, url() + path, 10_000, options);
    if (status !== 200 || !isObject(body) || body.code !== '1000' || !isObject(body.data))
      throw new Error('Invalid red alert response');
    return body.data;
  }
  return {
    async config(signal: AbortSignal) {
      const data = await send('/config', { method: 'GET', signal });
      const phone = data.default_emergency_phone;
      return typeof phone === 'string' && /^\+?\d{3,15}$/.test(phone) ? phone : undefined;
    },
    async history(signal: AbortSignal) {
      const { status, body } = await auth.withPatientToken(token =>
        requestApi(fetch, url(), 10_000, { method: 'GET', token, signal }));
      if (status !== 200 || !isObject(body) || body.code !== '1000' || !Array.isArray(body.data))
        throw new Error('Invalid screening history');
      return body.data.map(row => {
        if (!isObject(row) || !row.screening_id || typeof row.has_anaphylaxis_risk !== 'boolean' ||
            typeof row.completed_at !== 'string') throw new Error('Invalid screening');
        return { id: String(row.screening_id), flagged: row.has_anaphylaxis_risk, date: row.completed_at };
      });
    },
    async attach(id: string, signal: AbortSignal) {
      const result = await auth.withPatientToken(token => send('/' + encodeURIComponent(id) + '/attach-patient',
        { method: 'POST', token, signal }));
      if (result.application_session_id !== id || !result.patient_id) throw new Error('Unconfirmed attachment');
    },
    async call(id: string, phone: string, pressedAt: string) {
      await send('/' + encodeURIComponent(id) + '/emergency-call', {
        method: 'PUT', body: { confirmed_emergency_call: true, emergency_call_button_pressed: true,
          emergency_phone_number: phone, emergency_call_pressed_at: pressedAt },
      });
    },
  };
}
