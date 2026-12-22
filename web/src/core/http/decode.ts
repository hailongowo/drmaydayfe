import { type Operation, registry } from './registry';

export type Decoder<T> = (value: unknown) => T;
export type FieldError = { field: string; reason: string };
export type Envelope = { code: string; message: string; data?: unknown };

export class RequestError extends Error {
  constructor(
    readonly kind: 'api' | 'malformed' | 'network' | 'timeout' | 'aborted' | 'session' | 'configuration',
    readonly status?: number,
    readonly code?: string,
    readonly fieldErrors: FieldError[] = [],
    readonly traceId?: string,
    readonly serverMessage?: string,
  ) {
    super(kind);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function safeNumbers(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
  return !(isRecord(value) || Array.isArray(value)) || Object.values(value).every(safeNumbers);
}

function isEnvelope(value: unknown): value is Envelope {
  return (
    isRecord(value) &&
    typeof value.code === 'string' &&
    /^\d{4}$/.test(value.code) &&
    typeof value.message === 'string'
  );
}

export function decodeResponse<T>(id: Operation, status: number, value: unknown, decode: Decoder<T>): T {
  const contract = registry[id];
  const malformed = new RequestError('malformed', status);
  if (contract.response === 'binary' && status === contract.status) {
    if (!(value instanceof Blob) || !value.size) throw malformed;
    return decode(value);
  }
  if (!isEnvelope(value)) throw malformed;
  const { code, data, message } = value;
  const statusOk = status === contract.status || (contract.altStatus !== undefined && status === contract.altStatus);
  if (!statusOk || code !== '1000') {
    const detail = isRecord(data) ? data : {};
    const fields = Array.isArray(detail.field_errors)
      ? detail.field_errors.flatMap(item =>
          isRecord(item) && typeof item.field === 'string' && typeof item.reason === 'string'
            ? [{ field: item.field, reason: item.reason }]
            : [],
        )
      : [];
    throw new RequestError(
      'api',
      status,
      code,
      fields,
      typeof detail.trace_id === 'string' ? detail.trace_id : undefined,
      message,
    );
  }
  if (
    contract.response === 'void'
      ? data != null
      : contract.response === 'list'
        ? !Array.isArray(data)
        : !isRecord(data)
  ) {
    throw malformed;
  }
  if (!safeNumbers(data)) throw malformed;
  try {
    return decode(data);
  } catch (err) {
    if (err instanceof Error && err.name === 'RoleRejectedError') throw err;
    throw malformed;
  }
}

/** Map API error codes per docs/DrMayDay-Mobile-UI.html error recovery guidelines. */
export function describeError(err: unknown, fallback = 'Không thể thực hiện thao tác. Vui lòng thử lại.'): string {
  if (!(err instanceof RequestError)) return fallback;
  if (err.kind === 'network' || err.kind === 'timeout') {
    return 'Lỗi kết nối mạng hoặc hết thời gian chờ. Chưa xác nhận thay đổi trên hệ thống.';
  }
  if (err.kind === 'session') {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
  }
  switch (err.code) {
    case '1001':
      return err.fieldErrors.length > 0
        ? `Dữ liệu chưa hợp lệ: ${err.fieldErrors.map(f => `${f.field} (${f.reason})`).join(', ')}.`
        : 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các ô đã nhập.';
    case '1002':
    case '1008':
      return 'Phiên hoặc mã xác minh đã hết hạn. Vui lòng đăng nhập lại.';
    case '1003':
      return 'Bạn không có quyền truy cập hoặc chỉnh sửa mục này.';
    case '1004':
      return 'Không tìm thấy dữ liệu yêu cầu trên hệ thống.';
    case '1005':
      return 'Dữ liệu đã thay đổi hoặc xung đột trạng thái. Vui lòng tải lại bản mới nhất.';
    case '1006':
      return 'Thao tác đang được xử lý hoặc quá giới hạn yêu cầu. Vui lòng chờ giây lát.';
    case '1007':
      return 'Thông tin đăng nhập chưa đúng. Hãy kiểm tra lại hoặc chọn Quên mật khẩu.';
    case '1009':
      return 'Tệp quá lớn. Hãy chọn ảnh nhỏ hơn.';
    case '1010':
      return 'Định dạng tệp không được hỗ trợ.';
    case '1011':
    case '1012':
      return 'Dịch vụ tạm thời gián đoạn. Dữ liệu đã nhập được giữ lại — vui lòng thử lại.';
    default:
      if (err.status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
      if (err.status === 404) return 'Không tìm thấy dữ liệu yêu cầu.';
      return fallback;
  }
}
