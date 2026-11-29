import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { SessionAccess } from '../auth/session.ts';

export type Device = 'ios' | 'android';
export type Scope = SessionAccess['owner'] & { installation: string; device: Device; authorize?: ProfileAccess['authorize'] };
export type Preferences = { push_enabled: boolean; sound_enabled: boolean };
export type Binding = { id: string };
export type Notice = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  avatar: string;
  reference_id: string;
  is_read: boolean;
  created_at: string;
  updated_at: string;
};
export type Push = { notification_id: string; type: string; reference_id: string };

export type Request =
  | { op: 'register'; body: { fcm_token: string; device_type: Device } }
  | { op: 'list'; query: { page: string; limit: string } }
  | { op: 'read' | 'delete' | 'remove'; id: string }
  | { op: 'preferences' }
  | { op: 'savePreferences'; body: Preferences };

export interface NotificationSource {
  request(scope: Scope, request: Request, signal: AbortSignal): Promise<Reply>;
  // The mock can inspect its own binding table. The wire contract has no binding GET.
  inspectBinding(scope: Scope, signal: AbortSignal): Promise<Reply>;
  endSession(scope: Scope): void;
  detach?(installation: string, token: string): Promise<void>;
}

export const pageSize = 1;
export const freshness = 5 * 60_000;
export const retention = 24 * 60 * 60_000;

export function notificationsEnabled(authSource: string, optIn?: string) {
  return authSource === 'remote' || authSource === 'mock' && optIn === '1';
}

export function readPush(input: unknown): Push | undefined {
  if (!isObject(input)) return;
  const { notification_id, type, reference_id } = input;
  if (typeof notification_id === 'string' && notification_id &&
      typeof type === 'string' && type && typeof reference_id === 'string' && reference_id) {
    return { notification_id, type, reference_id };
  }
}
