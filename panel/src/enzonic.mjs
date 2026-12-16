// CFDirect Enzonic 备用节点：Enzonic 官方免费代理订阅（Europe/North America
// 各 Reality/Hysteria2/Trojan）的渲染时拉取与改名。订阅链接是凭据，只从
// 配置 enzonicSubUrl 读，代码不内置真实值；KV 缓存键只用链接的 SHA-256
// 摘要，不落明文。全程 fail-open：未开启/链接空/拉取失败/超时/解析失败
// 一律返回 null，订阅照常生成、只是没有 Enzonic 组（绝不 503）。
// 缓存口径参照 country.mjs：SESSION_KV 新鲜期 1 小时（命中零拉取，护
// 50 子请求上限）、模块负缓存 90 秒（上游挂时不每轮烧一次拉取）。
import { createHash } from 'node:crypto';

export const ENZONIC_AUTO_GROUP = '♻️ Enzonic自动';

const ENZONIC_CACHE_TTL_MS = 3600000;
const ENZONIC_NEGATIVE_CACHE_TTL_MS = 90000;
const ENZONIC_FETCH_TIMEOUT_MS = 3000;

const TRUTHY = value => ['yes', 'true', '1', 'on'].includes(String(value ?? '').trim().toLowerCase());

// 改名口径：Europe 1 · X → 🇫🇷 Enzonic欧洲·X（出口实测 OVH 法国鲁贝）；
// North America 1 · X → 🇺🇸 Enzonic北美·X（出口实测 OVH 俄勒冈）。
// 未知前缀保留原名并加 Enzonic 前缀，避免与既有节点重名。
export function renameEnzonicNode(name) {
  const raw = String(name || '').trim();
  const europe = /^Europe\s*\d*\s*·\s*(.+)$/.exec(raw);
  if (europe) return '🇫🇷 Enzonic欧洲·' + europe[1].trim();
  const northAmerica = /^North America\s*\d*\s*·\s*(.+)$/.exec(raw);
  if (northAmerica) return '🇺🇸 Enzonic北美·' + northAmerica[1].trim();
  return raw.startsWith('Enzonic') ? raw : 'Enzonic ' + raw;
}

function dedupeNames(names) {
  const used = new Set([ENZONIC_AUTO_GROUP]);
  return names.map(name => {
    let out = name;
    for (let suffix = 2; used.has(out); suffix++) out = name + ' ' + suffix;
    used.add(out);
    return out;
  });
}

// clash 格式：proxies 段内 flow-style 行（- {name: "...", type: ..., ...}）。
// 只改 name 值，其余字段（uuid/password/reality-opts 等）逐字保留原行。
// 解析不出任何带 name+type+server 的行时返回 null（fail-open 省略整组）。
export function parseEnzonicClash(text) {
  const lines = String(text || '').split('\n');
  const start = lines.findIndex(line => /^proxies:\s*$/.test(line));
  if (start < 0) return null;
  const parsed = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^proxy-groups:/.test(line)) break;
    const trimmed = line.trim();
    if (!trimmed.startsWith('- {') || !trimmed.endsWith('}')) continue;
    if (!/\btype\s*:/.test(trimmed) || !/\bserver\s*:/.test(trimmed)) continue;
    const nameMatch = /\bname\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,}]+)/.exec(trimmed);
    if (!nameMatch) continue;
    let rawName = nameMatch[1].trim();
    if (rawName.startsWith('"')) {
      try { rawName = JSON.parse(rawName); } catch { continue; }
    } else if (rawName.startsWith("'")) {
      rawName = rawName.slice(1, -1).replace(/''/g, "'");
    }
    if (!rawName) continue;
    parsed.push({ rawName, line: trimmed });
  }
  if (!parsed.length) return null;
  const names = dedupeNames(parsed.map(item => renameEnzonicNode(item.rawName)));
  const outLines = parsed.map((item, index) => {
    const renamed = item.line.replace(
      /\bname\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,}]+)/,
      'name: ' + JSON.stringify(names[index])
    );
    return '  ' + renamed;
  });
  return { names, lines: outLines };
}

const SINGBOX_NODE_TYPES = ['vless', 'hysteria2', 'trojan', 'shadowsocks', 'tuic', 'anytls'];

