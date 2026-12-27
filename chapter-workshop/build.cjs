'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
for (const dir of ['dist']) fs.mkdirSync(path.join(root,dir),{recursive:true});
require('node:child_process').execFileSync(process.execPath,[path.join(root,'node_modules/vite/bin/vite.js'),'build'],{cwd:root,stdio:'inherit'});
fs.mkdirSync(path.join(root,'dist/pages/assets'),{recursive:true});
const page = path.join(root,'dist/pages/workshop.html');
const fallbackPage = path.join(root,'dist/pages/index.html');
if (!fs.existsSync(page) && fs.existsSync(fallbackPage)) fs.renameSync(fallbackPage,page);
for (const [source,dest] of [
  ['src/main.cjs','dist/main.cjs'],
  ['src/core.cjs','dist/core.cjs']
]) fs.copyFileSync(path.join(root,source),path.join(root,dest));
const core = fs.readFileSync(path.join(root,'src/core.cjs'));
const coreName = 'core-' + require('node:crypto').createHash('sha256').update(core).digest('hex').slice(0,10) + '.js';
fs.writeFileSync(path.join(root,'dist/pages/assets',coreName),core);
let html = fs.readFileSync(page,'utf8');
const coreTag = `<script src="./assets/${coreName}"></script>`;
if (!html.includes(coreTag)) html = html.replace('</body>', coreTag + '</body>');
fs.writeFileSync(page,html);
const manifest = JSON.parse(fs.readFileSync(path.join(root,'plugin.json'),'utf8'));
const refs = [manifest.runtime.entry,manifest.configPage,manifest.icon];
for (const list of Object.values(manifest.contributes)) {
  if (Array.isArray(list)) for (const item of list) refs.push(item.file || item.inputSchema || item.page || item.pageFile);
}
for (const file of refs.filter(Boolean)) {
  const target = path.resolve(root,file);
  if (!target.startsWith(root + path.sep)) throw new Error('清单引用越出插件目录: ' + file);
  if (!fs.existsSync(target)) throw new Error('清单引用文件缺失: ' + file);
  if (file === manifest.icon && fs.statSync(target).size > 256 * 1024) throw new Error('插件图标超过 256 KiB: ' + file);
}
const builtPage = fs.readFileSync(page,'utf8');
if (!builtPage.includes(coreTag)) throw new Error('生成页面缺少共享 core 引用');
for (const asset of [...builtPage.matchAll(/(?:src|href)="([^\"]+)"/g)].map(match => match[1]).filter(value => value.startsWith('./assets/'))) {
  if (!fs.existsSync(path.join(root,'dist/pages',asset.slice(2)))) throw new Error('生成页面资源缺失: ' + asset);
}
if (!builtPage.includes('src="/__aicode/aicode.js"')) throw new Error('生成页面缺少 AiCode 宿主脚本');
console.log('Build OK: runtime, shared core, page assets and manifest references.');
