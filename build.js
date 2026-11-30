#!/usr/bin/env node
/**
 * NOVA 打包脚本（零依赖）
 *
 *   node build.js
 *
 * 产物（release/）：
 *   nova-calculator/            多文件版，直接用浏览器打开 index.html
 *   nova-calculator/standalone.html  单文件版，所有 CSS/JS 内联，双击即可
 *   nova-calculator-standalone.html  单文件版（放在根目录，方便单独下载）
 *   nova-calculator.zip         压缩包，解压得到 nova-calculator/ 文件夹
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = __dirname;
const releaseDir = path.join(root, 'release');
const appDir = path.join(releaseDir, 'nova-calculator');
const SOURCE_FILES = ['index.html', 'styles.css', 'app.js', 'engine.js', 'favicon.svg', 'README.md'];

const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// 仅供本地预览使用的入口（下载页），打包时自动移除
const DEV_BLOCK = /[ \t]*<!-- dev:download -->[\s\S]*?<!-- \/dev:download -->\n?/g;
const sourceIndex = () => read('index.html').replace(DEV_BLOCK, '');

/* ------------------------------- 工具函数 ------------------------------- */

function guardInline(code, file) {
  if (/<\/script/i.test(code)) throw new Error(`${file} 含有 </script>，无法安全内联`);
}

function buildStandalone() {
  const css = read('styles.css');
  const engine = read('engine.js');
  const app = read('app.js');
  const icon = read('favicon.svg').trim();

  guardInline(engine, 'engine.js');
  guardInline(app, 'app.js');

  const iconUri = 'data:image/svg+xml,' + encodeURIComponent(icon);

  let html = sourceIndex();
  const replacements = [
    [
      '<link rel="stylesheet" href="styles.css">',
      () => `<style>\n${css}\n</style>`
    ],
    [
      '<link rel="icon" href="favicon.svg" type="image/svg+xml">',
      () => `<link rel="icon" href="${iconUri}">`
    ],
    ['<script src="engine.js"></script>', () => `<script>\n${engine}\n</script>`],
    ['<script src="app.js"></script>', () => `<script>\n${app}\n</script>`]
  ];

  for (const [needle, build] of replacements) {
    if (!html.includes(needle)) throw new Error(`index.html 中找不到 ${needle}`);
    html = html.replace(needle, build());
  }

  return html;
}

function zip(folder, archive) {
  const script = [
    'import os, sys, zipfile',
    'root, archive = sys.argv[1], sys.argv[2]',
    "with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED) as z:",
    "    for base, _, files in os.walk(root):",
    '        for name in files:',
    "            p = os.path.join(base, name)",
    "            z.write(p, os.path.relpath(p, os.path.dirname(root)))"
  ].join('\n');

  execFileSync('python3', ['-c', script, folder, archive], { stdio: 'inherit' });
}

/* -------------------------------- 构建 -------------------------------- */

fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });

for (const file of SOURCE_FILES) {
  if (file === 'index.html') continue;
  fs.copyFileSync(path.join(root, file), path.join(appDir, file));
}
fs.writeFileSync(path.join(appDir, 'index.html'), sourceIndex());

const standalone = buildStandalone();
fs.writeFileSync(path.join(appDir, 'standalone.html'), standalone);
fs.writeFileSync(path.join(releaseDir, 'nova-calculator-standalone.html'), standalone);
// 仓库根目录也放一份最新单文件版，方便直接从 GitHub 下载
fs.writeFileSync(path.join(root, 'nova-calculator.html'), standalone);

zip(appDir, path.join(releaseDir, 'nova-calculator.zip'));

const size = (p) => (fs.statSync(p).size / 1024).toFixed(1) + ' KB';
console.log('打包完成：');
console.log('  release/nova-calculator.zip                ' + size(path.join(releaseDir, 'nova-calculator.zip')));
console.log('  release/nova-calculator-standalone.html    ' + size(path.join(releaseDir, 'nova-calculator-standalone.html')));
console.log('  release/nova-calculator/                   ' + SOURCE_FILES.length + ' 个源文件 + standalone.html');
console.log('  nova-calculator.html (仓库根目录)           ' + size(path.join(root, 'nova-calculator.html')));
