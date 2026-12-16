// CFDirect Enzonic 备用节点单测：enzonicEnabled + enzonicSubUrl 时渲染时
// 拉取 Enzonic 订阅，6 节点改名后以「♻️ Enzonic自动」url-test 组挂
// ⭐ 主力尾部（clash/vg，Brody 2026-12-17 定案放主力组）/ 主 selector
// （singbox）；不进 ♻️ 自动选择与经典规则组；disabled/链接空/拉取失败
// 一律省略且输出不变。订阅链接与节点凭据全用假 fixture，真实值只存线上 KV。
import assert from 'node:assert/strict';
import test from 'node:test';

import { createSubscriptionEngine } from '../engine.mjs';
import { parseEnzonicClash, parseEnzonicSingbox, renameEnzonicNode, resolveEnzonicNodes } from '../enzonic.mjs';

const UUID = '351c9981-04b6-4103-aa4b-864aa9c91469';
const BASE = { ae: 'yes', epd: 'no', epi: 'yes', egi: 'no', ena: 'no', ev: 'yes', jk: 'yes', yx: '104.16.1.1:443#手填节点' };
const FAKE_URL = 'https://proxy.example.invalid/sub/faketoken000';
const ON = { ...BASE, enzonicEnabled: 'yes', enzonicSubUrl: FAKE_URL };
const AUTO = '♻️ Enzonic自动';
const NAMES = [
  '🇫🇷 Enzonic欧洲·Reality', '🇫🇷 Enzonic欧洲·Hysteria2', '🇫🇷 Enzonic欧洲·Trojan',
  '🇺🇸 Enzonic北美·Reality', '🇺🇸 Enzonic北美·Hysteria2', '🇺🇸 Enzonic北美·Trojan'
];

const CLASH_FIXTURE = [
  'mixed-port: 7890',
  'proxies:',
  '  - {name: "Europe 1 · Reality", type: vless, server: "eu1.example.invalid", port: 21400, uuid: "00000000-1111-4222-8333-444444444444", network: tcp, udp: true, tls: true, flow: xtls-rprx-vision, servername: "www.microsoft.com", client-fingerprint: chrome, reality-opts: {public-key: "FAKEPUBLICKEY", short-id: "0123456789abcdef"}}',
  '  - {name: "Europe 1 · Hysteria2", type: hysteria2, server: "eu1.example.invalid", port: 21401, password: "fakepassword", up: "45 Mbps", down: "45 Mbps", obfs: salamander, obfs-password: "fakeobfs", sni: "eu1.example.invalid", alpn: [h3]}',
  '  - {name: "Europe 1 · Trojan", type: trojan, server: "eu1.example.invalid", port: 21402, password: "fakepassword", udp: true, sni: "eu1.example.invalid", alpn: [h2, http/1.1]}',
  '  - {name: "North America 1 · Reality", type: vless, server: "na1.example.invalid", port: 21400, uuid: "00000000-1111-4222-8333-444444444444", network: tcp, udp: true, tls: true, flow: xtls-rprx-vision, servername: "www.microsoft.com", client-fingerprint: chrome, reality-opts: {public-key: "FAKEPUBLICKEY2", short-id: "fedcba9876543210"}}',
  '  - {name: "North America 1 · Hysteria2", type: hysteria2, server: "na1.example.invalid", port: 21401, password: "fakepassword", up: "45 Mbps", down: "45 Mbps", obfs: salamander, obfs-password: "fakeobfs2", sni: "na1.example.invalid", alpn: [h3]}',
  '  - {name: "North America 1 · Trojan", type: trojan, server: "na1.example.invalid", port: 21402, password: "fakepassword", udp: true, sni: "na1.example.invalid", alpn: [h2, http/1.1]}',
  'proxy-groups:',
  '  - {name: Enzonic, type: select, proxies: [Auto]}',
  ''
].join('\n');

