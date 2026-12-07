import { apiOrigin, requestApi } from '../auth/remote.ts';
import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { ProvocationError } from './contracts.ts';
import type { DataSource, Result } from './contracts.ts';

export const unsupportedSource: DataSource = {
  async request() { throw new ProvocationError('unsupported'); },
};

function mapType(raw: unknown) {
  if (!isObject(raw)) throw new ProvocationError('data');
  return {
    ma_nghiem_phap: raw.test_type_id, ten_nghiem_phap: raw.test_type_name,
    phuong_phap_thuc_hien: raw.procedure_method, thoi_gian_chuan: raw.standard_duration,
  };
}

function mapSession(raw: unknown) {
  if (!isObject(raw) || !Array.isArray(raw.results)) throw new ProvocationError('data');
  return {
    ma_phien_nghiem_phap: raw.stimulation_test_session_id, phien_kham_id: String(raw.exam_id),
    ngung_khang_histamine: raw.antihistamine_discontinued ?? false,
    thoi_gian_ngung_histamine: raw.antihistamine_discontinuation_days ?? null,
    ngung_corticoid: raw.corticosteroid_discontinued ?? false,
    thoi_gian_ngung_corticoid: raw.corticosteroid_discontinuation_days ?? null,
    results: raw.results.map((row: unknown) => {
      if (!isObject(row) || typeof row.stimulation_test_result_id !== 'number' ||
        !Number.isSafeInteger(row.stimulation_test_result_id) || row.stimulation_test_result_id <= 0) {
        throw new ProvocationError('data');
      }
      return {
        resultId: String(row.stimulation_test_result_id), loai_nghiem_phap: row.test_type_id,
        ket_qua: row.result, can_nguyen_khac_ten: row.other_trigger_name,
        nguong_gia_tri_so: row.numeric_threshold, nguong_gia_tri_chu: row.text_threshold, don_vi_do: row.unit,
        diem_ngua_nrs: row.itch_nrs_score, diem_dau_nrs: row.pain_nrs_score, diem_bong_rat_nrs: row.burning_nrs_score,
      };
    }),
  };
}

function resultBody(row: Result) {
  return {
    test_type_id: row.loai_nghiem_phap, result: row.ket_qua, other_trigger_name: row.can_nguyen_khac_ten ?? null,
    numeric_threshold: row.nguong_gia_tri_so ?? null, text_threshold: row.nguong_gia_tri_chu ?? null,
    unit: row.don_vi_do ?? null, itch_nrs_score: row.diem_ngua_nrs,
    pain_nrs_score: row.diem_dau_nrs, burning_nrs_score: row.diem_bong_rat_nrs,
  };
}

function successful(reply: Reply, status = 200) {
  return reply.status === status && isObject(reply.body) && reply.body.code === (status === 201 ? '1001' : '1000');
}

function data(reply: Reply) {
  return isObject(reply.body) ? reply.body.data : undefined;
}

function mapped(reply: Reply, value: unknown, status = reply.status): Reply {
  if (!isObject(reply.body)) throw new ProvocationError('data');
  return { status, body: { ...reply.body, code: status === 201 ? '1001' : '1000', data: value } };
}

