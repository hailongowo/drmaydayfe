import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type NotificationItem = {
  id: number;
  userId: number;
  title: string;
  body: string;
  type: string;
  referenceId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string | null;
};

export type NotificationPage = {
  content: NotificationItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

export function decodeNotification(data: unknown): NotificationItem {
  if (!object(data)) throw new RequestError('malformed');
  const id = positiveInt(data.id);
  const userId = positiveInt(data.user_id);
  if (!id || !userId || typeof data.title !== 'string' || typeof data.body !== 'string') {
    throw new RequestError('malformed');
  }
  return {
    id,
    userId,
    title: data.title,
    body: data.body,
    type: typeof data.type === 'string' ? data.type : 'general',
    referenceId: data.reference_id != null ? String(data.reference_id) : null,
    isRead: Boolean(data.is_read),
    readAt: optStr(data.read_at),
    createdAt: optStr(data.created_at),
  };
}

export function decodeNotificationPage(data: unknown): NotificationPage {
  if (!object(data) || !Array.isArray(data.content)) throw new RequestError('malformed');
  return {
    content: data.content.map(decodeNotification),
    page: typeof data.page === 'number' ? data.page : 1,
    size: typeof data.size === 'number' ? data.size : 20,
    totalElements: typeof data.total_elements === 'number' ? data.total_elements : data.content.length,
    totalPages: typeof data.total_pages === 'number' ? data.total_pages : 1,
  };
}

export function notificationTypeLabel(type: string): string {
  switch (type) {
    case 'appointment':
      return 'Lịch tái khám';
    case 'lab_result':
      return 'Kết quả xét nghiệm';
    default:
      return 'Thông báo chung';
  }
}

export function countUnread(items: readonly NotificationItem[]): number {
  return items.filter(i => !i.isRead).length;
}

export type DeviceTokenData = {
  id: number;
  userId: number;
  fcmToken: string;
  deviceType: string;
};

export function decodeDeviceToken(data: unknown): DeviceTokenData {
  if (!object(data)) throw new RequestError('malformed');
  const id = positiveInt(data.id);
  const userId = positiveInt(data.user_id);
  if (!id || !userId || typeof data.fcm_token !== 'string' || typeof data.device_type !== 'string') {
    throw new RequestError('malformed');
  }
  return {
    id,
    userId,
    fcmToken: data.fcm_token,
    deviceType: data.device_type,
  };
}

export function buildDeviceTokenBody(fcmToken: string, platformOs: string) {
  const token = fcmToken.trim();
  if (!token || /\s/.test(token) || token.length > 512) return null;
  const deviceType = platformOs === 'ios' ? 'ios' : platformOs === 'android' ? 'android' : 'web';
  return { fcm_token: token, device_type: deviceType };
}