const SINGBOX_FIXTURE = JSON.stringify({
  outbounds: [
    { type: 'selector', tag: 'Enzonic', outbounds: ['Auto'] },
    { type: 'urltest', tag: 'Auto', outbounds: ['Europe 1 · Reality'] },
    { type: 'vless', tag: 'Europe 1 · Reality', server: 'eu1.example.invalid', server_port: 21400, uuid: '00000000-1111-4222-8333-444444444444', flow: 'xtls-rprx-vision', tls: { enabled: true, server_name: 'www.microsoft.com', reality: { enabled: true, public_key: 'FAKEPUBLICKEY', short_id: '0123456789abcdef' } } },
    { type: 'hysteria2', tag: 'Europe 1 · Hysteria2', server: 'eu1.example.invalid', server_port: 21401, password: 'fakepassword', obfs: { type: 'salamander', password: 'fakeobfs' }, tls: { enabled: true, server_name: 'eu1.example.invalid', alpn: ['h3'] } },
    { type: 'trojan', tag: 'Europe 1 · Trojan', server: 'eu1.example.invalid', server_port: 21402, password: 'fakepassword', tls: { enabled: true, server_name: 'eu1.example.invalid' } },
    { type: 'vless', tag: 'North America 1 · Reality', server: 'na1.example.invalid', server_port: 21400, uuid: '00000000-1111-4222-8333-444444444444', flow: 'xtls-rprx-vision', tls: { enabled: true, server_name: 'www.microsoft.com', reality: { enabled: true, public_key: 'FAKEPUBLICKEY2', short_id: 'fedcba9876543210' } } },
    { type: 'hysteria2', tag: 'North America 1 · Hysteria2', server: 'na1.example.invalid', server_port: 21401, password: 'fakepassword', tls: { enabled: true, server_name: 'na1.example.invalid', alpn: ['h3'] } },
    { type: 'trojan', tag: 'North America 1 · Trojan', server: 'na1.example.invalid', server_port: 21402, password: 'fakepassword', tls: { enabled: true, server_name: 'na1.example.invalid' } },
    { type: 'direct', tag: 'direct' }
  ]
});

function 家宽清单() {
  const cfg = a => Buffer.from(['client', 'dev tun', 'proto tcp', 'remote ' + a + ' 1194', 'cipher AES-128-CBC', 'auth SHA1', '<ca>', '-----BEGIN CERTIFICATE-----', 'CA', '-----END CERTIFICATE-----', '</ca>', '<cert>', '-----BEGIN CERTIFICATE-----', 'CERT', '-----END CERTIFICATE-----', '</cert>', '<key>', '-----BEGIN PRIVATE KEY-----', 'KEY', '-----END PRIVATE KEY-----', '</key>', ''].join('\n'), 'utf8').toString('base64');
  const row = [ 'vpn-1', '203.0.113.10', '100', '10', '5000000', 'JP', 'JP', '1', '100', '1', '1000', '2w', 'op', '', cfg('203.0.113.10') ].join(',');
  return ['*vpn_servers', '#HostName,IP,Score,Ping,Speed,CountryLong,CountryShort,NumVpnSessions,Uptime,TotalUsers,TotalTraffic,LogType,Operator,Message,OpenVPN_ConfigData_Base64', row, '*'].join('\n');
}

