import { knownRole } from '../auth/contracts.ts';
import { AuthError } from '../auth/issues.ts';
import type { Reply } from '../auth/contracts.ts';
import type { NotificationSource, Preferences, Request, Scope } from './contracts.ts';

const ok = (data: unknown, status = 200): Reply => ({
  status, body: { code: status === 201 ? '1001' : '1000', message: 'Thành công', data },
});
const error = (status: number, code: string): Reply => ({
  status, body: { code, message: 'Yêu cầu thất bại' },
});

const failures: Record<string, Reply> = {
  'bad-request': error(400, '2003'),
  unauthorized: error(401, '3002'),
  forbidden: error(403, '3106'),
  'not-found': error(404, '2006'),
  'server-error': error(500, '9999'),
  malformed: ok(null),
};

export const demoPush = { notification_id: '1', type: 'lab_result', reference_id: '82' };

function fixture(id: string, userId: string, type: string, reference: string, day: number) {
  const at = new Date(Date.UTC(2026, 10, day, 2)).toISOString();
  return {
    id, user_id: userId, type, reference_id: reference, is_read: '0',
    title: type === 'appointment' ? 'Có lời nhắc' : 'Có cập nhật',
    body: 'Mở ứng dụng để xem', avatar: '', created_at: at, updated_at: at,
  };
}

export class MockNotificationSource implements NotificationSource {
  private readonly inbox = new Map([
    ['41', [fixture(demoPush.notification_id, '41', demoPush.type, demoPush.reference_id, 25),
      fixture('2', '41', 'appointment', '81', 24)]],
    ['42', [fixture('3', '42', 'prescription', '83', 25)]],
  ]);
  private readonly preferences = new Map<string, Preferences>();
  private readonly bindings = new Map<string, {
    id: string; user_id: string; fcm_token: string; device_type: Scope['device']; created_at: string; updated_at: string;
  }>();
  private readonly scenario: string;
  private readonly delay: number;
  private nextBinding = 0;

  constructor(scenario = 'happy', delay = scenario === 'slow' ? 2000 : 250) {
    this.scenario = scenario;
    this.delay = delay;
  }

  private async wait(signal: AbortSignal) {
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) {
        reject(new AuthError('offline'));
        return;
      }
      const abort = () => {
        clearTimeout(timer);
        reject(new AuthError('offline'));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', abort);
        resolve();
      }, this.delay);
      signal.addEventListener('abort', abort, { once: true });
    });
    if (signal.aborted) throw new AuthError('offline');
  }

  async request(scope: Scope, request: Request, signal: AbortSignal) {
    await this.wait(signal);
    if (!knownRole(scope.role)) return error(403, '3106');
    const writing = request.op !== 'list' && request.op !== 'preferences';
    if (this.scenario === 'offline-before' && writing) throw new AuthError('offline');
    if (Object.hasOwn(failures, this.scenario)) return failures[this.scenario];
    const reply = this.apply(scope, request);
    if (writing && reply.status < 300 && this.scenario === 'offline-after') throw new AuthError('timeout');
    return reply;
  }

  async inspectBinding(scope: Scope, signal: AbortSignal) {
    await this.wait(signal);
    if (!knownRole(scope.role)) return error(403, '3106');
    const binding = this.bindings.get(scope.installation);
    return ok(binding?.user_id === scope.accountId ? binding : null);
  }

  endSession(scope: Scope) {
    const binding = this.bindings.get(scope.installation);
    if (binding?.user_id === scope.accountId) this.bindings.delete(scope.installation);
  }

  private apply(scope: Scope, request: Request): Reply {
    const rows = this.inbox.get(scope.accountId) ?? [];
    switch (request.op) {
      case 'list': {
        const page = Number(request.query.page);
        const limit = Number(request.query.limit);
        if (![page, limit].every((n) => Number.isSafeInteger(n) && n > 0)) return error(400, '2003');
        return ok(rows.slice((page - 1) * limit, page * limit));
      }
      case 'read':
      case 'delete': {
        const index = rows.findIndex((row) => row.id === request.id);
        if (index < 0) {
          const foreign = [...this.inbox.values()].some((list) => list.some((row) => row.id === request.id));
          return foreign ? error(403, '3106') : error(404, request.op === 'read' ? '9102' : '2006');
        }
        if (request.op === 'delete') {
          rows.splice(index, 1);
          return ok({});
        }
        const row = rows[index];
        if (row.is_read === '0') rows[index] = { ...row, is_read: '1', updated_at: new Date().toISOString() };
        return ok(rows[index]);
      }
      case 'preferences':
        return ok(this.preferences.get(scope.accountId) ?? { push_enabled: true, sound_enabled: false });
      case 'savePreferences':
        this.preferences.set(scope.accountId, { ...request.body });
        return ok(this.preferences.get(scope.accountId));
      case 'register': {
        const { fcm_token, device_type } = request.body;
        if (!fcm_token.trim()) return error(400, '9101');
        if (device_type !== scope.device) return error(400, '2003');
        const previous = this.bindings.get(scope.installation);
        const sameOwner = previous?.user_id === scope.accountId;
        const time = new Date().toISOString();
        const binding = {
          id: sameOwner ? previous.id : String(++this.nextBinding),
          user_id: scope.accountId, fcm_token, device_type,
          created_at: sameOwner ? previous.created_at : time, updated_at: time,
        };
        this.bindings.set(scope.installation, binding);
        return ok(binding, 201);
      }
      case 'remove': {
        const binding = this.bindings.get(scope.installation);
        if (!binding || binding.user_id !== scope.accountId || binding.id !== request.id) return error(403, '3106');
        this.bindings.delete(scope.installation);
        return ok({});
      }
    }
  }
}
