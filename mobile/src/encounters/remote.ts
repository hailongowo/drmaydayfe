import { apiOrigin, requestApi } from '../auth/remote.ts';
import { EncounterError } from './contracts.ts';
import type { CreateExamWireBody, EncountersScope, EncountersSource, UpdateExamWireBody } from './contracts.ts';

function examBody(body: CreateExamWireBody | UpdateExamWireBody) {
  return {
    ...('record_id' in body ? { record_id: body.record_id, visit_number: body.lan_kham_thu } : {}),
    clinic_id: body.ma_phong_kham,
    exam_date: body.ngay_kham,
    exam_session_type: body.loai_phien_kham,
    serum_sample_collected: body.luu_huyet_thanh,
    has_fever: body.sot,
    fever_temperature_c: body.sot_nhiet_do_c,
    follow_up_date: body.ngay_hen_tai_kham,
    visit_summary: body.tom_tat_buoi_kham,
    next_visit_plan: body.huong_xu_tri_lan_sau,
    instructions: body.dan_do,
  };
}

async function followUpUnavailable(): Promise<never> {
  throw new EncounterError('forbidden');
}

export function remoteEncounters(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): EncountersSource {
  function send(scope: EncountersScope, path: string, method: 'GET' | 'POST' | 'PUT',
    signal: AbortSignal, body?: object) {
    if (!scope.authorize) throw new EncounterError('expired');
    const endpoint = apiOrigin(origin, allowLocalHttp) + '/api/v1/exams' + path;
    return scope.authorize(token => requestApi(fetch, endpoint, 10_000, { method, token, signal, body }), signal);
  }
  const id = encodeURIComponent;
  return {
    createExam: (s, body, sig) => send(s, '', 'POST', sig, examBody(body)),
    listExams: (s, record, sig) => send(s, `?record_id=${id(record)}`, 'GET', sig),
    getExamDetail: (s, exam, sig) => send(s, `/${id(exam)}`, 'GET', sig),
    updateExam: (s, exam, body, sig) => send(s, `/${id(exam)}`, 'PUT', sig, examBody(body)),
    getPatientFollowUp: followUpUnavailable,
    upsertPatientFollowUp: followUpUnavailable,
  };
}