// 注入：DNS 不解析；fetch 按 URL 分发（Enzonic 假订阅 / 家宽清单）；
// 记录 Enzonic 拉取次数供缓存断言。kv 可选注入假 KV。
async function 注入环境(fn, { enzonicFetch, kv } = {}) {
  const 原fetch = globalThis.fetch;
  const 调用 = { enzonic: 0, urls: [] };
  globalThis.__CFDIRECT_DNS_DEPS__ = { resolve: async () => null };
  globalThis.__CFDIRECT_ENZONIC_DEPS__ = {
    resetCache: true,
    kv: kv || null,
    fetchImpl: async url => {
      // resetCache 只在首拉时生效，后续请求走真实缓存路径
      if (globalThis.__CFDIRECT_ENZONIC_DEPS__) globalThis.__CFDIRECT_ENZONIC_DEPS__.resetCache = false;
      调用.enzonic++;
      调用.urls.push(String(url));
      if (enzonicFetch) return enzonicFetch(url);
      return new Response(String(url).includes('format=singbox') ? SINGBOX_FIXTURE : CLASH_FIXTURE, { status: 200 });
    }
  };
  globalThis.fetch = async () => new Response(家宽清单(), { status: 200 });
  try { return await fn(调用); } finally {
    globalThis.fetch = 原fetch;
    delete globalThis.__CFDIRECT_DNS_DEPS__;
    delete globalThis.__CFDIRECT_ENZONIC_DEPS__;
  }
}

const sub = async (config, target) => {
  const engine = createSubscriptionEngine(config, UUID);
  const response = await engine.subscribe(new Request('https://worker.example/' + UUID + '/sub?target=' + target));
  assert.equal(response.status, 200);
  return response.text();
};

function 解析分组(yaml) {
  const 段 = yaml.split('proxy-groups:')[1].split('\nrule-providers:')[0].split('\nrules:')[0];
  const 组 = [];
  let 当前 = null;
  let 在成员区 = false;
  for (const 行 of 段.split('\n')) {
    const 组头 = /^  - name: "([^"]+)"/.exec(行);
    if (组头) { 当前 = { name: 组头[1], type: '', members: [], raw: [] }; 组.push(当前); 在成员区 = false; continue; }
    if (!当前) continue;
    当前.raw.push(行);
    const 类型 = /^    type: (\S+)/.exec(行);
    if (类型) { 当前.type = 类型[1]; continue; }
    if (/^    proxies:$/.test(行)) { 在成员区 = true; continue; }
    if (在成员区) {
      const 成员 = /^      - (?:(?:"([^"]+)")|(\S+))$/.exec(行);
      if (成员) 当前.members.push(成员[1] ?? 成员[2]);
    }
  }
  return 组;
}

test('引擎默认值：Enzonic 两键', () => {
  const defaults = createSubscriptionEngine({}, UUID).defaults;
  assert.equal(defaults.enzonicEnabled, 'no');
  assert.equal(defaults.enzonicSubUrl, '');
});

test('改名口径：欧洲/北美/未知前缀', () => {
  assert.equal(renameEnzonicNode('Europe 1 · Reality'), '🇫🇷 Enzonic欧洲·Reality');
  assert.equal(renameEnzonicNode('North America 1 · Trojan'), '🇺🇸 Enzonic北美·Trojan');
  assert.equal(renameEnzonicNode('Asia 1 · Reality'), 'Enzonic Asia 1 · Reality');
});

test('解析：clash flow 行只改 name、singbox 只取节点 outbound', () => {
  const clash = parseEnzonicClash(CLASH_FIXTURE);
  assert.deepEqual(clash.names, NAMES);
  assert.ok(clash.lines[0].includes('reality-opts: {public-key: "FAKEPUBLICKEY"'), '其余字段原样保留');
  assert.ok(!clash.lines.join('\n').includes('Europe 1'), '原名不得残留');
  const sb = parseEnzonicSingbox(SINGBOX_FIXTURE);
  assert.deepEqual(sb.names, NAMES);
  assert.equal(sb.outbounds.length, 6);
  assert.equal(parseEnzonicClash('proxies: []'), null);
  assert.equal(parseEnzonicSingbox('not json'), null);
});

