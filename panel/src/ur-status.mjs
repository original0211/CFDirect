// CFDirect 仪表盘 UR 隧道状态：只读、短超时、60s 内存缓存。
// 任一 HTTP 响应都证明隧道主机可达（根路径 404 也算通）；网络错误/超时为断。
import { resolveAndValidateUrl } from './outbound-fetch.mjs';

export const UR_STATUS_CACHE_TTL_MS = 60000;
export const UR_STATUS_TIMEOUT_MS = 2500;

const TRUTHY = value => ['yes', 'true', '1', 'on'].includes(String(value ?? '').trim().toLowerCase());
const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

let cached = { key: '', at: 0, value: null };
let pending = null;

export function resetUrStatusCache() {
  cached = { key: '', at: 0, value: null };
  pending = null;
}

function normalizeHost(value) {
  const host = String(value ?? '').trim().toLowerCase().replace(/\.$/, '');
  return HOST_RE.test(host) ? host : '';
}

async function probeHost(host, { fetchImpl, timeoutMs, validate }) {
  const url = new URL('https://' + host + '/');
  let timer;
  try {
    const request = (async () => {
      if (validate) await resolveAndValidateUrl(url, { fetchImpl });
      return fetchImpl(url, {
        method: 'HEAD',
        redirect: 'manual',
        signal: typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(timeoutMs)
          : undefined,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CFnewPanel)' }
      });
    })();
    const response = await Promise.race([
      request,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('UR status timeout')), timeoutMs); })
    ]);
    try { await response?.body?.cancel?.(); } catch {}
    return !!response && typeof response.status === 'number';
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function checkUrStatus(config = {}, deps = {}) {
  if (!TRUTHY(config.urEnabled)) return null;
  const deHost = normalizeHost(config.urDeHost);
  const caHost = normalizeHost(config.urCaHost);
  if (!deHost || !caHost) return null;

  const now = deps.now || Date.now();
  const key = deHost + '\n' + caHost;
  if (!deps.noCache && cached.value && cached.key === key && now - cached.at < UR_STATUS_CACHE_TTL_MS) {
    return cached.value;
  }
  if (!deps.noCache && pending?.key === key) return pending.promise;

  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const timeoutMs = deps.timeoutMs || UR_STATUS_TIMEOUT_MS;
  const validate = deps.validate !== false;
  const promise = (async () => {
    const [deUp, caUp] = typeof fetchImpl === 'function'
      ? await Promise.all([
          probeHost(deHost, { fetchImpl, timeoutMs, validate }),
          probeHost(caHost, { fetchImpl, timeoutMs, validate })
        ])
      : [false, false];
    const checkedAtMs = deps.now || Date.now();
    const value = {
      enabled: true,
      checkedAt: new Date(checkedAtMs).toISOString(),
      de: { host: deHost, up: deUp },
      ca: { host: caHost, up: caUp }
    };
    if (!deps.noCache) cached = { key, at: checkedAtMs, value };
    return value;
  })().finally(() => {
    if (pending?.promise === promise) pending = null;
  });

  if (!deps.noCache) pending = { key, promise };
  return promise;
}
