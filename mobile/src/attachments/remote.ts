import { AttachmentsError } from './contracts.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import type { AttachmentsSource } from './contracts.ts';

export const unsupportedAttachmentsSource: AttachmentsSource = {
  async request() {
    throw new AttachmentsError('unsupported');
  },
};

export function remoteAttachments(
  origin: string | undefined,
  fetch: Parameters<typeof requestApi>[0],
  allowLocalHttp = false,
): AttachmentsSource {
  return {
    async request(access, op, signal) {
      const base = apiOrigin(origin, allowLocalHttp) + '/api/v1';
      const id = encodeURIComponent;
      if (op.kind === 'upload') {
        if (!op.file.uri) throw new AttachmentsError('file-required');
        const [{ File }, { fetch: sendFile }] = await Promise.all([import('expo-file-system'), import('expo/fetch')]);
        const form = new FormData();
        form.append('file', new File(op.file.uri), op.file.fileName);
        form.append('record_id', op.recordId);
        if (op.phanLoaiMucDich) form.append('phan_loai_muc_dich', op.phanLoaiMucDich);
        if (op.moTaTep) form.append('mo_ta_tep', op.moTaTep);
        return access.authorize(async token => {
          try {
            const result = await sendFile(base + '/attachments', {
              method: 'POST', signal, body: form, headers: { Authorization: `Bearer ${token}` }, redirect: 'error',
            });
            return { status: result.status, body: await result.json().catch(() => undefined) };
          } catch {
            throw new AttachmentsError('offline-after');
          }
        }, signal);
      }
      const endpoint = (() => {
        switch (op.kind) {
          case 'list': return { method: 'GET', path: `/attachments?record_id=${id(op.recordId)}` } as const;
          case 'deleteAttachment': return { method: 'DELETE', path: `/attachments/${id(op.id)}` } as const;
          case 'listAnswerImages': return { method: 'GET', path: `/answer-images/${id(op.answerId)}` } as const;
          case 'unlinkAnswer': return { method: 'DELETE', path: `/answer-images/${id(op.id)}` } as const;
          case 'linkAnswer': return {
            method: 'POST', path: '/answer-images',
            body: { answer_id: op.answerId, attachment_id: op.attachmentId, option_value: op.optionValue },
          } as const;
        }
      })();
      return access.authorize(token => requestApi(fetch, base + endpoint.path, 10_000, {
        method: endpoint.method, token, signal, body: endpoint.body,
      }), signal);
    },
  };
}
