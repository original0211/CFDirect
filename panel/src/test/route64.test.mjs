// CFDirect Route64 备用节点单测：route64Enabled + route64PrivateKey 时
// 「🇯🇵 Route64东京-中转」单节点挂（直连已撤，同密钥双 peer 互抢） ⭐ 主力尾部（clash/vg）/ 主 selector
// （singbox endpoints）；关闭/无钥/坏钥一律省略且输出逐字不变。私钥全用
// 假 fixture，真实值只存线上 KV。
import assert from 'node:assert/strict';
import test from 'node:test';

import { createSubscriptionEngine } from '../engine.mjs';
import { ROUTE64_GROUP_NAME, ROUTE64_NODE_NAME, ROUTE64_PROBE_URL, ROUTE64_RELAY_NODE_NAME, ROUTE64_RELAY_SERVER, resolveRoute64Node } from '../route64.mjs';

const UUID = '351c9981-04b6-4103-aa4b-864aa9c91469';
const BASE = { ae: 'yes', epd: 'no', epi: 'yes', egi: 'no', ena: 'no', ev: 'yes', jk: 'yes', yx: '104.16.1.1:443#手填节点' };
const FAKE_KEY = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const ON = { ...BASE, route64Enabled: 'yes', route64PrivateKey: FAKE_KEY };

function 家宽清单() {
  const cfg = a => Buffer.from(['client', 'dev tun', 'proto tcp', 'remote ' + a + ' 1194', 'cipher AES-128-CBC', 'auth SHA1', '<ca>', '-----BEGIN CERTIFICATE-----', 'CA', '-----END CERTIFICATE-----', '</ca>', '<cert>', '-----BEGIN CERTIFICATE-----', 'CERT', '-----END CERTIFICATE-----', '</cert>', '<key>', '-----BEGIN PRIVATE KEY-----', 'KEY', '-----END PRIVATE KEY-----', '</key>', ''].join('\n'), 'utf8').toString('base64');
  const row = ['vpn-1', '203.0.113.10', '100', '10', '5000000', 'JP', 'JP', '1', '100', '1', '1000', '2w', 'op', '', cfg('203.0.113.10')].join(',');
  return ['*vpn_servers', '#HostName,IP,Score,Ping,Speed,CountryLong,CountryShort,NumVpnSessions,Uptime,TotalUsers,TotalTraffic,LogType,Operator,Message,OpenVPN_ConfigData_Base64', row, '*'].join('\n');
}

async function 注入环境(fn) {
  const 原fetch = globalThis.fetch;
  globalThis.__CFDIRECT_DNS_DEPS__ = { resolve: async () => null };
  globalThis.fetch = async () => new Response(家宽清单(), { status: 200 });
  try { return await fn(); } finally {
    globalThis.fetch = 原fetch;
    delete globalThis.__CFDIRECT_DNS_DEPS__;
  }
}

const sub = async (config, target) => {
  const engine = createSubscriptionEngine(config, UUID);
  const response = await engine.subscribe(new Request('https://worker.example/' + UUID + '/sub?target=' + target));
  assert.equal(response.status, 200);
  return response.text();
};

function 主力成员(yaml) {
  const 段 = yaml.split('proxy-groups:')[1];
  const 组 = /- name: "⭐ 主力"\n    type: select\n    proxies:\n((?:      - .+\n)+)/.exec(段);
  if (!组) return null;
  return 组[1].trim().split('\n').map(行 => 行.replace(/^\s*-\s*"?/, '').replace(/"$/, ''));
}

test('引擎默认值：Route64 两键', () => {
  const defaults = createSubscriptionEngine({}, UUID).defaults;
  assert.equal(defaults.route64Enabled, 'no');
  assert.equal(defaults.route64PrivateKey, '');
});

test('resolveRoute64Node：关闭/无钥/坏钥 null，开启产出三件', () => {
  assert.equal(resolveRoute64Node({}), null);
  assert.equal(resolveRoute64Node({ route64Enabled: 'yes' }), null);
  assert.equal(resolveRoute64Node({ route64Enabled: 'yes', route64PrivateKey: 'bad' }), null);
  assert.equal(resolveRoute64Node({ route64Enabled: 'no', route64PrivateKey: FAKE_KEY }), null);
  const node = resolveRoute64Node({ route64Enabled: 'yes', route64PrivateKey: FAKE_KEY });
  assert.equal(node.name, ROUTE64_RELAY_NODE_NAME);
  assert.match(node.clashLine, /type: wireguard, server: 43\.131\.39\.104, port: 23713/);
  assert.ok(!node.clashLine.includes('84.75.178.7'));
  assert.match(node.clashLine, /allowed-ips: \["::\/0"\], udp: true, mtu: 1420, persistent-keepalive: 15/);
  // 本地 IPv6 地址须填 ipv6: 字段（mihomo WG 文档：ip=IPv4、ipv6=IPv6）
  assert.match(node.clashLine, /ipv6: "2a11:6c7:f49:e4c::2"/);
  assert.ok(!/, ip: /.test(node.clashLine));
  assert.equal(node.singboxEndpoint.type, 'wireguard');
  assert.deepEqual(node.singboxEndpoint.address, ['2a11:6c7:f49:e4c::2/64']);
  assert.equal(node.singboxEndpoint.peers[0].port, 23713);
  assert.deepEqual(node.singboxEndpoint.peers[0].allowed_ips, ['::/0']);
});

test('clash：开启含节点且主力尾部；关闭逐字不变', async () => {
  await 注入环境(async () => {
    const off = await sub(BASE, 'clash');
    const on = await sub(ON, 'clash');
    assert.ok(!off.includes('Route64'));
    assert.ok(on.includes('type: wireguard'));
    const members = 主力成员(on);
    assert.equal(members[members.length - 1], ROUTE64_GROUP_NAME);
    assert.ok(on.includes('url: ' + ROUTE64_PROBE_URL));
    const noKey = await sub({ ...BASE, route64Enabled: 'yes' }, 'clash');
    assert.equal(noKey, off);
  });
});

