// CFDirect UR 托管代理节点单测：urUsProxyEnabled + urUsProxyHost 时
// clash 追加 type:http + tls 节点并进 ⭐ 主力组（UR 住宅之后）、sing-box
// 追加 type:http 出站进 select；节点名写死出口国家（边缘主机名 by-<cc>
// 是接入点位置、与出口国家无关）；关闭或无主机时完全不出现。
// 主机用假 token 形态，真实 token 主机名只存线上 KV、永不入仓。
import assert from 'node:assert/strict';
import test from 'node:test';

import { createSubscriptionEngine } from '../engine.mjs';

const UUID = '351c9981-04b6-4103-aa4b-864aa9c91469';
const UR_UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const BASE = { ae: 'yes', epd: 'no', epi: 'yes', egi: 'no', ena: 'no', ev: 'yes', yx: '104.16.1.1:443#手填节点' };
const US_HOST = 'faketoken.by-us-xxx-1-edge-1.bringyour.com';
const CA_HOST = 'faketoken.by-ca-xxx-1-edge-1.bringyour.com';
const US_ON = { ...BASE, urUsProxyEnabled: 'yes', urUsProxyHost: US_HOST, urUsProxyPort: '7143' };
const CA_ON = { ...BASE, urUsProxyEnabled: 'yes', urUsProxyHost: CA_HOST, urUsProxyPort: '7143' };
const UR_ON = { ...US_ON, urEnabled: 'yes', urUuid: UR_UUID, urDeHost: 'urde.brodydung.eu.org', urCaHost: 'urca.brodydung.eu.org' };
const 节点名 = '🇨🇦 加拿大代理-UR';

const sub = async (config, target) => {
  const engine = createSubscriptionEngine(config, UUID);
  const response = await engine.subscribe(new Request('https://worker.example/' + UUID + '/sub?target=' + target));
  assert.equal(response.status, 200);
  return response.text();
};
const 注入解析 = async fn => {
  globalThis.__CFDIRECT_DNS_DEPS__ = { resolve: async () => null };
  try { return await fn(); } finally { delete globalThis.__CFDIRECT_DNS_DEPS__; }
};

test('引擎默认值：UR 托管代理三键', () => {
  const defaults = createSubscriptionEngine({}, UUID).defaults;
  assert.equal(defaults.urUsProxyEnabled, 'no');
  assert.equal(defaults.urUsProxyHost, '');
  assert.equal(defaults.urUsProxyPort, '7143');
});

test('clash：http 节点字段完整且进 ⭐ 主力组', async () => {
  await 注入解析(async () => {
    const yaml = await sub(US_ON, 'clash');
    assert.ok(yaml.includes(`- name: "${节点名}"`), '应出现加拿大代理节点');
    const 块 = yaml.split(`- name: "${节点名}"`)[1].split('\n\n')[0];
    assert.ok(块.includes('type: http'), '类型应为 http');
    assert.ok(块.includes(`server: "${US_HOST}"`), 'server 应为配置主机');
    assert.ok(块.includes('port: 7143'), '端口应为 7143');
    assert.ok(块.includes('tls: true'), '应发 tls: true');
    assert.ok(块.includes(`servername: "${US_HOST}"`), 'SNI 应为配置主机');
    assert.ok(!块.includes('uuid:'), 'http 节点不应有 uuid');
    assert.ok(!块.includes('ws-opts'), 'http 节点不应有 ws-opts');
    const 主力段 = yaml.split('- name: "⭐ 主力"')[1].split('proxy-groups:')[0];
    assert.ok(主力段.includes(`- "${节点名}"`), '⭐ 主力应含加拿大代理节点');
  });
});

test('clash：与 UR 住宅同开时 ⭐ 主力尾序为 德住宅/加住宅/加代理', async () => {
  await 注入解析(async () => {
    const yaml = await sub(UR_ON, 'clash');
    const 主力段 = yaml.split('- name: "⭐ 主力"')[1].split('- name: "🚀 节点选择"')[0];
    const 德 = 主力段.indexOf('🇩🇪 德国住宅-UR');
    const 加 = 主力段.indexOf('🇨🇦 加拿大住宅-UR');
    const 美 = 主力段.indexOf(节点名);
    assert.ok(德 >= 0 && 加 > 德 && 美 > 加, '主力尾序应为 德国住宅 → 加拿大住宅 → 加拿大代理');
  });
});

test('singbox：http 出站字段完整、无 password、进 select', async () => {
  await 注入解析(async () => {
    const data = JSON.parse(await sub(US_ON, 'singbox'));
    const out = data.outbounds.find(o => o.type === 'http');
    assert.ok(out, '应有 http 出站');
    assert.equal(out.tag, 节点名);
    assert.equal(out.server, US_HOST);
    assert.equal(out.server_port, 7143);
    assert.equal(out.tls.enabled, true);
    assert.equal(out.tls.server_name, US_HOST);
    assert.ok(!('password' in out), 'http 出站不应有 password');
    assert.ok(!('uuid' in out), 'http 出站不应有 uuid');
    assert.ok(!('transport' in out), 'http 出站不应有 transport');
    const select = data.outbounds.find(o => o.tag === 'select');
    assert.ok(select.outbounds.includes(节点名), 'select 应含加拿大代理节点');
  });
});

test('关闭 / 无主机：clash 与 singbox 均不出现', async () => {
  await 注入解析(async () => {
    for (const config of [BASE, { ...BASE, urUsProxyEnabled: 'no', urUsProxyHost: US_HOST }, { ...BASE, urUsProxyEnabled: 'yes', urUsProxyHost: '' }]) {
      const yaml = await sub(config, 'clash');
      assert.ok(!yaml.includes(节点名), 'clash 不得出现加拿大代理节点');
      assert.ok(!yaml.includes(US_HOST), 'clash 不得出现托管代理主机');
      const data = JSON.parse(await sub(config, 'singbox'));
      assert.ok(!data.outbounds.some(o => o.type === 'http'), 'singbox 不得出现 http 出站');
    }
  });
});

test('clash：边缘主机名国家码不影响节点名（by-ca 主机同名）', async () => {
  await 注入解析(async () => {
    const yaml = await sub({ ...CA_ON, urEnabled: 'yes', urUuid: UR_UUID, urDeHost: 'urde.brodydung.eu.org', urCaHost: 'urca.brodydung.eu.org' }, 'clash');
    assert.ok(yaml.includes('- name: "🇨🇦 加拿大代理-UR"'), '应出现加拿大代理节点');
    const 主力段 = yaml.split('- name: "⭐ 主力"')[1].split('- name: "🚀 节点选择"')[0];
    const 加住宅 = 主力段.indexOf('🇨🇦 加拿大住宅-UR');
    const 加代理 = 主力段.indexOf('🇨🇦 加拿大代理-UR');
    assert.ok(加住宅 >= 0 && 加代理 > 加住宅, '主力尾序应为 加拿大住宅 → 加拿大代理');
    const data = JSON.parse(await sub(CA_ON, 'singbox'));
    const out = data.outbounds.find(o => o.type === 'http');
    assert.equal(out.tag, '🇨🇦 加拿大代理-UR');
    assert.equal(out.server, CA_HOST);
  });
});
