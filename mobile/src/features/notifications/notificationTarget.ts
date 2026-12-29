import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import type { IconName } from '@/design/icons/Icon';
import { decodePrescriptionList, type PrescriptionItem } from '@/features/prescriptions/prescriptions';
import { decodePatientRecordPage } from '@/features/visits/records';
import { decodeExamDetail } from '@/features/visits/visits';
import { positiveInt } from '@/shared/utils/dates';

import type { NotificationItem } from './notifications';

export type NotificationTargetRef =
  | { kind: 'appointment'; examId: number }
  | { kind: 'lab_result'; examId: number }
  | { kind: 'prescription'; prescriptionId: string };

export type ResolvedNotificationScreen =
  | { kind: 'visit'; recordId: number; examId: number }
  | { kind: 'clinicalData'; recordId: number; recordType: 'CAP' | 'MAN'; examId: number }
  | { kind: 'prescriptions'; recordId: number; prescriptionId: string };

export type ResolveNotificationTargetResult =
  | { ok: true; screen: ResolvedNotificationScreen }
  | { ok: false; message: string };

const RECORD_LOOKUP_PAGE_SIZE = 20;
const RECORD_LOOKUP_MAX_PAGES = 5;
const PRESCRIPTION_PAGE_SIZE = 20;
const PRESCRIPTION_LOOKUP_MAX_PAGES = 5;

function isPrescriptionText(item: NotificationItem): boolean {
  const text = `${item.title} ${item.body}`.toLowerCase();
  return text.includes('đơn thuốc') || text.includes('don thuoc');
}

export function classifyNotificationTarget(item: NotificationItem): NotificationTargetRef | null {
  const refId = positiveInt(item.referenceId);
  if (!refId) return null;

  const type = item.type.trim().toLowerCase();
  if (type === 'appointment') {
    return { kind: 'appointment', examId: refId };
  }
  if (type === 'lab_result') {
    return { kind: 'lab_result', examId: refId };
  }
  if (type === 'prescription') {
    return { kind: 'prescription', prescriptionId: String(refId) };
  }
  if (type === 'general' && isPrescriptionText(item)) {
    return { kind: 'prescription', prescriptionId: String(refId) };
  }
  return null;
}

export function hasNotificationTarget(item: NotificationItem): boolean {
  return classifyNotificationTarget(item) !== null;
}

export function notificationTargetLabel(item: NotificationItem): string | null {
  const ref = classifyNotificationTarget(item);
  if (!ref) return null;
  if (ref.kind === 'prescription') return 'Xem đơn thuốc';
  if (ref.kind === 'lab_result') return 'Xem cận lâm sàng';
  return 'Xem lần khám';
}

export function notificationIconName(item: NotificationItem, fallback: IconName = 'info'): IconName {
  const ref = classifyNotificationTarget(item);
  if (ref?.kind === 'prescription') return 'pill';
  const type = item.type.trim().toLowerCase();
  if (type === 'appointment') return 'calendar';
  if (type === 'lab_result') return 'flask';
  if (type === 'prescription' || isPrescriptionText(item)) return 'pill';
  return fallback;
}

export function isNotificationTargetCached(
  client: ReturnType<typeof createClient>,
  item: NotificationItem,
): boolean {
  const ref = classifyNotificationTarget(item);
  if (!ref) return false;
  if (ref.kind === 'appointment') {
    return client.hasCached('A65', { path: { exam_id: String(ref.examId) } });
  }
  if (ref.kind === 'lab_result') {
    return (
      client.hasCached('A65', { path: { exam_id: String(ref.examId) } }) &&
      client.hasCached('A92', { query: { exam_id: String(ref.examId) } })
    );
  }
  return false;
}

function readResolveError(error: unknown, label: string): string {
  if (error instanceof RequestError) {
    if (error.status === 403) return `Bạn không có quyền xem ${label} này.`;
    if (error.status === 404 || error.code === '1004') return `Không tìm thấy ${label} liên quan.`;
    if (error.kind === 'network' || error.kind === 'timeout') {
      return 'Không thể kết nối. Hãy kiểm tra mạng.';
    }
  }
  return `Không mở được ${label} liên quan.`;
}

function normalizeRecordType(raw: string): 'CAP' | 'MAN' {
  const value = raw.trim().toLowerCase();
  return value === 'man' || value === 'chronic' ? 'MAN' : 'CAP';
}

async function fetchPatientRecordIds(
  client: ReturnType<typeof createClient>,
  forceFresh: boolean,
): Promise<{ recordIds: number[]; cached: boolean }> {
  if (forceFresh) {
    client.invalidate('A71');
  }
  const recordIds: number[] = [];
  let anyCached = false;
  for (let page = 1; page <= RECORD_LOOKUP_MAX_PAGES; page += 1) {
    const q = client.get('A71', { query: { page } }, decodePatientRecordPage);
    let list;
    try {
      list = await q.promise;
      if (q.cached) anyCached = true;
    } finally {
      q.release();
    }
    for (const rec of list) {
      if (!recordIds.includes(rec.recordId)) {
        recordIds.push(rec.recordId);
      }
    }
    if (list.length < RECORD_LOOKUP_PAGE_SIZE) break;
  }
  return { recordIds, cached: anyCached };
}

