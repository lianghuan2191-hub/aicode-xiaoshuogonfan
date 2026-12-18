'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
for (const dir of ['dist','dist/pages/assets']) fs.mkdirSync(path.join(root,dir),{recursive:true});
for (const [source,dest] of [
  ['src/main.cjs','dist/main.cjs'],
  ['src/core.cjs','dist/core.cjs'],
  ['src/core.cjs','dist/pages/assets/core.js'],
  ['src/pages/workshop.html','dist/pages/workshop.html'],
  ['src/pages/workshop.css','dist/pages/assets/workshop.css'],
  ['src/pages/workshop.js','dist/pages/assets/workshop.js']
]) fs.copyFileSync(path.join(root,source),path.join(root,dest));
const manifest = JSON.parse(fs.readFileSync(path.join(root,'plugin.json'),'utf8'));
const refs = [manifest.runtime.entry, manifest.configPage, manifest.icon];
for (const list of Object.values(manifest.contributes)) {
  if (Array.isArray(list)) for (const item of list) refs.push(item.file || item.inputSchema || item.page || item.pageFile);
}
for (const file of refs.filter(Boolean)) {
  const target = path.join(root,file);
  if (!fs.existsSync(target)) throw new Error('清单引用文件缺失: ' + file);
  if (file === manifest.icon && fs.statSync(target).size > 256 * 1024) throw new Error('插件图标超过 256 KiB: ' + file);
}
console.log('Build OK: runtime, shared core, page assets and manifest references.');
