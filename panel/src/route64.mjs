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
// 中转变体（2026-12-19 二改）：Brody 国内直连东京 UDP 打不开；一改
// dialer-proxy 经 Enzonic Trojan 链式拨号，官方 mihomo 1.19.35 VPS
// 实测通，但 Vessel 内置 fork 报 read packet: read addr error。二改绕开
// 链式拨号：法兰克福 VPS socat UDP 中继（43.131.39.104:23713 →
// 84.75.178.7:23713，systemd route64-udp-relay），中转节点只是换
// endpoint 的普通 WG 节点（roadwarrior 服务端学源地址，透明转发）。
// VPS 回环经中继实测握手+YouTube 200（2026-12-19）。不再依赖 Enzonic
// 在场。
// 四改（2026-12-19 Brody 点选）：只发中转单节点、撤直连。直连+中转
// 同密钥同地址双 peer 同场会互抢东京服务端会话（服务端一个 peer 只认
// 一个当前 endpoint，直连握手包到达即抢走会话，中转保活包无回包——
// 23:05 抓包实证）；直连国内已证不通。直连常量/代码保留备查，勿恢复
// 双发；要恢复直连须先给它独立密钥（第二条隧道）。
// 节点名 2026-12-19 三改「·中转」→「-中转」：旧名在 Vessel 攒了
// 测速失败历史，刷新订阅后组内不显示（疑隐藏超时代理按名藏节点，
// computeHideTimeout）；新名无历史记录。服务端订阅与官方 mihomo
// 双节点均正常，勿改回旧名。
export const ROUTE64_RELAY_NODE_NAME = '🇯🇵 Route64东京-中转';
export const ROUTE64_RELAY_SERVER = '43.131.39.104';
export const ROUTE64_RELAY_PORT = 23713;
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
  const clashLine = (name, server, port) => '  - {name: ' + JSON.stringify(name)
      + ', type: wireguard, server: ' + server
      + ', port: ' + port
      + ', ipv6: ' + JSON.stringify(ROUTE64_ADDRESS.split('/')[0])
      + ', private-key: ' + JSON.stringify(privateKey)
      + ', public-key: ' + JSON.stringify(ROUTE64_PUBLIC_KEY)
      + ', allowed-ips: ["::/0"], udp: true, mtu: ' + ROUTE64_MTU
      + ', persistent-keepalive: ' + ROUTE64_KEEPALIVE
      + '}';
  // sing-box 现行 schema：WireGuard 是 endpoints[] 一员（非 outbound），
  // tag 进主 selector 即可选（官方文档 configuration/endpoint/wireguard）；
  // 中转版仅 peer 地址换 VPS UDP 中继，无 detour。
  const singboxEndpoint = (tag, server, port) => ({
    type: 'wireguard',
    tag,
    mtu: ROUTE64_MTU,
    address: [ROUTE64_ADDRESS],
    private_key: privateKey,
    peers: [{
      address: server,
      port,
      public_key: ROUTE64_PUBLIC_KEY,
      allowed_ips: ['::/0'],
      persistent_keepalive_interval: ROUTE64_KEEPALIVE
    }]
  });
  // 只发中转单节点（四改，见上）：name/clashLine/singboxEndpoint 即中转，
  // 直连（ROUTE64_SERVER）不渲染，避免同密钥双 peer 互抢会话。
  return {
    name: ROUTE64_RELAY_NODE_NAME,
    relayName: ROUTE64_RELAY_NODE_NAME,
    clashLine: clashLine(ROUTE64_RELAY_NODE_NAME, ROUTE64_RELAY_SERVER, ROUTE64_RELAY_PORT),
    relayClashLine: clashLine(ROUTE64_RELAY_NODE_NAME, ROUTE64_RELAY_SERVER, ROUTE64_RELAY_PORT),
    singboxEndpoint: singboxEndpoint(ROUTE64_RELAY_NODE_NAME, ROUTE64_RELAY_SERVER, ROUTE64_RELAY_PORT),
    relaySingboxEndpoint: singboxEndpoint(ROUTE64_RELAY_NODE_NAME, ROUTE64_RELAY_SERVER, ROUTE64_RELAY_PORT)
  };
}
