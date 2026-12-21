import { readEnvironment } from '../config/environment';
import { decodeResponse, Decoder, RequestError } from './contracts/decode';
import { Operation, registry } from './contracts/registry';

export type Environment = ReturnType<typeof readEnvironment>;
export type Params = {
  path?: Record<string, number | string>;
  query?: Record<string, number | boolean | string | undefined | null>;
};

export function resource(id: Operation, { path = {}, query = {} }: Params) {
  const contract = registry[id];
  const invalid = new RequestError('configuration');
  if (contract.auth === 'signed') throw invalid;
  const route = contract.path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = path[name];
    if (name === 'session_id'
      ? !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(String(value))
      : name === 'template_id'
        ? !/^[A-Za-z0-9_-]{1,50}$/.test(String(value))
        : name === 'record_type'
          ? value !== 'CAP' && value !== 'MAN'
          : !/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw invalid;
    return encodeURIComponent(String(value));
  });
  if (Object.keys(path).some(k => !contract.path.includes('{' + k + '}'))) throw invalid;
  const parts: string[] = [];
  for (const key of Object.keys(query).sort()) {
    if (!contract.query.includes(key)) throw invalid;
    const value = query[key];
    if (value == null || String(value).trim() === '') continue;
    if (typeof value === 'number' && !Number.isSafeInteger(value)) throw invalid;
    parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
  }
  return parts.length ? route + '?' + parts.join('&') : route;
}

type Input = Params & {
  token?: string;
  body?: Record<string, unknown> | FormData;
  signed?: { url: string; storageOrigin: string };
  signal?: AbortSignal;
};

function fileUrl(env: Environment, signed: Input['signed']) {
  const invalid = new RequestError('configuration');
  if (!signed) throw invalid;
  const allowed = readEnvironment(env.name ?? undefined, signed.storageOrigin).origin;
  let url: URL;
  try {
    url = new URL(signed.url);
  } catch {
    throw invalid;
  }
  if (!allowed || url.origin !== allowed || url.username || url.password || url.hash ||
    !url.searchParams.get('signature') || !url.searchParams.get('expires')) throw invalid;
  return signed.url;
}

export async function raw<T>(env: Environment, id: Operation, input: Input, decode: Decoder<T>): Promise<T> {
  const { origin } = readEnvironment(env.name ?? undefined, env.origin ?? undefined);
  if (!origin) throw new RequestError('configuration');
  const contract = registry[id];
  const binary = contract.response === 'binary';
  const url = binary ? fileUrl(env, input.signed) : origin + resource(id, input);
  const headers: Record<string, string> = { Accept: binary ? '*/*' : 'application/json' };
  if (contract.auth === 'bearer') {
    if (!input.token) throw new RequestError('session');
    headers.Authorization = 'Bearer ' + input.token;
  }
  let body: string | FormData | undefined;
  if (contract.body === 'json' && input.body && !(input.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(input.body);
  } else if (contract.body === 'multipart' && input.body instanceof FormData) {
    body = input.body;
  } else if (contract.body !== 'none' || input.body !== undefined) throw new RequestError('configuration');

  const controller = new AbortController();
  if (input.signal?.aborted) throw new RequestError('aborted');
  // Native fetch may remain pending after abort, including while reading the body.
  let rejectCancellation!: (error: RequestError) => void;
  const cancelled = new Promise<never>((_, reject) => { rejectCancellation = reject; });
  const cancel = () => {
    rejectCancellation(new RequestError(input.signal?.aborted ? 'aborted' : 'timeout'));
    controller.abort();
  };
  input.signal?.addEventListener('abort', cancel);
  const timer = setTimeout(cancel, binary || contract.body === 'multipart' ? 60000 : 15000);
  try {
    const response = await Promise.race([cancelled, fetch(url, {
      method: contract.method, headers, body, signal: controller.signal, redirect: 'error',
    })]);
    if (response.redirected) throw new RequestError('malformed', response.status);
    const value: unknown = await Promise.race([cancelled,
      binary && response.status === contract.status ? response.blob() : response.json()]);
    if (controller.signal.aborted) throw new RequestError('aborted');
    return decodeResponse(id, response.status, value, decode);
  } catch (error) {
    if (controller.signal.aborted) throw new RequestError(input.signal?.aborted ? 'aborted' : 'timeout');
    if (error instanceof RequestError) throw error;
    throw new RequestError(error instanceof SyntaxError ? 'malformed' : 'network');
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener('abort', cancel);
  }
}
