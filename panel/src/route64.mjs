// CFDirect Route64 备用节点：Route64 免费东京 WireGuard 隧道（纯 IPv6，
// 固定 /56 前缀），以单个节点挂 ⭐ 主力组尾部（clash/vg）/ 主 selector
// （singbox）。endpoint/公钥/客户端地址非秘密、写死代码；私钥是凭据，
// 只从配置 route64PrivateKey 读，代码不内置真实值。fail-open：未开启/
// 私钥空/格式非法一律返回 null，订阅照常生成、只是没有该节点。
export const ROUTE64_NODE_NAME = '🇯🇵 Route64东京-WG';
// 纯 IPv6 节点单独成组：组探针用 IPv6 可达地址（ipv6.google.com 只解析
// AAAA，2026-12-19 curl -6 实测 generate_204 返回 204），否则客户端默认
// 探针 www.gstatic.com 解析出 IPv4 经隧道必超时、节点被标死。主力组挂
// 该组而非裸节点。mihomo ip-version 只影响节点 server 域名解析（官方
// 文档 config/proxies），server 是 IP 字面量时不适用，故不用。
export const ROUTE64_GROUP_NAME = '🇯🇵 Route64东京';
// 中转变体（2026-12-19 Brody 国内直连 UDP 打不开后加）：同参数 WG 节点
// 加 dialer-proxy 指向 ♻️ Enzonic中转 组（仅 Enzonic Trojan 成员），WG
// 的 UDP 经 Trojan 转发到东京 endpoint。2026-12-19 VPS mihomo 1.19.35
// 实测：dialer 指向 ♻️ Enzonic自动（url-test 选中 Reality）握手 EOF、
// 直填 Hy2 握手无响应、VLESS-WS 超时，唯 Trojan 承载通（欧洲 2765ms、
// Trojan 组 2940ms、经中转 YouTube 200）——故中转组只收 Trojan。
// mihomo 官方 WG 文档列 dialer-proxy 且可填 proxy-group。sing-box
// endpoint 同理 detour 指向 ♻️ Enzonic中转 urltest。仅 Enzonic 本轮
// 在场时渲染（engine/singbox 门控），缺席则不发、输出逐字不变。
export const ROUTE64_RELAY_NODE_NAME = '🇯🇵 Route64东京·中转';
export const ROUTE64_RELAY_VIA = '♻️ Enzonic中转';
export const ROUTE64_PROBE_URL = 'https://ipv6.google.com/generate_204';

const ROUTE64_SERVER = '84.75.178.7';
const ROUTE64_PORT = 23713;
const ROUTE64_PUBLIC_KEY = 'Ja55V7QY/Ml4uqgmeaYX3zehObY4gI8kli8F7b0Z4Wo=';
const ROUTE64_ADDRESS = '2a11:6c7:f49:e4c::2/64';
const ROUTE64_MTU = 1420;
const ROUTE64_KEEPALIVE = 15;

const TRUTHY = value => ['yes', 'true', '1', 'on'].includes(String(value ?? '').trim().toLowerCase());
// WireGuard 私钥为 32 字节 base64（44 字符、单 = 结尾）。
const KEY_PATTERN = /^[A-Za-z0-9+/]{43}=$/;

export function resolveRoute64Node(config = {}) {
  if (!TRUTHY(config.route64Enabled)) return null;
  const privateKey = String(config.route64PrivateKey || '').trim();
  if (!KEY_PATTERN.test(privateKey)) return null;
  const clashLine = name => '  - {name: ' + JSON.stringify(name)
      + ', type: wireguard, server: ' + ROUTE64_SERVER
      + ', port: ' + ROUTE64_PORT
      + ', ipv6: ' + JSON.stringify(ROUTE64_ADDRESS.split('/')[0])
      + ', private-key: ' + JSON.stringify(privateKey)
      + ', public-key: ' + JSON.stringify(ROUTE64_PUBLIC_KEY)
      + ', allowed-ips: ["::/0"], udp: true, mtu: ' + ROUTE64_MTU
      + ', persistent-keepalive: ' + ROUTE64_KEEPALIVE
      + (name === ROUTE64_RELAY_NODE_NAME ? ', dialer-proxy: ' + JSON.stringify(ROUTE64_RELAY_VIA) : '')
      + '}';
  // sing-box 现行 schema：WireGuard 是 endpoints[] 一员（非 outbound），
  // tag 进主 selector 即可选（官方文档 configuration/endpoint/wireguard）；
  // endpoint 支持 detour 指向 outbound tag（中转版指向 Enzonic 自动组）。
  const singboxEndpoint = (tag, detour) => ({
    type: 'wireguard',
    tag,
    ...(detour ? { detour } : {}),
    mtu: ROUTE64_MTU,
    address: [ROUTE64_ADDRESS],
    private_key: privateKey,
    peers: [{
      address: ROUTE64_SERVER,
      port: ROUTE64_PORT,
      public_key: ROUTE64_PUBLIC_KEY,
      allowed_ips: ['::/0'],
      persistent_keepalive_interval: ROUTE64_KEEPALIVE
    }]
  });
  return {
    name: ROUTE64_NODE_NAME,
    relayName: ROUTE64_RELAY_NODE_NAME,
    clashLine: clashLine(ROUTE64_NODE_NAME),
    relayClashLine: clashLine(ROUTE64_RELAY_NODE_NAME),
    singboxEndpoint: singboxEndpoint(ROUTE64_NODE_NAME, null),
    relaySingboxEndpoint: singboxEndpoint(ROUTE64_RELAY_NODE_NAME, ROUTE64_RELAY_VIA)
  };
}
