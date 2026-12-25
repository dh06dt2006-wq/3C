import test from 'node:test';
import assert from 'node:assert/strict';
import { SYSTEMS, validateSystem, scoreAttempt, performanceSummary, buildShotPreview, simulateShot, scoreShotOutcome, summarizeSimulation, practiceStep, railMarkerPositions, calibrationSummary, normalizeVideoUrl, parseTimestamp } from '../app.js';
import { simulatePhysicsShot, replayPhysicsShot, TABLE_PROFILES, applySurfaceFriction, resolveBallCollision, resolveCushionCollision, computeCueStrike, calculateContactPoint } from '../physics/engine.mjs';
import { GOLDEN_CASES, runGoldenSuite } from '../physics/golden.mjs';
import { spatialPairs } from '../physics/spatial.mjs';
import { projectTablePoint } from '../physics/view3d.mjs';
test('all bundled systems validate', () => SYSTEMS.forEach(system => assert.deepEqual(validateSystem(system), [])));
test('rejects an invalid system', () => assert.ok(validateSystem({ version:'1', diamonds:[] }).length));
test('grading uses weighted score', () => assert.equal(scoreAttempt({ accuracy:80, route:90, control:70 }), 81));
test('performance summary classifies a consistent competitive player', () => {
  const summary=performanceSummary([{score:88},{score:90},{score:87}]);
  assert.equal(summary.level,'Thi đấu'); assert.equal(summary.count,3); assert.ok(summary.consistency>90);
});
test('shot preview reflects configured route and flags risky input', () => {
  const preview=buildShotPreview({balls:{cue:{x:18,y:52},one:{x:70,y:34}},english:5,vertical:-2,force:9,delivery:'Xuyên cơ',aim:40});
  assert.equal(preview.points.length,4); assert.deepEqual(preview.points[0],{x:18,y:52}); assert.deepEqual(preview.points.at(-1),{x:70,y:34});
  assert.ok(preview.warnings.some(message=>message.includes('Lực cao'))); assert.ok(preview.warnings.some(message=>message.includes('Ép phê lớn')));
});
test('shot outcome score penalizes measured route error', () => {
  assert.equal(scoreShotOutcome({outcome:'score',actualOffset:0}),100);
  assert.equal(scoreShotOutcome({outcome:'score',actualOffset:2}),84);
  assert.equal(scoreShotOutcome({outcome:'miss',actualOffset:0}),0);
});
test('calibration summary recommends a correction from measured shots', () => {
  const summary=calibrationSummary([{actualOffset:1},{actualOffset:2},{actualOffset:1}]);
  assert.equal(summary.count,3); assert.equal(summary.averageOffset,1.3); assert.ok(summary.correction.includes('Giảm lực'));
});
test('video review accepts YouTube links and parses markers', () => {
  assert.equal(normalizeVideoUrl('https://www.youtube.com/watch?v=abc123XYZ'), 'https://www.youtube.com/embed/abc123XYZ');
  assert.equal(normalizeVideoUrl('https://example.com/video'), null);
  assert.equal(parseTimestamp('03:18'),198); assert.equal(parseTimestamp('3:99'),null);
});
test('physics shot simulation produces deterministic frames and collision', () => {
  const preview=buildShotPreview({balls:{cue:{x:18,y:52},one:{x:70,y:34}},force:5,english:1});
  const result=simulateShot({balls:{cue:{x:18,y:52},one:{x:70,y:34}},preview,force:5,english:1,physics:true});
  assert.ok(result.frames.length>8); assert.ok(result.events.some(event=>event.type==='collision')); assert.ok(result.durationMs>500); assert.equal(result.profile,'Tournament 3C');
});
test('physics engine emits cushion contact and table profile changes duration', () => {
  const input={balls:{cue:{x:70,y:50},one:{x:94,y:50}},force:10,english:0};
  const tournament=simulatePhysicsShot({...input,tableProfile:'tournament'}); const training=simulatePhysicsShot({...input,tableProfile:'training'});
  assert.equal(tournament.profile,TABLE_PROFILES.tournament.name); assert.ok(tournament.events.some(event=>event.type==='cushion')); assert.notEqual(tournament.final.one.x,training.final.one.x);
});
test('surface friction distinguishes sliding and rolling while decaying spin', () => {
  const sliding=applySurfaceFriction({velocity:{x:.2,y:0},spin:0,tableProfile:'tournament'});
  const rolling=applySurfaceFriction({velocity:{x:.001,y:0},spin:0,tableProfile:'tournament'});
  assert.equal(sliding.regime,'sliding'); assert.equal(rolling.regime,'rolling'); assert.ok(sliding.velocity.x<.2); assert.ok(rolling.velocity.x<.001);
  const spun=applySurfaceFriction({velocity:{x:.1,y:0},spin:3,tableProfile:'tournament'}); assert.ok(spun.spin<3); assert.ok(spun.slip>0);
});
test('ball collision solver handles head-on and transfers tangential spin', () => {
  const first={x:.4,y:.5,v:{x:.2,y:0},spin:0}; const second={x:.469,y:.5,v:{x:0,y:0},spin:0};
  const headOn=resolveBallCollision(first,second); assert.equal(headOn.collided,true); assert.ok(first.v.x>=0&&first.v.x<.2); assert.ok(second.v.x>0); assert.ok(headOn.impulse>0);
  const cutFirst={x:.4,y:.5,v:{x:.2,y:.04},spin:2}; const cutSecond={x:.467,y:.51,v:{x:0,y:0},spin:0}; const cut=resolveBallCollision(cutFirst,cutSecond); assert.equal(cut.collided,true); assert.notEqual(cut.tangentImpulse,0); assert.ok(Number.isFinite(cutFirst.spin));
});
test('cushion solver reflects the normal component and applies cushion friction', () => {
  const ball={v:{x:-.2,y:.1},spin:0}; const hit=resolveCushionCollision(ball,{axis:'x',side:'min',tableProfile:'tournament'});
  assert.equal(hit.collided,true); assert.ok(ball.v.x>0&&ball.v.x<.2); assert.ok(ball.v.y<.1); assert.notEqual(ball.spin,0);
  const away={v:{x:.2,y:0},spin:0}; assert.equal(resolveCushionCollision(away,{axis:'x',side:'min'}).collided,false);
});
test('cue strike converts force, delivery and spin into initial energy', () => {
  const soft=computeCueStrike({direction:{x:1,y:0},force:5,english:2,vertical:-1,delivery:'Mềm'});
  const punch=computeCueStrike({direction:{x:1,y:0},force:5,english:2,vertical:-1,delivery:'Xuyên cơ'});
  assert.ok(punch.energy>soft.energy); assert.ok(soft.spin.side>0); assert.ok(soft.spin.vertical<0); assert.deepEqual(punch.impactOffset,{side:.4,vertical:-.2});
});
test('fixed timestep simulation is deterministic and replayable', () => {
  const input={balls:{cue:{x:18,y:52},one:{x:70,y:34}},force:6,english:2,vertical:-1,delivery:'Xuyên cơ',tableProfile:'club',timestep:1/120,frameStride:4,maxSeconds:2};
  const first=simulatePhysicsShot(input); const replay=replayPhysicsShot(first);
  assert.equal(first.timestep,1/120); assert.equal(first.steps,240); assert.deepEqual(replay.final,first.final); assert.deepEqual(replay.events,first.events); assert.ok(first.frames.length<=61);
});
test('uniform spatial grid returns nearby candidates and rejects distant pairs', () => {
  const pairs=spatialPairs([{x:.1,y:.1},{x:.12,y:.1},{x:.9,y:.9},{x:.92,y:.9},{x:.5,y:.5}],.1,.035);
  assert.ok(pairs.some(([first,second])=>first===0&&second===1));
  assert.ok(pairs.some(([first,second])=>first===2&&second===3));
  assert.ok(!pairs.some(([first,second])=>first===0&&second===2));
});
test('physics simulation reports broad-phase work', () => {
  const result=simulatePhysicsShot({balls:{cue:{x:18,y:52},one:{x:70,y:34}},force:5});
  assert.equal(result.broadPhase.algorithm,'uniform-grid');
  assert.ok(result.broadPhase.candidateChecks>=result.broadPhase.narrowPhaseChecks);
});
test('contact point follows the selected cut angle', () => {
  const contact=calculateContactPoint({cue:{x:.2,y:.5},object:{x:.5,y:.5},cutAngle:0,radius:.035});
  assert.ok(contact.x<.5); assert.equal(Math.round(contact.y*1000),500);
});
test('three-ball simulation exposes third-ball frames and chained collisions', () => {
  const result=simulatePhysicsShot({balls:{cue:{x:18,y:50},one:{x:45,y:50},two:{x:72,y:50}},force:10,maxSeconds:3});
  assert.ok(result.frames.some(frame=>frame.twoX!==undefined));
  assert.ok(result.final.two);
  assert.ok(result.events.some(event=>event.type==='collision'));
  assert.ok(result.events.every(event=>!event.balls||event.balls.length===2));
});
test('simulation summary explains collision sequence and third-ball result', () => {
  const summary=summarizeSimulation({durationMs:1200,events:[{type:'collision',balls:[0,1]},{type:'cushion'},{type:'collision',balls:[1,2]}]});
  assert.equal(summary.collisions,2); assert.equal(summary.cushionContacts,1); assert.equal(summary.thirdBallContact,true); assert.equal(summary.sequence,'0–1 → 1–2');
});
test('practice workflow exposes deterministic UX steps', () => {
  assert.equal(practiceStep(),'setup'); assert.equal(practiceStep({locked:true}),'locked'); assert.equal(practiceStep({simulationStatus:'running'}),'replay'); assert.equal(practiceStep({simulationStatus:'complete'}),'review'); assert.equal(practiceStep({saved:true}),'saved');
});
test('four-rail markers use evenly spaced table coordinates', () => {
  assert.deepEqual(railMarkerPositions(),[0,25,50,75,100]);
});
test('3D perspective projection keeps table points inside a stable viewport', () => {
  const center=projectTablePoint({x:50,y:50},{width:800,height:400});
  const corner=projectTablePoint({x:7,y:8},{width:800,height:400});
  assert.ok(center.x>300&&center.x<500); assert.ok(center.y>100&&center.y<300); assert.ok(corner.depth>0); assert.ok(Number.isFinite(corner.x)&&Number.isFinite(corner.y));
});
test('physics golden suite validates all canonical scenarios', () => {
  const results=runGoldenSuite(); assert.equal(results.length,GOLDEN_CASES.length); assert.ok(results.every(result=>result.pass),JSON.stringify(results.filter(result=>!result.pass)));
});