async function fetchRecordPrescriptionsPage(
  client: ReturnType<typeof createClient>,
  recordId: number,
  page: number,
): Promise<{ list: PrescriptionItem[]; cached: boolean }> {
  const q = client.get(
    'A95',
    { query: { record_id: recordId, page, page_size: PRESCRIPTION_PAGE_SIZE } },
    decodePrescriptionList(recordId),
  );
  try {
    const list = await q.promise;
    return { list, cached: q.cached };
  } finally {
    q.release();
  }
}

async function findPrescriptionInRecord(
  client: ReturnType<typeof createClient>,
  recordId: number,
  prescriptionId: string,
  refreshFresh: boolean,
): Promise<PrescriptionItem | null> {
  let invalidatedStale = refreshFresh;
  for (let page = 1; page <= PRESCRIPTION_LOOKUP_MAX_PAGES; page += 1) {
    let result = await fetchRecordPrescriptionsPage(client, recordId, page);
    let match = result.list.find(p => p.prescriptionId === prescriptionId);

    if (!match && page === 1 && result.cached && !invalidatedStale) {
      invalidatedStale = true;
      client.invalidate('A95', {
        query: { record_id: recordId, page: 1, page_size: PRESCRIPTION_PAGE_SIZE },
      });
      result = await fetchRecordPrescriptionsPage(client, recordId, page);
      match = result.list.find(p => p.prescriptionId === prescriptionId);
    }

    if (match) return match;
    if (result.list.length < PRESCRIPTION_PAGE_SIZE) break;
  }
  return null;
}

export async function resolveNotificationTarget(
  client: ReturnType<typeof createClient>,
  item: NotificationItem,
  options: { refreshFresh?: boolean } = {},
): Promise<ResolveNotificationTargetResult> {
  const ref = classifyNotificationTarget(item);
  if (!ref) {
    return { ok: false, message: 'Thông báo này không gắn màn hình chi tiết.' };
  }

  const refreshFresh = options.refreshFresh ?? false;

  if (ref.kind === 'appointment' || ref.kind === 'lab_result') {
    const examKey = String(ref.examId);
    if (refreshFresh) {
      client.invalidate('A65', { path: { exam_id: examKey } });
      if (ref.kind === 'lab_result') {
        client.invalidate('A92', { query: { exam_id: examKey } });
        client.invalidate('CL01', { query: { exam_id: examKey } });
        client.invalidate('CL03', { query: { exam_id: examKey } });
      }
    }

    const q = client.get('A65', { path: { exam_id: examKey } }, decodeExamDetail());
    try {
      const detail = await q.promise;
      if (ref.kind === 'lab_result') {
        return {
          ok: true,
          screen: {
            kind: 'clinicalData',
            recordId: detail.recordId,
            recordType: normalizeRecordType(detail.recordType),
            examId: detail.examId,
          },
        };
      }
      return {
        ok: true,
        screen: {
          kind: 'visit',
          recordId: detail.recordId,
          examId: detail.examId,
        },
      };
    } catch (err) {
      return {
        ok: false,
        message: readResolveError(err, ref.kind === 'lab_result' ? 'kết quả cận lâm sàng' : 'lần khám'),
      };
    } finally {
      q.release();
    }
  }

  // Prescription notification: resolve record_id by checking the patient's records (A71)
  // and querying A95 by record_id (matching PrescriptionsScreen and avoiding A95 date-filter SQL issues).
  if (refreshFresh) {
    client.invalidate('A95');
  }

  try {
    const firstPass = await fetchPatientRecordIds(client, false);
    const checked = new Set<number>();

    for (const recordId of firstPass.recordIds) {
      checked.add(recordId);
      const match = await findPrescriptionInRecord(client, recordId, ref.prescriptionId, refreshFresh);
      if (match) {
        return {
          ok: true,
          screen: {
            kind: 'prescriptions',
            recordId,
            prescriptionId: match.prescriptionId,
          },
        };
      }
    }

    if (firstPass.cached) {
      const freshPass = await fetchPatientRecordIds(client, true);
      for (const recordId of freshPass.recordIds) {
        if (checked.has(recordId)) continue;
        const match = await findPrescriptionInRecord(client, recordId, ref.prescriptionId, true);
        if (match) {
          return {
            ok: true,
            screen: {
              kind: 'prescriptions',
              recordId,
              prescriptionId: match.prescriptionId,
            },
          };
        }
      }
    }

    return { ok: false, message: 'Không tìm thấy đơn thuốc liên quan.' };
  } catch (err) {
    return { ok: false, message: readResolveError(err, 'đơn thuốc') };
  }
}
