import { replayPhysicsShot, simulatePhysicsShot } from './engine.mjs';

export const GOLDEN_CASES=[
  {id:'straight-collision',input:{balls:{cue:{x:18,y:52},one:{x:70,y:34}},force:5,english:0,vertical:0},expect:{collision:1}},
  {id:'long-cushion',input:{balls:{cue:{x:70,y:50},one:{x:94,y:50}},force:10,english:0},expect:{cushion:1}},
  {id:'side-spin-cut',input:{balls:{cue:{x:22,y:68},one:{x:78,y:31}},force:7,english:4,vertical:-2,delivery:'Xuyên cơ'},expect:{collision:1,profile:'Tournament 3C'}},
  {id:'soft-training',input:{balls:{cue:{x:30,y:50},one:{x:62,y:50}},force:2,english:0,tableProfile:'training'},expect:{collision:1,profile:'Training 3C'}},
  {id:'three-ball-chain',input:{balls:{cue:{x:18,y:50},one:{x:45,y:50},two:{x:72,y:50}},force:10,maxSeconds:3},expect:{collision:1,thirdBall:true}}
];
const inBounds=point=>point.x>=0&&point.x<=100&&point.y>=0&&point.y<=100;
export function validateGoldenCase(testCase,result){
  const errors=[]; const expected=testCase.expect; const collisions=result.events.filter(event=>event.type==='collision'); if(expected.collision&&!collisions.length)errors.push('missing collision'); if(expected.thirdBall&&!collisions.some(event=>event.balls?.includes(2)))errors.push('missing third-ball collision'); if(expected.cushion&&!result.events.filter(event=>event.type==='cushion').length)errors.push('missing cushion'); if(expected.profile&&result.profile!==expected.profile)errors.push(`profile ${result.profile}`); if(!inBounds(result.final.cue)||!inBounds(result.final.one)||result.final.two&&!inBounds(result.final.two))errors.push('final state out of bounds'); if(!result.frames.length)errors.push('no frames'); return errors;
}
export function runGoldenSuite(cases=GOLDEN_CASES){return cases.map(testCase=>{const result=simulatePhysicsShot(testCase.input);const replay=replayPhysicsShot(result);const errors=validateGoldenCase(testCase,result);if(JSON.stringify(replay.final)!==JSON.stringify(result.final))errors.push('replay mismatch');return {id:testCase.id,pass:errors.length===0,errors,result}})}
