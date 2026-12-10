# CFDirect

**直连优先、自动降级、断连可解释**的 Cloudflare 代理：byJoey/cfnew 精简内核 × 运维控制台面板。单人自用，全部跑在 Cloudflare 免费版上（Workers + KV，自定义域名接入——`workers.dev` 在中国被墙）。

立项背景与完整设计：[DESIGN.md](./DESIGN.md)。与同类项目的区别：

- **出口策略引擎（`eg=auto`，默认）**：每条连接先直连，失败自动降级到 ProxyIP 池；直连失败的目标进负缓存（10 分钟）不再反复撞墙；ProxyIP 候选带健康分与熔断，全池熔断时 fail-open 不堵死用户。降级链总预算：单次建连总时限 4 秒、最多 4 个候选。
- **断连可观测**：内核维护连接与断开计数（`/<UUID>/stats`），五类断开原因全部计数，面板仪表盘第一屏展示（当前实例窗口，非全量）。
- **CPU 守卫三档（`cpuGuard`）**：`off` / `monitor`（默认，只统计「若开启保护会被切断」的连接，**不断开**）/ `protect`。免费版 10ms CPU 上限下，先看清再决定砍不砍。
- **面板**：原研哉设计体系 v2.2（暖白底、墨字、朱红单点强调、宋体展示标题、深色模式跟随系统），左侧导航运维控制台；简体中文 + English；订阅二维码与移动端适配。

## 节点体系（现行）

| 家族 | 规模 | 说明 |
|---|---|---|
| ⭐ 主力组 | 13 | 优选域名-01（钉住入口）+ 10 国 rg + 2 个 UR 住宅；clash 与 vg 两份订阅的第一组 |
| 优选域名桶 | 43 | 渲染时 DoH 解析为 IP 下发（SNI 保域名），单轮 DoH 预算 24 |
| 国家经典节点 | 25 区 × 8 | 海外反代 IP 入口，出口国家较真、入口较慢 |
| rg 节点 | 10 国 | 统一入口域名 + 路径 `/rg-XX/`，降级时按国选 ProxyIP 池；直连成功时出口国家不保证 |
| UR 住宅节点 | 德/加各 1 | URnetwork 住宅出口，自托管于免费机经 CF Tunnel 接入；宿主机 8 小时运行上限 + 约 2 小时冷却，周期性断连属预期 |
| 家宽链式（vg） | 约 67 | VPNGate 志愿者家宽节点，经 CF 节点 dialer 前置；独立订阅 `?target=vg` |
| WARP / MASQUE | 按需 | 面板侧生成，凭据由用户提供，不自动注册 |

订阅格式：clash / sing-box / base64 / vg（家宽链式）。客户端：自研 Vessel（mihomo 内核）、Karing（sing-box 内核）。

## 配额（当前首要约束）

免费版全账号 10 万请求/日。2026-11-10 实测 `cfdirect-core` 单日 99,288 次（占全账号 96.4%），已贴顶；近三日（12-08~12-10）core 约 45k–53k/日，账号总量 48k–72k/日（第二大消耗为同账号其他项目）。归因与口径见 [USAGE_ATTRIBUTION_20261110.md](./USAGE_ATTRIBUTION_20261110.md)。

请求经济性要点：客户端 url-test 探测是可观消耗源——自动选择组 120 节点 × 5 分钟一轮即约 3.5 万次/日量级。2026-12-10 起订阅模板探测间隔统一放宽（clash 自动选择/CF直连 1800s + lazy、sing-box urltest 30m），拨号失败时客户端仍会即时重测。

## 结构

```
core/    精简内核（单文件 _worker.js）：代理转发 + KV 配置 + 出口策略 + stats
panel/   独立面板：订阅生成、优选引擎、配置管理、仪表盘
scripts/ 部署脚本、内核验证 harness、出口探针
ember-iteration-20261210/  2026-12-10 Ember 1.1 全面审计的提示包与原文
```

## 测试

```bash
cd panel && npm test            # 面板套件（201 项，2026-11-29 口径）
node scripts/verify-kernel.mjs  # 内核 harness（73 项）
```

特征→测试映射与已知覆盖盲区见 [TESTING.md](./TESTING.md)。

## 报告索引

| 文件 | 日期 | 状态 |
|---|---|---|
| DESIGN.md | 2026-10-25 立项，附录更新至 2026-12-10 | 现行 |
| KERNEL_REPORT.md | 2026-10-25 | 立项期记录 |
| PANEL_REPORT.md | 2026-10-25 | 立项期记录 |
| DEPLOY_REPORT.md | 2026-10-25 | 立项期记录 |
| PROBE_REPORT.md | 2026-10-25 | 探针结论（VM 出口探针无判别力） |
| COUNTRY_NODES_REPORT.md | 2026-10-26 起，含补记 | 现行 |
| RG_PANEL_REPORT.md | 2026-10-26 | 现行 |
| RG_EGRESS_REPORT.md | 2026-10-26 | **池优先语义已被推翻**，以补记与 DESIGN 附录为准 |
| IP_FORM_REPORT.md | 2026-10-27 | 现行（方案 A） |
| USAGE_ATTRIBUTION_20261110.md | 2026-11-11 | 现行（配额归因） |
| DEPLOYED.md | — | 线上标识与口令，gitignored，永不入仓 |

## 来源与署名

本项目是二次开发，不是完全原创：

- `core/_worker.js` 与 `panel/` 基底来自 **byJoey** 的 [cfnew](https://github.com/byJoey/cfnew)（core-only 分支）与 [cfnew-panel](https://github.com/byJoey/cfnew-panel)，经 [CFusion](https://github.com/original0211/CFusion) 的 CPU 热路径优化、ProxyIP 总预算与面板工程化后，在此继续迭代。其许可要求衍生版本保留来源与署名——原件许可见 `panel/LICENSE`，署名见 `panel/NOTICE.md` 与根目录 `NOTICE.md`。
- 优选引擎逻辑（wetest 源、筛选、自动池）移植自 **PAICNI/CFNext** 及自有改进 fork。

## 本地运行面板

```bash
cd panel
npm start   # Node 22+，默认监听 127.0.0.1:3100
npm test    # 自带测试套件
```