test('clash：6 节点入 proxies、Enzonic自动挂主力尾、不进自动选择与经典组', async () => {
  await 注入环境(async 调用 => {
    const yaml = await sub(ON, 'clash');
    for (const 名称 of NAMES) assert.ok(yaml.includes(`name: "${名称}"`), '应出现 ' + 名称);
    const 组 = 解析分组(yaml);
    const 主力 = 组.find(g => g.name === '⭐ 主力');
    assert.ok(主力, '主力组应存在');
    assert.equal(主力.members.at(-1), AUTO, 'Enzonic自动应为主力尾成员');
    for (const 名称 of NAMES) assert.ok(!主力.members.includes(名称), 'Enzonic 节点不逐个进主力');
    const 自动组 = 组.find(g => g.name === AUTO);
    assert.equal(自动组.type, 'url-test');
    assert.deepEqual(自动组.members, NAMES);
    assert.ok(自动组.raw.some(l => l.includes('interval: 1800')));
    assert.ok(自动组.raw.some(l => l.includes('lazy: true')));
    assert.ok(自动组.raw.some(l => l.includes('tolerance: 50')));
    const 自动选择 = 组.find(g => g.name === '♻️ 自动选择');
    for (const 名称 of NAMES) assert.ok(!自动选择.members.includes(名称), '不进 ♻️ 自动选择');
    for (const 经典 of ['🌍 国外媒体', '📲 电报信息', '🤖 OpenAI', '🐟 漏网之鱼']) {
      const g = 组.find(x => x.name === 经典);
      for (const 名称 of NAMES) assert.ok(!g.members.includes(名称), 经典 + ' 不应含 Enzonic 节点');
      assert.ok(!g.members.includes(AUTO), 经典 + ' 不应含 Enzonic自动');
    }
    const 节点选择 = 组.find(g => g.name === '🚀 节点选择');
    assert.ok(!节点选择.members.includes(AUTO), '🚀 不单独加 Enzonic 组（经主力可达）');
    assert.ok(!yaml.includes('🟣'), '不得出现已取消的 🟣 备用组');
    assert.equal(调用.enzonic, 1);
    assert.ok(调用.urls[0].includes('format=clash'));
  });
});

test('clash：rg/UR 全缺席时 Enzonic 在场主力组仍存在且只有自动组', async () => {
  await 注入环境(async () => {
    const yaml = await sub({ ...ON, yx: '' }, 'clash');
    const 组 = 解析分组(yaml);
    const 主力 = 组.find(g => g.name === '⭐ 主力');
    assert.ok(主力, 'Enzonic 在场时主力组必须存在');
    assert.equal(主力.members.at(-1), AUTO);
  });
});

test('vg：Enzonic自动挂主力尾、⚪ 经主力可达、不进 CF直连', async () => {
  await 注入环境(async () => {
    const yaml = await sub(ON, 'vg');
    for (const 名称 of NAMES) assert.ok(yaml.includes(`name: "${名称}"`), '应出现 ' + 名称);
    const 组 = 解析分组(yaml);
    const 主力 = 组.find(g => g.name === '⭐ 主力');
    assert.ok(主力);
    assert.equal(主力.members.at(-1), AUTO);
    const 自动组 = 组.find(g => g.name === AUTO);
    assert.equal(自动组.type, 'url-test');
    assert.deepEqual(自动组.members, NAMES);
    const 节点选择 = 组.find(g => g.name === '⚪ 节点选择');
    assert.ok(!节点选择.members.includes(AUTO), '⚪ 不单独加 Enzonic 组');
    const 直连 = 组.find(g => g.name === '🟡 CF直连');
    if (直连) for (const 名称 of NAMES) assert.ok(!直连.members.includes(名称), '不进 🟡 CF直连');
  });
});

