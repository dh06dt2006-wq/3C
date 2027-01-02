import { mkdir, cp, rm, writeFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';
await rm('dist', { recursive:true, force:true });
await mkdir('dist');
await Promise.all(['index.html','app.js','style.css','physics','ui','data'].map(f => cp(f, `dist/${f}`,{recursive:true})));
// Hồ sơ và bộ số tự thêm là dữ liệu cá nhân, không đưa vào bản build.
await Promise.all(['profile.json','systems.json'].map(f=>rm(`dist/data/${f}`,{force:true})));
await mkdir('dist/node_modules/three/build',{recursive:true});
await Promise.all(['three.module.js','three.core.js'].map(f=>cp(`node_modules/three/build/${f}`,`dist/node_modules/three/build/${f}`)));
// Trình duyệt dùng chung cách viết mã phòng với máy chủ phòng.
await mkdir('dist/relay'); await cp('relay/room.mjs','dist/relay/room.mjs');
await writeFile('dist/manifest.json', JSON.stringify({ name:'3C Coach', version:'0.1.0' }, null, 2));
const bosoStat = await stat('dist/data/boso.json');
assert.ok(bosoStat.isFile(), 'dist/data/boso.json missing after build');
console.log('Build complete: dist/ (boso data included)');
