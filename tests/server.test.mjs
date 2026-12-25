import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppServer, validateSystem } from '../server.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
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
