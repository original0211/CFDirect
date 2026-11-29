// 设计体系 v2.2 对齐钉死测试（2026-11-29）：页面强调色换 #B5322B、
// 产品标记色 #7F0019 在 theme.css 归零；衬线只上展示标题；朱红竖条
// 全屏恰一处（仪表盘首块＝出口健康）；阴影只给浮层（toast）；深色
// 令牌冻结值与 <html data-theme> 切换链（存值优先→系统偏好→顶栏
// 按钮→localStorage 持久化）在 vm 里实测。全程静态 + 本地求值。
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

import { createSubscriptionEngine } from '../engine.mjs';

const UUID = '351c9981-04b6-4103-aa4b-864aa9c91469';
const css = await readFile(new URL('../theme.css', import.meta.url), 'utf8');
const 渲染页 = async headers => (await createSubscriptionEngine({}, UUID)
  .render(new Request('https://worker.example/' + UUID, { headers }))).text();
const 提取脚本块 = (html, 标记) => {
  for (const [, script] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) {
    if (script.includes(标记)) return script;
  }
  return '';
};

test('强调色口径：#7F0019 归零、页面朱红 #B5322B 在位', () => {
  assert.equal((css.match(/7F0019/g) || []).length, 0, 'theme.css 不得再出现产品标记色 #7F0019');
  assert.ok(/--cd-accent: #B5322B;/.test(css), '浅色 --cd-accent 应为 #B5322B');
});

test('衬线只上展示标题：宋体栈定义一处、使用选择器恰为品牌字标/主标题/章节标题', () => {
  assert.equal((css.match(/Noto Serif SC/g) || []).length, 1, '衬线栈只应定义一次（--cd-serif）');
  assert.equal((css.match(/var\(--cd-serif\)/g) || []).length, 1, '衬线栈只应被使用一次');
  assert.ok(/\.cd-brand, \.title, body:not\(\.landing\) \.card > \.card-title \{\s*font-family: var\(--cd-serif\);?\s*\}/.test(css),
    '衬线只许落在品牌字标/主标题/章节标题这组选择器上，卡片小标题/标签/数据/按钮保持无衬线');
});

test('朱红竖条全屏恰一处：仪表盘栅格首块（出口健康）的 inset 3px 条', () => {
  assert.equal((css.match(/inset 3px 0 0/g) || []).length, 1, '竖条规则应恰有一条');
  assert.ok(/\.cd-dash-grid > \.cd-dash-block:first-child \{\s*box-shadow: inset 3px 0 0 var\(--cd-accent\);/.test(css),
    '竖条应落在仪表盘首块且用页面强调色变量（深色自动转 #D95F52）');
});

test('阴影只给浮层：toast 用浮层阴影变量，静态卡片仍零阴影', () => {
  assert.ok(/\.cp-toast-stack \.cp-toast[^{]*\{ box-shadow: var\(--cd-float-shadow\); \}/.test(css),
    'toast 浮层应使用 --cd-float-shadow');
  assert.ok(/body:not\(\.landing\) \.card \{[^}]*box-shadow: none;/.test(css),
    '静态卡片必须保持 box-shadow: none');
});

test('深色令牌冻结值齐备（html[data-theme="dark"] 块）', () => {
  const 块起 = css.indexOf('html[data-theme="dark"] {');
  assert.ok(块起 >= 0, '应存在深色令牌块');
  const 块 = css.slice(块起, css.indexOf('}', 块起));
  for (const [变量, 值] of [['--cd-bg', '#131311'], ['--cd-panel', '#1C1C19'], ['--cd-ink', '#ECECE6'],
    ['--cd-muted', '#A9A9A1'], ['--cd-line', '#2C2C28'], ['--cd-accent', '#D95F52']]) {
    assert.ok(块.includes(变量 + ': ' + 值 + ';'), '深色 ' + 变量 + ' 应为冻结值 ' + 值);
  }
  assert.ok(/html\[data-theme="dark"\] \{\s*color-scheme: dark;/.test(css), '深色应声明 color-scheme: dark');
});

test('二维码功能例外：两色钉死浅色纸面值，不随主题变量', () => {
  assert.ok(/\.cd-qr-code svg rect \{ fill: #FAFAF7; \}/.test(css));
  assert.ok(/\.cd-qr-code svg path \{ fill: #2B2B2B; \}/.test(css));
});

test('控制台页含主题初始化脚本与顶栏切换按钮', async () => {
  const html = await 渲染页();
  const 初始化 = 提取脚本块(html, 'matchMedia');
  assert.ok(初始化.includes("localStorage.getItem('cfd-theme')"), '初始化脚本应读存值');
  assert.ok(初始化.includes("setAttribute('data-theme'"), '初始化脚本应在绘制前写 data-theme');
  assert.ok(html.includes('id="cdThemeToggle"'), '顶栏应有切换按钮');
  assert.ok(html.includes('class="cd-theme-toggle"'), '切换按钮应走 .cd-theme-toggle 样式');
  const 接线 = 提取脚本块(html, 'cdThemeToggle');
  assert.ok(接线.includes("localStorage.setItem('cfd-theme'"), '切换应把选择存回 localStorage');
});

const 跑初始化 = ({ 存值, 系统深色 }) => {
  const 属性 = {};
  const 上下文 = vm.createContext({
    localStorage: { getItem: () => 存值, setItem: () => {} },
    window: { matchMedia: q => ({ matches: 系统深色 && q.includes('dark') }) },
    document: { documentElement: { setAttribute: (k, v) => { 属性[k] = v; }, getAttribute: k => 属性[k] } },
  });
  上下文.window.localStorage = 上下文.localStorage;
  上下文.window.document = 上下文.document;
  return { 上下文, 属性 };
};

test('主题初始化实测：存值优先、其次系统偏好', async () => {
  const html = await 渲染页();
  const 初始化 = 提取脚本块(html, 'matchMedia');
  assert.ok(初始化, '应能提取初始化脚本');
  for (const [用例, 期望] of [
    [{ 存值: 'dark', 系统深色: false }, 'dark'],
    [{ 存值: 'light', 系统深色: true }, 'light'],
    [{ 存值: null, 系统深色: true }, 'dark'],
    [{ 存值: null, 系统深色: false }, 'light'],
    [{ 存值: 'garbage', 系统深色: true }, 'dark'],
  ]) {
    const { 上下文, 属性 } = 跑初始化(用例);
    vm.runInContext(初始化, 上下文);
    assert.equal(属性['data-theme'], 期望, JSON.stringify(用例) + ' 应解析为 ' + 期望);
  }
});

test('主题切换实测：点击翻转 data-theme、文案与持久化同步', async () => {
  const html = await 渲染页();
  const 接线 = 提取脚本块(html, 'cdThemeToggle');
  assert.ok(接线, '应能提取切换接线脚本');
  const 属性 = { 'data-theme': 'light', lang: 'zh-CN' };
  const 已存 = {};
  let 点击处理 = null;
  const 按钮 = {
    textContent: '',
    addEventListener: (ev, fn) => { if (ev === 'click') 点击处理 = fn; },
  };
  const 上下文 = vm.createContext({
    localStorage: { getItem: k => 已存[k] ?? null, setItem: (k, v) => { 已存[k] = v; } },
    document: {
      documentElement: { setAttribute: (k, v) => { 属性[k] = v; }, getAttribute: k => 属性[k] },
      getElementById: id => id === 'cdThemeToggle' ? 按钮 : null,
    },
  });
  vm.runInContext(接线, 上下文);
  assert.equal(按钮.textContent, '深色', '浅色主题下按钮应邀切换到深色');
  点击处理();
  assert.equal(属性['data-theme'], 'dark', '点击应翻到深色');
  assert.equal(已存['cfd-theme'], 'dark', '选择应持久化');
  assert.equal(按钮.textContent, '浅色', '深色主题下按钮应邀切换回浅色');
  点击处理();
  assert.equal(属性['data-theme'], 'light', '再点应翻回浅色');
  assert.equal(已存['cfd-theme'], 'light');
});