test('vg：开启含节点且主力尾部；关闭逐字不变', async () => {
  await 注入环境(async () => {
    const off = await sub(BASE, 'vg');
    const on = await sub(ON, 'vg');
    assert.ok(!off.includes('Route64'));
    assert.ok(on.includes('type: wireguard'));
    const members = 主力成员(on);
    // 主力尾部挂 IPv6 探针组而非裸节点（纯 IPv6 节点默认探针必超时）
    assert.equal(members[members.length - 1], ROUTE64_GROUP_NAME);
    assert.ok(on.includes('url: ' + ROUTE64_PROBE_URL));
    const noKey = await sub({ ...BASE, route64Enabled: 'yes', route64PrivateKey: '' }, 'vg');
    assert.equal(noKey, off);
  });
});

test('singbox：开启含 endpoint 且进主 selector；关闭逐字不变', async () => {
  await 注入环境(async () => {
    const off = await sub(BASE, 'singbox');
    const on = await sub(ON, 'singbox');
    assert.ok(!off.includes('Route64'));
    const parsed = JSON.parse(on);
    assert.equal(parsed.endpoints.length, 1);
    assert.equal(parsed.endpoints[0].tag, ROUTE64_RELAY_NODE_NAME);
    assert.ok(!on.includes(ROUTE64_NODE_NAME));
    const select = parsed.outbounds.find(o => o.tag === 'select');
    assert.ok(select.outbounds.includes(ROUTE64_RELAY_NODE_NAME));
    assert.ok(!select.outbounds.includes(ROUTE64_NODE_NAME));
    const noKey = await sub({ ...BASE, route64Enabled: 'yes' }, 'singbox');
    assert.equal(noKey, off);
  });
});

const ENZONIC_CLASH_FIXTURE = [
  'proxies:',
  '  - {name: "Europe 1 · Hysteria2", type: hysteria2, server: "eu1.example.invalid", port: 21401, password: "fakepassword", sni: "eu1.example.invalid", alpn: [h3]}',
  '  - {name: "Europe 1 · Trojan", type: trojan, server: "eu1.example.invalid", port: 21402, password: "fakepassword", udp: true, sni: "eu1.example.invalid", alpn: [h2]}',
  'proxy-groups:',
  '  - {name: Enzonic, type: select, proxies: [Auto]}',
  ''
].join('\n');
const ENZONIC_SINGBOX_FIXTURE = JSON.stringify({ outbounds: [
  { type: 'hysteria2', tag: 'Europe 1 · Hysteria2', server: 'eu1.example.invalid', server_port: 21401, password: 'fakepassword', tls: { enabled: true, server_name: 'eu1.example.invalid', alpn: ['h3'] } },
  { type: 'trojan', tag: 'Europe 1 · Trojan', server: 'eu1.example.invalid', server_port: 21402, password: 'fakepassword', tls: { enabled: true, server_name: 'eu1.example.invalid', alpn: ['h2'] } },
  { type: 'direct', tag: 'direct' }
]});
const BOTH_ON = { ...ON, enzonicEnabled: 'yes', enzonicSubUrl: 'https://proxy.example.invalid/sub/faketoken000' };

async function 注入Enzonic(fn) {
  globalThis.__CFDIRECT_ENZONIC_DEPS__ = {
    resetCache: true, kv: null,
    fetchImpl: async url => {
      if (globalThis.__CFDIRECT_ENZONIC_DEPS__) globalThis.__CFDIRECT_ENZONIC_DEPS__.resetCache = false;
      return new Response(String(url).includes('format=singbox') ? ENZONIC_SINGBOX_FIXTURE : ENZONIC_CLASH_FIXTURE, { status: 200 });
    }
  };
  try { return await 注入环境(fn); } finally { delete globalThis.__CFDIRECT_ENZONIC_DEPS__; }
}

test('中转：VPS UDP 中继 endpoint 常发（不依赖 Enzonic）、无 dialer-proxy/detour', async () => {
  await 注入环境(async () => {
    for (const target of ['clash', 'vg']) {
      const on = await sub(ON, target);
      assert.ok(on.includes('server: ' + ROUTE64_RELAY_SERVER + ', port: 23713'), target);
      assert.ok(on.includes(ROUTE64_RELAY_NODE_NAME), target);
      assert.ok(!on.split('\n').filter(l => l.includes('Route64')).some(l => l.includes('dialer-proxy')), target);
      assert.ok(!on.includes('Enzonic中转'), target);
      const 组段 = on.split('name: "' + ROUTE64_GROUP_NAME + '"')[1];
      assert.ok(组段.includes(ROUTE64_RELAY_NODE_NAME), target);
      // 直连已撤：全订阅不得出现直连名/直连 endpoint（双 peer 互抢）
      assert.ok(!on.includes(ROUTE64_NODE_NAME), target);
      assert.ok(!on.includes('84.75.178.7'), target);
    }
    const sb = JSON.parse(await sub(ON, 'singbox'));
    assert.equal(sb.endpoints.length, 1);
    assert.equal(sb.endpoints[0].tag, ROUTE64_RELAY_NODE_NAME);
    assert.equal(sb.endpoints[0].peers[0].address, ROUTE64_RELAY_SERVER);
    assert.equal(sb.endpoints[0].detour, undefined);
    const select = sb.outbounds.find(o => o.tag === 'select');
    assert.ok(select.outbounds.includes(ROUTE64_RELAY_NODE_NAME));
  });
});
