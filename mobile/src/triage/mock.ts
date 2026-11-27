import { redFlags } from './questions.ts';
import { ScreeningError } from './repository.ts';
import type { ScreeningSource } from './repository.ts';

const failures = new Map<string, readonly [number, string, string]>([
  ['bad-request', [400, '2003', 'Chọn các dấu hiệu hoặc xác nhận không có dấu hiệu.']],
  ['unauthorized', [401, '3002', 'Phiên hết hạn']],
  ['forbidden', [403, '3106', 'Không có quyền']],
  ['not-found', [404, '2006', 'Không tìm thấy tài nguyên']],
  ['server-error', [500, '9999', 'Lỗi hệ thống nội bộ']],
]);

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new ScreeningError('unknown'));
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(new ScreeningError('unknown'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export function mockScreening(scenario?: string, delay = wait): ScreeningSource {
  return async (body, signal) => {
    if (scenario === 'offline-before') throw new ScreeningError('offline');
    await delay(scenario === 'slow' ? 2_000 : 250, signal);
    const failure = scenario && failures.get(scenario);
    if (failure) {
      const [status, code, message] = failure;
      return { status, body: { code, message } };
    }
    const data = {
      ma_luot_sang_loc: 1,
      co_nguy_co_phan_ve: redFlags.some(([key]) => body[key]),
    };
    if (scenario === 'offline-after' || scenario === 'timeout') throw new ScreeningError('unknown');
    return {
      status: 201,
      body: { code: '1001', message: 'Thành công', data: scenario === 'malformed' ? {} : data },
    };
  };
}
