# 测试映射（2026-12-10 建，源于 Ember 1.1 审计发现 3/4/5）

## 入口

```bash
cd panel && npm test            # 面板套件，201 项（2026-11-29 口径）
node scripts/verify-kernel.mjs  # 内核 harness，73 项（独立入口，勿漏跑）
```

## 特征 → 测试文件

| 特征 | 测试文件 |
|---|---|
| 订阅生成（clash/base64/vg 结构、分组） | subscriptions / jk-source / primary-group |
| 国家节点池与 rg 标记 | country |
| UR 住宅节点渲染与解析优先级 | ur-nodes |
| UR 美国托管代理/客户端栈（默认关） | ur-us-proxy / ur-us-stack |
| 优选引擎（wetest/筛选/自动池） | optimizer |
| WARP / MASQUE 生成 | modes |
| 订阅缓存（键归一化/LRU/TTL/保存失效） | subcache |
| 管理会话（登录/session） | session |
| 配置防漂移与持久化 | config-guard / config-persistence |
| core-stats 代理与 eg 关键键 | core-stats |
| fail-closed 修复钉 | fail-closed |
| 家宽连通性过滤（已停用，模块保留） | jk-probe |
| 二维码生成 | qrcode |
| 设计体系 v2.2 对齐钉 | hara-v22 |
| Worker 注册表 | registry |
| 大列表/性能边界 | large-list |
| 访问控制/入口/版本/策略杂项 | access / cloudflare-entry / version / worker-policy / separation / outbound-fetch / free-cpu |
| Vercel 构建路径（部署已定案关闭，构建脚本保留） | vercel |

## 已知覆盖盲区（审计确认，待补）

1. **冷构建子请求预算**：无显式断言「单轮子请求 ≤50、DoH ≤24」的集成测试；现有覆盖靠 country/subcache 的单元口径。补法：最大夹具（43 优选 + 25 国家 + 67 家宽）+ mock fetch 计数。
2. **eg 核心语义**：直连负缓存过期、熔断后 fail-open、预算耗尽计数、cpu_guard_cut 仅 protect 档——由内核 harness 部分覆盖，无特征级映射表逐项钉住。
3. **三格式一致性**：无 golden fixture 断言 clash/sing-box/base64 的 server/port/sni/path/凭证集合一致；sing-box 字段防御靠 singbox.mjs 单元口径。
4. **stats 窗口文案**：面板「当前实例窗口」免责与小样本提示无断言钉。
