// CFusion P3-3：订阅响应缓存（移植 CFNext-Plus 的缓存键归一化 + LRU32 口径）。
//
// 背景：CFNext 的订阅缓存曾用完整 URL 作键，任何人在订阅链接后加 ?x=随机
// 即可击穿缓存、每次触发完整生成（最吃 CPU 的路径）。这里键只保留有意义维度：
// Worker host + uuid + target + 方法——其余查询参数（含随机串、时间戳）一律忽略。
// User-Agent 不入键：server 已把 UA 的唯一作用折算进 target（显式 target 优先，
// 缺失时由 targetForAgent(UA) 推导），订阅生成路径不再读取 UA。
// LRU 上限 32（命中刷新热度），TTL 60s 防陈旧；任一 Worker 的配置保存成功后，
// 面板立即失效该 Worker 的全部条目（见 server.mjs 接入）。
export const SUB_CACHE_LIMIT = 32;
export const SUB_CACHE_TTL_MS = 60000;

export function buildSubCacheKey({ host, uuid, target, method }) {
  return [host || '', uuid || '', target || '', method || 'GET'].join('\n');
}

export function createSubCache({ limit = SUB_CACHE_LIMIT, ttlMs = SUB_CACHE_TTL_MS, now = () => Date.now() } = {}) {
  const entries = new Map(); // key -> { value, expires }，Map 顺序即 LRU 顺序
  const pending = new Map(); // key -> Promise，并发未命中共享同一次生成
  const cache = {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (entry.expires <= now()) { entries.delete(key); return null; }
      entries.delete(key);
      entries.set(key, entry); // 命中刷新热度
      return entry.value;
    },
    set(key, value) {
      if (entries.has(key)) entries.delete(key);
      entries.set(key, { value, expires: now() + ttlMs });
      while (entries.size > limit) entries.delete(entries.keys().next().value); // 淘汰最久未用
    },
    async getOrGenerate(key, generate, { shouldCache = () => true, toCacheValue = value => value } = {}) {
      const hit = cache.get(key);
      if (hit !== null && hit !== undefined) return hit;
      const inFlight = pending.get(key);
      if (inFlight) return inFlight;

      const promise = Promise.resolve()
        .then(generate)
        .then(value => {
          // 生成期间若被配置保存失效/清空，旧结果只回给已等待的调用方，不再入缓存。
          if (pending.get(key) === promise && shouldCache(value)) cache.set(key, toCacheValue(value));
          return value;
        })
        .finally(() => {
          if (pending.get(key) === promise) pending.delete(key);
        });
      pending.set(key, promise);
      return promise;
    },
    invalidateWorker(host, uuid) {
      const prefix = (host || '') + '\n' + (uuid || '') + '\n';
      for (const key of [...entries.keys()]) if (key.startsWith(prefix)) entries.delete(key);
      // 已在飞的生成可能基于旧配置；失效后不再让新请求搭上它。
      for (const key of [...pending.keys()]) if (key.startsWith(prefix)) pending.delete(key);
    },
    clear() { entries.clear(); pending.clear(); },
    get size() { return entries.size; },
    get pendingSize() { return pending.size; }
  };
  return cache;
}