// singbox 格式：outbounds 里只取真实节点（排除 selector/urltest/direct 等
// 分组与直连），tag 按 clash 同口径改名，其余字段原样保留。字段防御与
// singbox.mjs 同口径：type 在白名单、tag/server 非空、server_port 为数字；
// detour 指向对方配置内的未知 tag，一律剔除，避免整份配置被 sing-box 拒。
export function parseEnzonicSingbox(text) {
  let data;
  try { data = JSON.parse(String(text || '')); } catch { return null; }
  const outbounds = Array.isArray(data?.outbounds) ? data.outbounds : [];
  const nodes = outbounds.filter(outbound =>
    outbound && SINGBOX_NODE_TYPES.includes(outbound.type)
    && typeof outbound.tag === 'string' && outbound.tag.trim()
    && typeof outbound.server === 'string' && outbound.server.trim()
    && Number.isFinite(Number(outbound.server_port)));
  if (!nodes.length) return null;
  const names = dedupeNames(nodes.map(node => renameEnzonicNode(node.tag)));
  const renamed = nodes.map((node, index) => {
    const copy = { ...node, tag: names[index], server_port: Number(node.server_port) };
    delete copy.detour;
    return copy;
  });
  return { names, outbounds: renamed };
}

let moduleCache = new Map();
let negativeCache = new Map();

export function resetEnzonicCaches() {
  moduleCache = new Map();
  negativeCache = new Map();
}

function cacheKey(url, format) {
  return createHash('sha256').update(url + '\n' + format).digest('hex');
}

function formatUrl(rawUrl, format) {
  const url = new URL(rawUrl);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Enzonic 订阅链接协议无效');
  url.searchParams.set('format', format);
  return url.toString();
}

// 拉取并解析 Enzonic 节点。config: { enzonicEnabled, enzonicSubUrl }；
// format: 'clash' | 'singbox'；deps: { fetchImpl, kv, now, resetCache }。
// 返回 parse 结果或 null（未开启/链接空/失败一律 null，绝不抛错）。
export async function resolveEnzonicNodes(config = {}, format = 'clash', deps = {}) {
  try {
    if (deps.resetCache) resetEnzonicCaches();
    if (!TRUTHY(config.enzonicEnabled)) return null;
    const rawUrl = String(config.enzonicSubUrl || '').trim();
    if (!rawUrl) return null;
    const now = deps.now || Date.now();
    const key = cacheKey(rawUrl, format);

    const hit = moduleCache.get(key);
    if (hit && now - hit.at < ENZONIC_CACHE_TTL_MS) return hit.value;
    const negativeAt = negativeCache.get(key);
    if (negativeAt && now - negativeAt < ENZONIC_NEGATIVE_CACHE_TTL_MS) return null;

    const kv = deps.kv || null;
    const kvKey = 'cfd:enzonic:v1:' + key;
    if (kv && typeof kv.get === 'function') {
      try {
        const raw = await kv.get(kvKey);
        if (raw) {
          const entry = JSON.parse(raw);
          if (entry && typeof entry.text === 'string' && now - (Number(entry.at) || 0) < ENZONIC_CACHE_TTL_MS) {
            const value = format === 'singbox' ? parseEnzonicSingbox(entry.text) : parseEnzonicClash(entry.text);
            if (value) {
              moduleCache.set(key, { at: Number(entry.at) || now, value });
              return value;
            }
          }
        }
      } catch { /* KV 读失败按未命中继续拉取 */ }
    }

    let text = null;
    try {
      const fetchImpl = deps.fetchImpl || globalThis.fetch;
      const response = await fetchImpl(formatUrl(rawUrl, format), {
        headers: { 'User-Agent': 'CFDirect' },
        signal: AbortSignal.timeout(ENZONIC_FETCH_TIMEOUT_MS)
      });
      if (!response || !response.ok) throw new Error('Enzonic 订阅拉取 HTTP ' + (response ? response.status : '无响应'));
      text = await response.text();
    } catch (error) {
      negativeCache.set(key, now);
      console.warn('[cfdirect] Enzonic 订阅拉取失败，本轮省略该组:', error.message);
      return null;
    }

    const value = format === 'singbox' ? parseEnzonicSingbox(text) : parseEnzonicClash(text);
    if (!value) {
      negativeCache.set(key, now);
      console.warn('[cfdirect] Enzonic 订阅解析无节点，本轮省略该组');
      return null;
    }
    moduleCache.set(key, { at: now, value });
    negativeCache.delete(key);
    if (kv && typeof kv.put === 'function') {
      try { await kv.put(kvKey, JSON.stringify({ at: now, text }), { expirationTtl: 7200 }); }
      catch { /* KV 写失败不影响本次结果 */ }
    }
    return value;
  } catch (error) {
    console.warn('[cfdirect] Enzonic 解析异常，本轮省略该组:', error.message);
    return null;
  }
}
