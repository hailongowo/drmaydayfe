import { Operation, registry } from './registry';

export type Decoder<T> = (value: unknown) => T;
type FieldError = { field: string; reason: string };
export type Envelope = { code: string; message: string; data?: unknown };

export class RequestError extends Error {
  constructor(
    readonly kind: 'api' | 'malformed' | 'network' | 'timeout' | 'aborted' | 'session' | 'configuration',
    readonly status?: number,
    readonly code?: string,
    readonly fieldErrors: FieldError[] = [],
    readonly traceId?: string,
  ) {
    super(kind);
  }
}

export function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function safeNumbers(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
  return !(object(value) || Array.isArray(value)) || Object.values(value).every(safeNumbers);
}

function envelope(value: unknown): value is Envelope {
  return object(value) && typeof value.code === 'string' && /^\d{4}$/.test(value.code)
    && typeof value.message === 'string';
}

export function decodeResponse<T>(id: Operation, status: number, value: unknown, decode: Decoder<T>): T {
  const contract = registry[id];
  const malformed = new RequestError('malformed', status);
  if (contract.response === 'binary' && status === contract.status) {
    if (!(value instanceof Blob) || !value.size) throw malformed;
    return decode(value);
  }
  if (!envelope(value)) throw malformed;
  const { code, data } = value;
  const statusOk = status === contract.status || (contract.altStatus !== undefined && status === contract.altStatus);
  if (!statusOk || code !== '1000') {
    const detail = object(data) ? data : {};
    const fields = Array.isArray(detail.field_errors) ? detail.field_errors.flatMap(item =>
      object(item) && typeof item.field === 'string' && typeof item.reason === 'string'
        ? [{ field: item.field, reason: item.reason }] : []) : [];
    throw new RequestError('api', status, code, fields,
      typeof detail.trace_id === 'string' ? detail.trace_id : undefined);
  }
  if (contract.response === 'void' ? data != null :
    contract.response === 'list' ? !Array.isArray(data) : !object(data)) throw malformed;
  if (!safeNumbers(data)) throw malformed;
  try {
    return decode(data);
  } catch (err) {
    if (err instanceof Error && err.name === 'DoctorWebOnlyError') throw err;
    throw malformed;
  }
}
