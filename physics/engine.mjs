import { spatialPairs } from './spatial.mjs';

export const TABLE_PROFILES={
  tournament:{name:'Tournament 3C',clothFriction:.12,rollingResistance:.018,spinDecay:.9,cushionRestitution:.88,cushionFriction:.08},
  club:{name:'Club 3C',clothFriction:.15,rollingResistance:.024,spinDecay:.86,cushionRestitution:.84,cushionFriction:.11},
  training:{name:'Training 3C',clothFriction:.19,rollingResistance:.032,spinDecay:.8,cushionRestitution:.78,cushionFriction:.15}
};
// Bản 6: hiệu chỉnh theo công thức Bộ 50 (scripts/calibrate-50.mjs), chưa đo trên bàn thật.
// Bi giữ xoáy lâu hơn nhiều so với bản 5; Club/Training giữ nguyên tỷ lệ chênh so với Tournament.
export const TABLE_PROFILES_V6={
  tournament:{...TABLE_PROFILES.tournament,spinDecay:.1,cushionRestitution:.83,cushionFriction:.12},
  club:{...TABLE_PROFILES.club,spinDecay:.096,cushionRestitution:.792,cushionFriction:.165},
  training:{...TABLE_PROFILES.training,spinDecay:.089,cushionRestitution:.736,cushionFriction:.225}
};
export const PHYSICS_VERSIONS=[1,2,3,4,5,6];
const radius=.035;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const magnitude=v=>Math.hypot(v.x,v.y);
const normalize=v=>{const length=magnitude(v)||1;return {x:v.x/length,y:v.y/length}};
const dot=(a,b)=>a.x*b.x+a.y*b.y;
// SI calibration baseline; see POWER-CALIBRATION.md for source and limits.
export const PHYSICAL_TABLES={
  tournament:{rollingDeceleration:.125,slidingFriction:.18},
  club:{rollingDeceleration:.16,slidingFriction:.20},
  training:{rollingDeceleration:.20,slidingFriction:.22}
};
function physicalProfile(profile){return typeof profile==='string'?PHYSICAL_TABLES[profile]||PHYSICAL_TABLES.tournament:PHYSICAL_TABLES[Object.keys(TABLE_PROFILES).find(key=>TABLE_PROFILES[key].name===profile?.name)]||PHYSICAL_TABLES.tournament;}
function profileFor(profile,physicsVersion=1){const profiles=physicsVersion>=6?TABLE_PROFILES_V6:TABLE_PROFILES;return typeof profile==='string'?profiles[profile]||profiles.tournament:profile||profiles.tournament}
export function calculateContactPoint({cue,object,cutAngle=0,radius:ballRadius=radius}={}){
  const direction=normalize({x:object.x-cue.x,y:object.y-cue.y}); const radians=cutAngle*Math.PI/180;
  const rotated={x:direction.x*Math.cos(radians)-direction.y*Math.sin(radians),y:direction.x*Math.sin(radians)+direction.y*Math.cos(radians)};
  return {x:object.x-rotated.x*ballRadius*2,y:object.y-rotated.y*ballRadius*2,normal:rotated};
}
export function computeCueStrike({direction,force=5,english=0,vertical=0,delivery='Vừa',cueTip=.92,powerScale=20,physicsVersion=1,metersPerUnit=1.42}={}){
  const deliveryFactor=delivery==='Mềm'?.78:delivery==='Xuyên cơ'?1.12:1; const speed=Math.max(0,physicsVersion>=2?(physicsVersion>=3?4.2*Math.pow(clamp(force,0,100)/100,1.05):3.8*Math.pow(clamp(force,0,100)/100,1.35))/metersPerUnit:powerScale===100?.02+2.4*Math.pow(clamp(force,0,100)/100,1.35):.08+force*.028)*deliveryFactor*cueTip*(physicsVersion>=5?1.1:1); const axis=normalize(direction||{x:1,y:0});
  return {velocity:{x:axis.x*speed,y:axis.y*speed},spin:{side:english*.8*deliveryFactor,vertical:vertical*.55*deliveryFactor},energy:.5*speed*speed,delivery,impactOffset:{side:english/5,vertical:vertical/5}};
}
export function applySurfaceFriction({velocity,spin=0,dt=1/120,tableProfile='tournament',ballRadius=radius,physicsVersion=1,metersPerUnit=1.42,rolling={x:0,y:0}}){
  if(physicsVersion>=2){
    const physical=physicalProfile(tableProfile),table=profileFor(tableProfile,physicsVersion);
    const v={...velocity},r={...rolling};
    const slip={x:v.x-r.x,y:v.y-r.y},slipSpeed=magnitude(slip);
    const slidingAcceleration=physical.slidingFriction*9.81/metersPerUnit;
    const slideTime=Math.min(dt,slipSpeed/(3.5*slidingAcceleration));
    if(slipSpeed>0){
      const impulse=slidingAcceleration*slideTime/slipSpeed;
      v.x-=slip.x*impulse;v.y-=slip.y*impulse;
      r.x+=2.5*slip.x*impulse;r.y+=2.5*slip.y*impulse;
    }
    if(slideTime<dt){
      const speed=magnitude(v),nextSpeed=Math.max(0,speed-physical.rollingDeceleration/metersPerUnit*(dt-slideTime));
      const ratio=speed?nextSpeed/speed:0;v.x*=ratio;v.y*=ratio;r.x=v.x;r.y=v.y;
    }
    return {velocity:v,rolling:r,spin:spin*Math.exp(-table.spinDecay*dt),slip:slipSpeed,regime:slideTime>0?'sliding':'rolling'};
  }
  const radius=ballRadius;
  const table=profileFor(tableProfile); const speed=magnitude(velocity); if(speed===0)return {velocity:{x:0,y:0},spin:spin*Math.max(0,1-table.spinDecay*dt*.7),slip:Math.abs(spin)*radius,regime:'rolling'};
  const slip=Math.abs(speed-spin*radius); const sliding=slip>.004; const coefficient=sliding?table.clothFriction:table.rollingResistance; const reduction=Math.max(0,speed-coefficient*dt*(sliding?.08:.12)); const ratio=reduction/speed;
  return {velocity:{x:velocity.x*ratio,y:velocity.y*ratio},spin:spin*Math.max(0,1-table.spinDecay*dt*(sliding?1.5:.7)),slip,regime:sliding?'sliding':'rolling'};
}
export function resolveBallCollision(first,second,{radius:ballRadius=radius,restitution=.92,friction=.04,physicsVersion=1}={}){
  const delta={x:second.x-first.x,y:second.y-first.y}; const distance=magnitude(delta); if(distance===0||distance>ballRadius*2)return {collided:false,impulse:0};
  const normal={x:delta.x/distance,y:delta.y/distance}; const tangent={x:-normal.y,y:normal.x}; const relative={x:first.v.x-second.v.x,y:first.v.y-second.v.y}; const normalSpeed=dot(relative,normal); if(normalSpeed<=0)return {collided:false,impulse:0};
  const impulse=(1+restitution)*normalSpeed/2; first.v.x-=impulse*normal.x; first.v.y-=impulse*normal.y; second.v.x+=impulse*normal.x; second.v.y+=impulse*normal.y;
  const tangentialSpeed=dot(relative,tangent)+(first.spin+second.spin)*ballRadius; const tangentImpulse=clamp(physicsVersion>=4?tangentialSpeed/7:tangentialSpeed*friction,-impulse*friction,impulse*friction); first.v.x-=tangentImpulse*tangent.x; first.v.y-=tangentImpulse*tangent.y; second.v.x+=tangentImpulse*tangent.x; second.v.y+=tangentImpulse*tangent.y;
  if(physicsVersion>=4){first.spin-=2.5*tangentImpulse/ballRadius;second.spin-=2.5*tangentImpulse/ballRadius;}else{first.spin-=tangentImpulse/ballRadius;second.spin+=tangentImpulse/ballRadius;}
  const overlap=ballRadius*2-distance; first.x-=normal.x*overlap/2; first.y-=normal.y*overlap/2; second.x+=normal.x*overlap/2; second.y+=normal.y*overlap/2;
  return {collided:true,normal,impulse,tangentImpulse};
}
export function resolveCushionCollision(ball,{axis,side,tableProfile='tournament',ballRadius=radius,physicsVersion=1,metersPerUnit=1.42}={}){
  const radius=ballRadius;
  const table=profileFor(tableProfile,physicsVersion); const incoming=axis==='x'?ball.v.x:ball.v.y; const toward=side==='min'?incoming<0:incoming>0; if(!toward)return {collided:false,axis,side};
  const normalSpeed=Math.abs(incoming); const reflected=normalSpeed*table.cushionRestitution; if(axis==='x')ball.v.x=side==='min'?reflected:-reflected; else ball.v.y=side==='min'?reflected:-reflected;
  // UMB cushion nose at 37 mm; solid sphere I=2/5 mR².
  if(physicsVersion>=2&&ball.rolling){const lever=.037/(ballRadius*metersPerUnit)-1;ball.rolling[axis]+=2.5*lever*(ball.v[axis]-incoming);}
  if(physicsVersion>=4){
    // Inward normal n; tangent Jn. Surface slip is v.t - R*omega.
    // Solid sphere rotational inertia gives effective tangential mass 1/3.5.
    const n=side==='min'?1:-1;
    const tangent=axis==='x'?{x:0,y:n}:{x:-n,y:0};
    const tangentBefore=dot(ball.v,tangent);
    const spinBefore=ball.spin,slip=tangentBefore-spinBefore*radius;
    const limit=table.cushionFriction*(normalSpeed+reflected);
    const tangentImpulse=clamp(-slip/3.5,-limit,limit);
    ball.v.x+=tangentImpulse*tangent.x;ball.v.y+=tangentImpulse*tangent.y;
    ball.spin-=2.5*tangentImpulse/radius;
    // slip = tangentBefore - spin*R, nên spin cùng dấu với vận tốc dọc băng là ép phê thuận.
    const spinRatio=spinBefore*radius/(Math.abs(tangentBefore)||1e-9)*Math.sign(tangentBefore);
    return {collided:true,axis,side,normalSpeed,reflected,tangentBefore,tangentAfter:dot(ball.v,tangent),spinTransfer:-2.5*tangentImpulse/radius,tangentImpulse,running:spinRatio>.15?1:spinRatio<-.15?-1:0};
  }
  const tangentAxis=axis==='x'?'y':'x'; const tangentBefore=ball.v[tangentAxis]; const tangentAfter=tangentBefore*(1-table.cushionFriction); ball.v[tangentAxis]=tangentAfter; const spinTransfer=(tangentBefore-tangentAfter)/(radius||.035); ball.spin+=spinTransfer*(axis==='x'?1:-1);
  return {collided:true,axis,side,normalSpeed,reflected,tangentBefore,tangentAfter,spinTransfer};
}