export function remoteProvocation(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): DataSource {
  return {
    async request(scope, operation, signal) {
      const authorize = scope.authorize;
      if (!authorize) throw new ProvocationError('expired');
      const base = apiOrigin(origin, allowLocalHttp) + '/api/v1';
      const send = (path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: object) =>
        authorize(token => requestApi(fetch, base + path, 10_000, { method, token, signal, body }), signal);
      if (!('target' in operation)) {
        const path = '/test-types' + ('id' in operation ? '/' + encodeURIComponent(operation.id) : '');
        if (operation.kind === 'deleteType') return send(path, 'DELETE');
        if ('body' in operation) {
          const { ten_nghiem_phap, phuong_phap_thuc_hien, thoi_gian_chuan } = operation.body;
          const status = operation.kind === 'createType' ? 201 : 200;
          const reply = await send(path, status === 201 ? 'POST' : 'PUT', {
            test_type_name: ten_nghiem_phap, procedure_method: phuong_phap_thuc_hien, standard_duration: thoi_gian_chuan,
          });
          return successful(reply, status) ? mapped(reply, mapType(data(reply))) : reply;
        }
        const reply = await send(path, 'GET');
        if (!successful(reply)) return reply;
        const value = data(reply);
        return mapped(reply, Array.isArray(value) ? value.map(mapType) : mapType(value));
      }
      if (operation.kind === 'deleteSession') throw new ProvocationError('unsupported');
      const { recordId, examId } = operation.target;
      const path = `/medical-records/${encodeURIComponent(recordId)}/exams/${encodeURIComponent(examId)}/stimulation-test-session`;
      const previous = await send(path, 'GET');
      const prior = successful(previous) ? mapSession(data(previous)) : undefined;
      if (operation.kind === 'listSessions' || operation.kind === 'getSession') {
        if (operation.kind === 'listSessions' && previous.status === 404 && isObject(previous.body) && previous.body.code === '4001') {
          return mapped(previous, [], 200);
        }
        return prior ? mapped(previous, operation.kind === 'listSessions' ? [prior] : prior) : previous;
      }
      if (!('body' in operation)) throw new ProvocationError('unsupported');
      if (!prior && previous.status !== 404) return previous;
      if (operation.kind === 'createSession' && prior) throw new ProvocationError('conflict');
      if (operation.kind === 'updateSession' && String(prior?.ma_phien_nghiem_phap) !== operation.id) {
        throw new ProvocationError('conflict');
      }
      const { body } = operation;
      const existing = new Map(prior?.results.map(row => [row.resultId, row]));
      if (operation.kind === 'updateSession') {
        const known = new Set(operation.previousResultIds);
        if (known.size !== existing.size || [...existing.keys()].some(id => !id || !known.has(id))) {
          throw new ProvocationError('conflict');
        }
      }
      const edited = body.results.filter(row => row.resultId !== undefined);
      if (edited.some(row => !existing.has(row.resultId!)) || new Set(edited.map(row => row.resultId)).size !== edited.length ||
        [body.thoi_gian_ngung_histamine, body.thoi_gian_ngung_corticoid].some(day => day !== null && !Number.isInteger(day))) {
        throw new ProvocationError('validation');
      }
      const prepared = await send(path, 'PUT', {
        antihistamine_discontinued: body.ngung_khang_histamine,
        antihistamine_discontinuation_days: body.thoi_gian_ngung_histamine,
        corticosteroid_discontinued: body.ngung_corticoid,
        corticosteroid_discontinuation_days: body.thoi_gian_ngung_corticoid,
      });
      if (!successful(prepared)) return prepared;
      try {
        const keep = new Set(edited.map(row => row.resultId));
        for (const row of edited) {
          const reply = await send('/stimulation-test-results/' + encodeURIComponent(row.resultId!), 'PUT', resultBody(row));
          if (!successful(reply)) throw new ProvocationError('offline-after');
        }
        const fresh = body.results.filter(row => !row.resultId);
        if (fresh.length && !successful(await send(path + '/results', 'POST', { items: fresh.map(resultBody) }), 201)) {
          throw new ProvocationError('offline-after');
        }
        for (const id of existing.keys()) {
          if (!keep.has(id) && !successful(await send('/stimulation-test-results/' + encodeURIComponent(id), 'DELETE'))) {
            throw new ProvocationError('offline-after');
          }
        }
        const saved = await send(path, 'GET');
        if (!successful(saved)) throw new ProvocationError('offline-after');
        return mapped(saved, mapSession(data(saved)), operation.kind === 'createSession' ? 201 : 200);
      } catch {
        throw new ProvocationError('offline-after');
      }
    },
  };
}
