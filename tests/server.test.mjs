import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer, publicPath, validateSystem } from '../server.mjs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {simulatePhysicsShot,replayPhysicsShot} from '../physics/engine.mjs';
import {WORLD_PHYSICS,CURRENT_SHOT} from '../ui/replay-model.mjs';
test('profile persists a 3D replay across server restarts',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'3c-replay-test-'));
  let server=createAppServer({storageDirectory:directory});
  t.after(async()=>{if(server.listening)await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});});
  await new Promise(resolve=>server.listen(0,resolve));
  const url=()=>`http://127.0.0.1:${server.address().port}/api/profile`;
  const profile=await (await fetch(url())).json();
  const simulation=simulatePhysicsShot({balls:{cue:{x:20,y:50},one:{x:45,y:50},two:{x:75,y:60}},force:100,targetBall:'two',cutAngle:20,...CURRENT_SHOT,...WORLD_PHYSICS});
  profile.shots.push({physicsReplay:simulation.replay,physicsSummary:{collisions:simulation.events.filter(event=>event.type==='collision').length}});
  const saved=await fetch(url(),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)});
  assert.equal(saved.status,200);
  await new Promise(resolve=>server.close(resolve));
  server=createAppServer({storageDirectory:directory});await new Promise(resolve=>server.listen(0,resolve));
  const loaded=await (await fetch(url())).json();
  assert.deepEqual(loaded.shots[0].physicsReplay,simulation.replay);
  assert.equal(loaded.shots[0].physicsReplay.powerScale,100);
  assert.equal(loaded.shots[0].physicsReplay.targetBall,'two');
  assert.deepEqual(replayPhysicsShot({replay:loaded.shots[0].physicsReplay}).final,simulation.final);
});

test('server health endpoint responds', async () => {
  const server=createAppServer(); await new Promise(resolve=>server.listen(0,resolve));
  const { port }=server.address(); const response=await fetch(`http://127.0.0.1:${port}/api/health`);
  assert.deepEqual(await response.json(),{status:'ok'}); await new Promise(resolve=>server.close(resolve));
});
test('server system validator rejects invalid payload', () => assert.ok(validateSystem({id:'Bad ID',version:'one',diamonds:[99],aim:-1,rule:''}).length));
test('system API rejects an invalid CMS submission', async () => {
  const server=createAppServer(); await new Promise(resolve=>server.listen(0,resolve));
  const { port }=server.address();
  const response=await fetch(`http://127.0.0.1:${port}/api/systems`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({})});
  assert.equal(response.status,422); assert.ok((await response.json()).errors.length); await new Promise(resolve=>server.close(resolve));
});
const listen=async t=>{
  const directory=await mkdtemp(join(tmpdir(),'3c-server-test-'));
  const server=createAppServer({storageDirectory:directory});
  await new Promise(resolve=>server.listen(0,resolve));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});});
  return `http://127.0.0.1:${server.address().port}`;
};
const send=(url,method,value)=>fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
test('server only serves what the app needs',async t=>{
  const base=await listen(t);
  for(const path of ['/','/app.js','/style.css','/ui/learning.css','/ui/shell.mjs','/ui/fonts/be-vietnam-pro-latin-400-normal.woff2','/ui/pages/calculator.mjs','/physics/engine.mjs','/data/boso.json','/data/videos.json','/data/technique.json','/data/quiz.json','/data/online.json','/relay/room.mjs','/node_modules/three/build/three.module.js']){
    const response=await fetch(base+path);await response.arrayBuffer();
    assert.equal(response.status,200,path);
  }
  for(const path of ['/data/profile.json','/data/systems.json','/.git/config','/package.json','/server.mjs','/CLAUDE.md','/rooms.mjs','/relay/worker.mjs','/relay/wrangler.jsonc','/tests/server.test.mjs','/node_modules/eslint/package.json','/ui','/khong-co','/%E0%A4%A']){
    const response=await fetch(base+path);await response.arrayBuffer();
    assert.equal(response.status,404,path);
  }
  assert.equal((await fetch(base+'/api/khong-co')).status,404);
});
test('publicPath blocks climbing out of the public folders',()=>{
  for(const path of ['/../etc/passwd','/ui/../server.mjs','/ui/%2e%2e/data/profile.json','/ui/..%2f..%2fetc/passwd','//etc/passwd','/data/boso.json%00.txt','/data/../data/profile.json'])
    assert.equal(publicPath(path,'/app'),null,path);
  assert.equal(publicPath('/','/app'),join('/app','index.html'));
  assert.equal(publicPath('/ui/pages/quiz.mjs','/app'),join('/app','ui','pages','quiz.mjs'));
});
test('profile API keeps the new learning data and rejects a broken profile',async t=>{
  const url=(await listen(t))+'/api/profile';
  const profile=await (await fetch(url)).json();
  assert.equal(profile.profileVersion,2);
  Object.assign(profile,{
    attempts:[{score:80,skill:'read',day:'2026-12-26',source:'table'}],
    reviewQueue:[{itemId:'the-01',box:1,dueDay:'2026-12-29'}],
    tableOffsets:[{name:'Bàn 3',systemId:'bo-50',shots:[{start:50,aim:30,expected:20,actual:23}]}],
    quizLabels:{'the-01':{systemId:'bo-50',labeledBy:'Tư'}},
  });
  assert.equal((await send(url,'PUT',profile)).status,200);
  const loaded=await (await fetch(url)).json();
  for(const key of ['attempts','reviewQueue','tableOffsets','quizLabels'])assert.deepEqual(loaded[key],profile[key],key);
  const bad=await send(url,'PUT',{...profile,attempts:[{score:900}]});
  assert.equal(bad.status,400);
  assert.match((await bad.json()).error,/kết quả tập/);
  assert.deepEqual((await (await fetch(url)).json()).attempts,profile.attempts);
  // Client bản cũ không gửi phiên bản: giữ bản 1 để app còn biết mà nâng cấp.
  const old=await (await send(url,'PUT',{bookmarks:['corner-50'],progress:{},attempts:[]})).json();
  assert.equal(old.profileVersion,1);
});
test('system API stores a valid system once',async t=>{
  const url=(await listen(t))+'/api/systems';
  const {systems}=JSON.parse(await readFile(new URL('../data/boso.json',import.meta.url),'utf8'));
  const system={...systems[0],id:'bo-50-rieng',examples:[]};
  assert.equal((await send(url,'POST',system)).status,201);
  assert.equal((await send(url,'POST',system)).status,409);
  assert.equal((await (await fetch(url)).json())[0].id,'bo-50-rieng');
  assert.equal((await send(url,'POST',{...system,id:'hong',route:[]})).status,422);
});
test('server listens on this machine only unless HOST says otherwise',async()=>{
  const source=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
  assert.match(source,/process\.env\.HOST \|\| "127\.0\.0\.1"/);
});
