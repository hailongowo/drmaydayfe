import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import { AuthError } from '../auth/issues.ts';
import { pageSize } from './contracts.ts';
import type { Binding, Notice, NotificationSource, Preferences, Request, Scope } from './contracts.ts';

function data(reply: Reply, status = 200): unknown {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (reply.status !== status) {
    const issues = { 400: 'validation', 401: 'expired', 403: 'forbidden', 404: 'missing', 500: 'server' } as const;
    const issue = issues[reply.status as keyof typeof issues] ?? 'server';
    throw new AuthError(issue, reply.status, code);
  }
  if (!isObject(reply.body) || code !== (status === 201 ? '1001' : '1000') ||
      typeof reply.body.message !== 'string') throw new AuthError('data');
  return reply.body.data;
}

export function notice(value: unknown, owner: string, cached = false): Notice {
  if (!isObject(value)) throw new AuthError('data');
  const { id, user_id, title, body, type, avatar, reference_id, is_read, created_at, updated_at } = value;
  if (typeof id !== 'string' || !id || typeof user_id !== 'string' ||
      typeof title !== 'string' || typeof body !== 'string' || typeof type !== 'string' || !type ||
      typeof avatar !== 'string' || typeof reference_id !== 'string' ||
      typeof created_at !== 'string' || !Number.isFinite(Date.parse(created_at)) ||
      typeof updated_at !== 'string' || !Number.isFinite(Date.parse(updated_at)) ||
      (cached ? typeof is_read !== 'boolean' : is_read !== '0' && is_read !== '1')) throw new AuthError('data');
  if (owner !== user_id) throw new AuthError('forbidden', 403, '3106');
  return { id, user_id, title, body, type, avatar, reference_id, created_at, updated_at,
    is_read: cached ? is_read === true : is_read === '1' };
}

export function preferences(value: unknown): Preferences {
  if (!isObject(value) || typeof value.push_enabled !== 'boolean' || typeof value.sound_enabled !== 'boolean') {
    throw new AuthError('data');
  }
  return { push_enabled: value.push_enabled, sound_enabled: value.sound_enabled };
}

function binding(value: unknown, scope: Scope): Binding & { token: string } {
  if (!isObject(value) || typeof value.id !== 'string' || !value.id ||
      typeof value.fcm_token !== 'string' || !value.fcm_token.trim() || value.device_type !== scope.device ||
      typeof value.created_at !== 'string' || !Number.isFinite(Date.parse(value.created_at)) ||
      typeof value.updated_at !== 'string' || !Number.isFinite(Date.parse(value.updated_at))) throw new AuthError('data');
  if (value.user_id !== scope.accountId) throw new AuthError('forbidden', 403, '3106');
  return { id: value.id, token: value.fcm_token };
}

function nothing(value: unknown) {
  if (value !== undefined && (!isObject(value) || Object.keys(value).length)) throw new AuthError('data');
}

export class NotificationRepository {
  private readonly source: NotificationSource;

  constructor(source: NotificationSource) {
    this.source = source;
  }

  private async send(scope: Scope, request: Request, signal: AbortSignal, status = 200) {
    const reply = await this.source.request(scope, request, signal);
    if (signal.aborted) throw new AuthError('offline');
    return data(reply, status);
  }

  async list(scope: Scope, page: number, signal: AbortSignal) {
    const result = await this.send(scope, { op: 'list', query: { page: String(page), limit: String(pageSize) } }, signal);
    if (!Array.isArray(result)) throw new AuthError('data');
    return result.map((row) => notice(row, scope.accountId));
  }

  async find(scope: Scope, id: string, signal: AbortSignal) {
    const seen = new Set<string>();
    for (let page = 1; ; page++) {
      const rows = await this.list(scope, page, signal);
      if (!rows.length) return;
      const row = rows.find((item) => item.id === id);
      if (row) return row;
      if (rows.every((item) => seen.has(item.id))) throw new AuthError('data');
      rows.forEach((item) => seen.add(item.id));
    }
  }

  async read(scope: Scope, id: string, signal: AbortSignal) {
    const row = notice(await this.send(scope, { op: 'read', id }, signal), scope.accountId);
    if (row.id !== id || !row.is_read) throw new AuthError('data');
    return row;
  }

  async delete(scope: Scope, id: string, signal: AbortSignal) {
    nothing(await this.send(scope, { op: 'delete', id }, signal));
  }

  async getPreferences(scope: Scope, signal: AbortSignal) {
    return preferences(await this.send(scope, { op: 'preferences' }, signal));
  }

  async savePreferences(scope: Scope, value: Preferences, signal: AbortSignal) {
    return preferences(await this.send(scope, { op: 'savePreferences', body: value }, signal));
  }

  async register(scope: Scope, token: string, device: Scope['device'], signal: AbortSignal) {
    if (!token.trim() || device !== scope.device) throw new AuthError('validation', 400, '9101');
    const confirmed = binding(await this.send(scope, {
      op: 'register', body: { fcm_token: token, device_type: device },
    }, signal, 201), scope);
    if (confirmed.token !== token) throw new AuthError('data');
    return { id: confirmed.id };
  }

  async remove(scope: Scope, id: string, signal: AbortSignal) {
    nothing(await this.send(scope, { op: 'remove', id }, signal));
  }

  async inspectBinding(scope: Scope, signal: AbortSignal) {
    const reply = await this.source.inspectBinding(scope, signal);
    if (signal.aborted) throw new AuthError('offline');
    const current = data(reply);
    return current == null ? undefined : binding(current, scope);
  }

  detach(installation: string, token: string) {
    return this.source.detach?.(installation, token) ?? Promise.resolve();
  }

  endSession(scope: Scope) {
    this.source.endSession(scope);
  }
}