test('singbox：urltest 进主 selector、6 outbound 改名、不进自动选择与服务组', async () => {
  await 注入环境(async 调用 => {
    const data = JSON.parse(await sub(ON, 'singbox'));
    const 自动组 = data.outbounds.find(o => o.tag === AUTO);
    assert.equal(自动组.type, 'urltest');
    assert.equal(自动组.interval, '30m');
    assert.deepEqual(自动组.outbounds, NAMES);
    const select = data.outbounds.find(o => o.tag === 'select');
    assert.ok(select.outbounds.includes(AUTO), '主 selector 应含 Enzonic自动');
    for (const 名称 of NAMES) {
      assert.ok(data.outbounds.some(o => o.tag === 名称), '应有 outbound ' + 名称);
      assert.ok(!select.outbounds.includes(名称), 'Enzonic 节点不逐个进主 selector');
    }
    const 自动选择 = data.outbounds.find(o => o.tag === '♻️ 自动选择');
    for (const 名称 of NAMES) assert.ok(!自动选择.outbounds.includes(名称));
    const 媒体 = data.outbounds.find(o => o.tag === '🌍 国外媒体');
    for (const 名称 of NAMES) assert.ok(!媒体.outbounds.includes(名称));
    assert.ok(!data.outbounds.some(o => o.tag.includes('🟣')), '不得建 🟣 selector');
    assert.ok(调用.urls[0].includes('format=singbox'));
  });
});

test('disabled / 链接空：不拉取、输出无 Enzonic 且与未开逐字一致', async () => {
  await 注入环境(async 调用 => {
    const 基线clash = await sub(BASE, 'clash');
    for (const config of [BASE, { ...BASE, enzonicEnabled: 'no', enzonicSubUrl: FAKE_URL }, { ...BASE, enzonicEnabled: 'yes', enzonicSubUrl: '' }]) {
      assert.equal(await sub(config, 'clash'), 基线clash);
      const sb = await sub(config, 'singbox');
      assert.ok(!sb.includes('Enzonic'));
    }
    assert.equal(调用.enzonic, 0, 'disabled 时不得拉取');
  });
});

test('拉取失败 fail-open：订阅 200、无 Enzonic 组、与基线一致', async () => {
  await 注入环境(async () => {
    const 基线 = await sub(BASE, 'clash');
    const yaml = await sub(ON, 'clash');
    assert.equal(yaml, 基线);
    const sb = JSON.parse(await sub(ON, 'singbox'));
    assert.ok(!sb.outbounds.some(o => String(o.tag).includes('Enzonic')));
  }, { enzonicFetch: async () => { throw new Error('network down'); } });
  await 注入环境(async () => {
    const yaml = await sub(ON, 'clash');
    assert.ok(!yaml.includes(AUTO), 'HTTP 500 应省略该组');
  }, { enzonicFetch: async () => new Response('err', { status: 500 }) });
});

test('缓存：模块缓存与 KV 缓存命中不拉取', async () => {
  await 注入环境(async 调用 => {
    await sub(ON, 'clash');
    await sub(ON, 'clash');
    assert.equal(调用.enzonic, 1, '第二次应命中模块缓存');
  });
  // KV 预置新鲜条目：零拉取
  const store = new Map();
  let 拉取 = 0;
  const kv = {
    get: async k => store.get(k) ?? null,
    put: async (k, v) => { store.set(k, v); }
  };
  const config = { enzonicEnabled: 'yes', enzonicSubUrl: FAKE_URL };
  const fetchImpl = async () => { 拉取++; return new Response(CLASH_FIXTURE, { status: 200 }); };
  const first = await resolveEnzonicNodes(config, 'clash', { fetchImpl, kv, resetCache: true });
  assert.deepEqual(first.names, NAMES);
  assert.equal(拉取, 1);
  assert.equal(store.size, 1);
  assert.ok(![...store.keys()][0].includes('faketoken'), 'KV 键不得含订阅 token 明文');
  const second = await resolveEnzonicNodes(config, 'clash', {
    fetchImpl: async () => { 拉取++; throw new Error('不应拉取'); },
    kv, resetCache: true
  });
  assert.deepEqual(second.names, NAMES);
  assert.equal(拉取, 1, 'KV 命中应零拉取');
});
