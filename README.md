# NOVA · 精密计算器

一个零依赖、可直接打开的网页计算器。深空玻璃拟态 + 极光渐变，支持科学函数、实时预览、历史记录与全键盘操作。

![status](https://img.shields.io/badge/build-none%20required-8b7cff) ![deps](https://img.shields.io/badge/dependencies-0-54b9ff) ![license](https://img.shields.io/badge/license-MIT-2f9dff)

## 快速开始

```bash
# 任选其一
open index.html                    # macOS
python3 -m http.server 8000        # 然后访问 http://localhost:8000
npx serve .
```

## 打包 / 下载

```bash
node build.js
```

会在 `release/` 下生成三种形态，按需取用：

| 文件 | 用途 |
| --- | --- |
| `nova-calculator.zip` | 完整压缩包，解压后是 `nova-calculator/` 文件夹 |
| `nova-calculator-standalone.html` | **单文件版**，CSS/JS/图标全部内联，双击即可使用，适合微信/邮件发送 |
| `nova-calculator/` | 多文件版（源码结构清晰，便于二次开发） |

仓库根目录的 `nova-calculator.html` 始终是最新构建出的单文件版，可直接下载使用。

本地打开：双击 `index.html`（或 `standalone.html`）即可，无需 Node、无需构建、无需联网。

部署上线：把 `release/nova-calculator/` 整个目录拖到任意静态托管即可（Vercel / Netlify / GitHub Pages / 对象存储 / Nginx）。

```bash
# 例如本机快速起服务
cd release/nova-calculator && python3 -m http.server 8080
```

## 特性

- **实时预览**：每次按键都即时求值，算式在上、结果在下，输入过程一目了然。
- **自研计算引擎**：手写词法分析 + 递归下降解析（不用 `eval`），支持：
  - 四则运算、幂、阶乘、百分比、括号、隐式乘法（`2π`、`3(4+5)`）
  - `sin / cos / tan / asin / acos / atan / ln / log / √ / |x|`、常数 `π` / `e`
  - DEG / RAD 角度切换（含 `tan 90°` 的未定义保护）
  - 百分比语义：`200 + 10% = 220`、`100 × 10% = 10`
  - 精度处理：`0.1 + 0.2 = 0.3`，12 位小数内自动收敛，超大/超小值切换科学计数法
- **完整键盘支持**：数字、运算符、`Enter` 计算、`Esc` 清空、`⌫` 退格，按键会有对应的视觉反馈。
- **历史记录**：按 `=` 自动落盘（localStorage），点击任意记录即可把结果带回算式继续计算。
- **明暗双主题**：跟随你的选择并记忆，首帧前应用，无闪烁。
- **细节**：结果自动缩放字号、一键复制、按钮涟漪、距离感知的微动效、`prefers-reduced-motion` 适配、屏幕阅读器播报。

## 键盘快捷键

| 按键 | 功能 |
| --- | --- |
| `0–9` `.` | 输入数字 |
| `+ − * / ^` | 运算符（`x` 也可输入乘号） |
| `( )` | 括号 |
| `%` `!` | 百分比 / 阶乘 |
| `Enter` = | 计算结果 |
| `Backspace` | 退格 |
| `Esc` / `Delete` / `C` | 清空 |

## 目录结构

```
index.html    结构与无障碍标注
styles.css    设计系统：变量、玻璃拟态、双主题、响应式
engine.js     计算引擎（可独立用于 Node：无 DOM 依赖）
app.js        状态机、输入规则、历史、键盘、主题
favicon.svg   图标
```

## 设计说明

- 色彩：深空黑 `#06070A` 打底，紫青极光 `#8B7CFF → #54B9FF` 作为唯一强调色，避免多色噪音。
- 层次：极光背景 → 毛玻璃卡片 → 内凹显示屏 → 立体按键，四级明度递进。
- 排版：数字使用等宽数字（tabular-nums），结果 300 字重 + 负字距，长数字自动降字号。
- 交互：按压 `scale(0.955)`、悬停 1px 上浮、点击涟漪、等于键辉光，动效统一 0.13–0.44s 缓动。

## 浏览器支持

Chrome / Edge / Safari / Firefox 最近两个大版本。`backdrop-filter`、`mask-image` 均为渐进增强，缺失时不影响功能。

## License

MIT
