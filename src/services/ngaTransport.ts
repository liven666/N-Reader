import { canUseNativeNgaTransport, fetchNgaNative } from './ngaNative';
import { readNgaCredentials } from './ngaCredentials';
import { isRepeatableRead } from './ngaRequestHeaders';

const TTL = 30_000;
const MAX_RESPONSES = 32;
const cache = new Map<string, { data: unknown; expires: number }>();
const pending = new Map<string, Promise<any>>();

export function clearResponses(match: (url: string) => boolean = () => true) {
  for (const key of cache.keys()) if (match(key)) cache.delete(key);
  for (const key of pending.keys()) if (match(key)) pending.delete(key);
}

async function request(url: string, method: 'GET' | 'POST', postData: unknown, guest: boolean) {
  const { uid, cid } = guest ? { uid: null, cid: null } : readNgaCredentials();
  if (canUseNativeNgaTransport()) return fetchNgaNative(url, method, postData, uid, cid);
  const res = await fetch('/api/nga', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, uid, cid, method, postData }),
    signal: AbortSignal.timeout(25_000),
  });
  const data = await res.json().catch(() => { throw new Error('NGA 返回内容异常，请稍后重试'); });
  if (!res.ok) {
    const error = typeof data?.error === 'string' ? data.error : Object.values(data?.error || {})[0];
    throw new Error(typeof error === 'string' ? error : 'NGA 请求失败，请稍后重试');
  }
  return data;
}

export async function fetchNga(url: string, method: 'GET' | 'POST' = 'GET', postData?: unknown, useGuest = false, forceRefresh = false): Promise<any> {
  if (useGuest || postData !== undefined || !isRepeatableRead(new URL(url), method)) {
    return request(url, method, postData, useGuest);
  }
  const cached = cache.get(url);
  if (!forceRefresh && cached && cached.expires > Date.now()) return cached.data;
  cache.delete(url);
  const inflight = pending.get(url);
  if (inflight && !forceRefresh) return inflight;

  const task = request(url, method, postData, false);
  pending.set(url, task);
  try {
    const data = await task;
    // A refresh, mutation or account change may have invalidated this request.
    if (pending.get(url) === task && data && !data.error) {
      if (cache.size >= MAX_RESPONSES) cache.delete(cache.keys().next().value);
      cache.set(url, { data, expires: Date.now() + TTL });
    }
    return data;
  } finally {
    if (pending.get(url) === task) pending.delete(url);
  }
}
