// CFDirect 单测：仪表盘 UR 隧道状态（只读检查、60s 缓存、短超时、fail-soft）。
import assert from 'node:assert/strict';
import test from 'node:test';

import { checkUrStatus, resetUrStatusCache } from '../ur-status.mjs';

const CONFIG = {
  urEnabled: 'yes',
  urDeHost: 'urde.example.org',
  urCaHost: 'urca.example.org'
};

test('checkUrStatus：未开启或主机未配置时返回 null 且不拉取', async () => {
  resetUrStatusCache();
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response(null, { status: 200 }); };
  assert.equal(await checkUrStatus({ ...CONFIG, urEnabled: 'no' }, { fetchImpl, validate: false }), null);
  assert.equal(await checkUrStatus({ ...CONFIG, urCaHost: '' }, { fetchImpl, validate: false }), null);
  assert.equal(await checkUrStatus({ ...CONFIG, urDeHost: 'not a host' }, { fetchImpl, validate: false }), null);
  assert.equal(calls, 0);
});

test('checkUrStatus：任意 HTTP 响应为通、网络错误为断，60s 内走缓存', async () => {
  resetUrStatusCache();
  let calls = 0;
  const fetchImpl = async url => {
    calls++;
    if (String(url).includes('urde.')) return new Response(null, { status: 404 });
    throw new Error('tunnel down');
  };
  const first = await checkUrStatus(CONFIG, {
    fetchImpl,
    validate: false,
    now: Date.parse('2026-12-11T00:00:00.000Z')
  });
  assert.deepEqual(first, {
    enabled: true,
    checkedAt: '2026-12-11T00:00:00.000Z',
    de: { host: 'urde.example.org', up: true },
    ca: { host: 'urca.example.org', up: false }
  });
  assert.equal(calls, 2);

  const cached = await checkUrStatus(CONFIG, {
    fetchImpl,
    validate: false,
    now: Date.parse('2026-12-11T00:00:30.000Z')
  });
  assert.equal(cached, first, '60s 内应返回同一缓存结果');
  assert.equal(calls, 2, '缓存期内不应重复检查');

  const refreshed = await checkUrStatus(CONFIG, {
    fetchImpl,
    validate: false,
    now: Date.parse('2026-12-11T00:01:00.000Z')
  });
  assert.equal(refreshed.checkedAt, '2026-12-11T00:01:00.000Z');
  assert.equal(calls, 4, '满 60s 后应重新检查');
});

test('checkUrStatus：并发检查共享同一次探测', async () => {
  resetUrStatusCache();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    await new Promise(resolve => setTimeout(resolve, 20));
    return new Response(null, { status: 200 });
  };
  const [a, b] = await Promise.all([
    checkUrStatus(CONFIG, { fetchImpl, validate: false }),
    checkUrStatus(CONFIG, { fetchImpl, validate: false })
  ]);
  assert.equal(a, b);
  assert.equal(calls, 2, '两台主机各探一次，并发调用不重复');
});

test('checkUrStatus：单主机超时判断且不拖住整体结果', async () => {
  resetUrStatusCache();
  const fetchImpl = async url => {
    if (String(url).includes('urde.')) return new Promise(() => {});
    return new Response(null, { status: 200 });
  };
  const started = Date.now();
  const status = await checkUrStatus(CONFIG, { fetchImpl, validate: false, timeoutMs: 20 });
  assert.equal(status.de.up, false);
  assert.equal(status.ca.up, true);
  assert.ok(Date.now() - started < 1000, '超时检查应快速返回');
});

test('checkUrStatus：默认先做公网地址校验，解析到私网时判断', async () => {
  resetUrStatusCache();
  const calls = [];
  const fetchImpl = async url => {
    calls.push(String(url));
    if (String(url).includes('cloudflare-dns.com')) {
      return Response.json({ Answer: [{ type: 1, data: '192.168.1.10' }] });
    }
    return new Response(null, { status: 200 });
  };
  const status = await checkUrStatus(CONFIG, { fetchImpl });
  assert.equal(status.de.up, false);
  assert.equal(status.ca.up, false);
  assert.ok(calls.every(url => url.includes('cloudflare-dns.com')), '私网解析结果不得继续直连隧道主机');
});