const advance=(ball,time)=>{ball.x+=ball.v.x*time;ball.y+=ball.v.y*time;};
/**
 * Bản 6: lùi về đúng lúc chạm trong bước tính, để hướng bật không phụ thuộc bi
 * đã lấn vào nhau bao nhiêu. Trả thời gian đã lùi, dùng để đi tiếp sau va chạm.
 */
function rewindToCushion(ball,axis,limit,dt){
  const late=clamp((ball[axis]-limit)/ball.v[axis]||0,0,dt);advance(ball,-late);return late;
}
function rewindToContact(first,second,ballRadius,dt){
  const x=second.x-first.x,y=second.y-first.y,vx=second.v.x-first.v.x,vy=second.v.y-first.v.y;
  const speed=vx*vx+vy*vy,closing=x*vx+y*vy,reach=2*ballRadius*(1-1e-9),inside=reach*reach-x*x-y*y;
  if(inside<=0||closing>=0)return 0;
  // |d - v*t| = 2R, lấy nghiệm dương: lúc hai bi vừa chạm nhau.
  const late=Math.min(dt,(closing+Math.sqrt(closing*closing+speed*inside))/speed);
  advance(first,-late);advance(second,-late);return late;
}

export function simulatePhysicsShot({balls,force=5,english=0,vertical=0,delivery='Vừa',cutAngle=0,targetBall='one',aimPoint=null,powerScale=20,physicsVersion=1,metersPerUnit=1.42,runToRest=false,tableAspect=1,ballRadius=.035,tableProfile='tournament',timestep=1/120,maxSeconds=runToRest?120:8,frameStride=4,stopSpeed=.004,maxSteps=Math.ceil(maxSeconds/timestep)}){
  if(!Number.isFinite(timestep)||timestep<=0||!Number.isFinite(maxSeconds)||maxSeconds<=0||maxSeconds>120||!Number.isInteger(maxSteps)||maxSteps<=0||maxSteps>120000||!Number.isInteger(frameStride)||frameStride<=0||!Number.isFinite(stopSpeed)||stopSpeed<0)throw new RangeError('Invalid simulation timing');
  if(![force,english,vertical,cutAngle].every(Number.isFinite)||![20,100].includes(powerScale)||!PHYSICS_VERSIONS.includes(physicsVersion)||!Number.isFinite(metersPerUnit)||metersPerUnit<=0||force<0||force>powerScale)throw new RangeError('Invalid shot parameters');
  if(!balls?.cue||!balls?.one||Object.values(balls).some(point=>!point||![point.x,point.y].every(Number.isFinite)))throw new RangeError('Invalid ball positions');
  if(!['one','two'].includes(targetBall)||!balls[targetBall])throw new RangeError('Invalid target ball');
  if(!Number.isFinite(tableAspect)||tableAspect<=0||!Number.isFinite(ballRadius)||ballRadius<=0||ballRadius*2>=Math.min(1,tableAspect))throw new RangeError('Invalid table geometry');
  if(aimPoint&&(![aimPoint.x,aimPoint.y].every(Number.isFinite)||aimPoint.x<0||aimPoint.x>100||aimPoint.y<0||aimPoint.y>100))throw new RangeError('Invalid first cushion point');
  const radius=ballRadius,table=profileFor(tableProfile,physicsVersion);
  const makeBall=position=>({x:(position?.x||0)/100*tableAspect,y:(position?.y||0)/100,v:{x:0,y:0},rolling:{x:0,y:0},spin:0});
  const cue=makeBall(balls.cue),one=makeBall(balls.one),two=makeBall(balls.two);
  const activeBalls=[cue,one,two].filter((ball,index)=>index<2||balls.two);
  const contact=calculateContactPoint({cue,object:targetBall==='two'?two:one,cutAngle,radius});
  const firstAim=aimPoint?{x:aimPoint.x/100*tableAspect,y:aimPoint.y/100}:contact;
  const target=normalize({x:firstAim.x-cue.x,y:firstAim.y-cue.y});
  const strike=computeCueStrike({direction:target,force,english,vertical,delivery,powerScale,physicsVersion,metersPerUnit});cue.v=strike.velocity;cue.spin=strike.spin.side+(physicsVersion===1?strike.spin.vertical:0);if(physicsVersion>=4)cue.spin=-1.25*magnitude(cue.v)/radius*clamp(english,-5,5)/5;if(physicsVersion>=2)cue.rolling={x:cue.v.x*vertical*.3,y:cue.v.y*vertical*.3};
  const frames=[],events=[],activeContacts=new Set();let elapsed=0,steps=0,candidateChecks=0,narrowPhaseChecks=0;
  // Bản 6 ghi thêm tọa độ và chiều ép phê; bản cũ giữ nguyên cấu trúc sự kiện.
  const exact=physicsVersion>=6;
  const at=ball=>physicsVersion>=6?{at:{x:ball.x/tableAspect*100,y:ball.y*100}}:null;
  const snapshot=()=>({time:elapsed,x:cue.x/tableAspect*100,y:cue.y*100,oneX:one.x/tableAspect*100,oneY:one.y*100,twoX:two.x/tableAspect*100,twoY:two.y*100});
  const stopped=()=>activeBalls.every(ball=>magnitude(ball.v)<stopSpeed&&(physicsVersion===1||Math.hypot(ball.v.x-ball.rolling.x,ball.v.y-ball.rolling.y)<stopSpeed));
  frames.push(snapshot());
  while(elapsed<maxSeconds&&steps<maxSteps){
    const stepTime=Math.min(timestep,maxSeconds-elapsed);
    const maxSpeed=Math.max(...activeBalls.map(ball=>magnitude(ball.v)));
    const substeps=powerScale===100?Math.max(1,Math.ceil(maxSpeed*stepTime/(radius*.3))):1;
    const dt=stepTime/substeps;
    for(let sub=0;sub<substeps;sub++){
      for(const ball of activeBalls){
        const friction=applySurfaceFriction({velocity:ball.v,spin:ball.spin,dt,tableProfile:table,ballRadius:radius,physicsVersion,metersPerUnit,rolling:ball.rolling});ball.v=friction.velocity;if(physicsVersion>=2)ball.rolling=friction.rolling;ball.spin=friction.spin;ball.x+=ball.v.x*dt;ball.y+=ball.v.y*dt;
        for(const axis of ['x','y']){
          const extent=axis==='x'?tableAspect:1;
          if(ball[axis]<radius){const late=exact?rewindToCushion(ball,axis,radius,dt):0;ball[axis]=radius;const hit=resolveCushionCollision(ball,{axis,side:'min',tableProfile:table,ballRadius:radius,physicsVersion,metersPerUnit});if(hit.collided)events.push({type:'cushion',ball:activeBalls.indexOf(ball),axis,side:'min',time:elapsed+sub*dt,spin:ball.spin,...at(ball),...(physicsVersion>=6?{running:hit.running}:null)});if(exact)advance(ball,late);}
          if(ball[axis]>extent-radius){const late=exact?rewindToCushion(ball,axis,extent-radius,dt):0;ball[axis]=extent-radius;const hit=resolveCushionCollision(ball,{axis,side:'max',tableProfile:table,ballRadius:radius,physicsVersion,metersPerUnit});if(hit.collided)events.push({type:'cushion',ball:activeBalls.indexOf(ball),axis,side:'max',time:elapsed+sub*dt,spin:ball.spin,...at(ball),...(physicsVersion>=6?{running:hit.running}:null)});if(exact)advance(ball,late);}
        }
      }
      const candidates=spatialPairs(activeBalls,radius*2.2,radius);candidateChecks+=candidates.length;
      for(const [a,b] of candidates){const key=a+':'+b;narrowPhaseChecks++;const late=exact?rewindToContact(activeBalls[a],activeBalls[b],radius,dt):0;const collision=resolveBallCollision(activeBalls[a],activeBalls[b],{radius,physicsVersion});if(collision.collided){if(!activeContacts.has(key))events.push({type:'collision',balls:[a,b],time:elapsed+sub*dt,spin:activeBalls[a].spin,impulse:collision.impulse,tangentImpulse:collision.tangentImpulse,...at(activeBalls[a])});activeContacts.add(key);}if(late){advance(activeBalls[a],late);advance(activeBalls[b],late);}}
      for(const key of activeContacts){const [a,b]=key.split(':').map(Number);if(Math.hypot(activeBalls[b].x-activeBalls[a].x,activeBalls[b].y-activeBalls[a].y)>radius*2.05)activeContacts.delete(key);}
      // Penetration correction must not push a center beyond a cushion.
      for(const ball of activeBalls){ball.x=clamp(ball.x,radius,tableAspect-radius);ball.y=clamp(ball.y,radius,1-radius);}
    }
    elapsed+=stepTime;steps++;if(steps%frameStride===0)frames.push(snapshot());
    if(elapsed>.25&&stopped())break;
  }
  if(frames.at(-1).time!==elapsed)frames.push(snapshot());
  const settled=stopped();
  return {frames,events,final:{cue:{x:cue.x/tableAspect*100,y:cue.y*100},one:{x:one.x/tableAspect*100,y:one.y*100},...(balls.two?{two:{x:two.x/tableAspect*100,y:two.y*100}}:{})},settled,termination:settled?'rest':'budget',finalSpeeds:activeBalls.map(ball=>magnitude(ball.v)),durationMs:Math.round(elapsed*1000),profile:table.name,timestep,frameStride,steps,broadPhase:{algorithm:'uniform-grid',candidateChecks,narrowPhaseChecks},replay:{balls:structuredClone(balls),force,english,vertical,delivery,cutAngle,targetBall,aimPoint:aimPoint?{...aimPoint}:null,powerScale,physicsVersion,metersPerUnit,runToRest,tableAspect,ballRadius,tableProfile,timestep,maxSeconds,frameStride,stopSpeed,maxSteps}};
}
export function replayPhysicsShot(result){if(!result?.replay)throw new TypeError('Simulation result has no replay config');return simulatePhysicsShot(result.replay)}
