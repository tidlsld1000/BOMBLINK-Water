import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,ARENA_MAPS,WIDTH,HEIGHT,DIRECTIONS,wall,visualPosition} from '../public/zodiac-engine.mjs';
import {villageSourcePoint,VILLAGE_LAYOUTS} from '../public/village-layout.mjs';
import {PICKUP_LIFE,addLifetime,supplyReady,itemReady,supplyProgress,pickupOpacity,carryBalloon} from '../public/pickup-lifetime.mjs';
import {createGaitPresenter,guardianMotion} from '../public/arena-motion-v057.mjs';
import {limbAngles,shotPresentation} from '../public/guardian-rig.mjs';
const ctrl={multiplayer:true,players:{},bots:[]};
const advance=(g,time)=>{while(g.elapsed+1e-7<time)g.step(Math.min(.025,time-g.elapsed),ctrl);};
const quiet=g=>{g.nextSupply=[Infinity,Infinity];g.nextLightning=Infinity;g.nextMonster=Infinity;g.nextSanta=Infinity;g.nextCastleShot=Infinity;};
for(const map of ARENA_MAPS){
 test(map+': every open tile is reachable from its own spawn, including castle approaches and court edges',()=>{
  const g=new ZodiacGame({map,teamSize:6});
  for(const team of [0,1]){
   const p=g.players[team*6],queue=[[p.x,p.y]],seen=new Set([p.x+','+p.y]);
   for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i];
    for(const [dx,dy] of DIRECTIONS){const a=x+dx,b=y+dy,k=a+','+b;if(!g.isWall(a,b)&&!seen.has(k)){seen.add(k);queue.push([a,b]);}}
   }
   for(let y=0;y<HEIGHT;y++)for(let x=team?12:0;x<(team?WIDTH:11);x++)if(!g.isWall(x,y))assert.ok(seen.has(x+','+y),map+' '+x+','+y);
   assert.ok(seen.has((team?23:0)+',0'));
   assert.ok(seen.has((team?21:2)+',8'));
   assert.ok(seen.has((team?23:0)+',13'));
  }
  for(let y=0;y<HEIGHT;y++)assert.ok(g.isWall(11,y));
  if(VILLAGE_LAYOUTS[map]){
   const l=VILLAGE_LAYOUTS[map];
   for(let y=0;y<=16;y++){
    const a=villageSourcePoint(map,0,y),b=villageSourcePoint(map,24,y);
    assert.ok(Math.abs(a.x-(l.floorLeft[0]+(l.floorLeft[1]-l.floorLeft[0])*a.t))<1e-7);
    assert.ok(Math.abs(b.x-(l.floorRight[0]+(l.floorRight[1]-l.floorRight[0])*b.t))<1e-7);
   }
  }
 });
 test(map+': each balloon, lightning and delivered special item expires exactly five seconds after landing',()=>{
  const g=new ZodiacGame({map,random:()=>.2});quiet(g);
  const initial=g.supplies[0];assert.equal(initial.landAt,0);assert.equal(initial.expires,5);assert.equal(supplyProgress(initial,0),1);
  g.start();advance(g,.2);
  assert.ok(g.spawnSupply(0));const supply=g.supplies.at(-1);
  g.spawnLightning();const lightning=g.lightning[0];
  g.dropItems(map==='candy'?{carrier:'candy-forest',x:758,y:166.5,z:0}:{x:11.5,y:9,z:1.2},1);
  const item=g.items[0];
  for(const p of [supply,lightning,item])assert.ok(Math.abs(p.expires-p.landAt-PICKUP_LIFE)<1e-8);
  assert.equal(supplyReady(supply,supply.landAt-.01),false);
  assert.equal(itemReady(item,item.landAt-.01),false);
  // Empty the play field of actors except a stationary player away from the pickups.
  for(const p of g.players){p.x=p.team?20:3;p.y=14;}
  advance(g,4.99);assert.ok(g.supplies.includes(initial));
  advance(g,5);assert.ok(!g.supplies.includes(initial));
  advance(g,lightning.expires);assert.ok(!g.lightning.includes(lightning));assert.ok(g.supplies.includes(supply));
  advance(g,supply.expires);assert.ok(!g.supplies.includes(supply));assert.ok(g.items.includes(item));
  advance(g,item.expires);assert.ok(!g.items.includes(item));
 });
 test(map+': pickups wait for actual feet at destination, and transfer begins at ground position',()=>{
  const g=new ZodiacGame({map});quiet(g);g.start();
  const p=g.players[0];p.x=5;p.y=5;
  g.supplies=[addLifetime({x:6,y:5,team:0,at:0},0)];
  assert.ok(g.move(0,1));assert.equal(p.ammo,0);assert.equal(g.supplies.length,1);
  advance(g,.08);assert.equal(p.ammo,0);assert.ok(visualPosition(p,g.elapsed).x<6);
  advance(g,.11);assert.equal(p.ammo,1);assert.equal(g.supplies.length,0);assert.equal(p.balloonPickup.x,6);
  const ground={x:100,y:80,r:20},held={x:151,y:62,r:13};
  assert.deepEqual(carryBalloon(p,p.balloonPickup.at,ground,held),ground);
  const mid=carryBalloon(p,p.balloonPickup.at+.09,ground,held);assert.ok(mid.x>100&&mid.x<151);assert.ok(mid.r>13&&mid.r<20);
  assert.deepEqual(carryBalloon(p,p.balloonPickup.at+.19,ground,held),held);
  assert.equal(pickupOpacity({expires:5},5),0);
 });
}
test('twelve guardians cycle their gait with distance, alternate lift, and settle after stopping',()=>{
 const gait=createGaitPresenter(),players=Array.from({length:12},(_,id)=>({id,character:id,team:id<6?0:1,dir:1,active:true,hp:700,speedUntil:0,x:1,y:id}));
 const phase=new Set();let poses;
 for(let i=0;i<22;i++){
  for(const p of players)p.x=1+i*.12;
  poses=gait.sample(players,p=>p,i/60,1/60,'glacier',true);
  const v=poses.get(6);phase.add(v.gaitPhase);
  assert.ok(v.gaitWeight>=0&&v.gaitWeight<=1);
 }
 assert.ok(phase.size>20);
 for(const p of players){
  const v=poses.get(p.id),a=guardianMotion(p,1,false,false,{...v,gaitPhase:.25}),b=guardianMotion(p,1,false,false,{...v,gaitPhase:.75});
  assert.ok(a.leg>.7&&b.leg<-.7);assert.ok(limbAngles(p.character,a).foreLift>.7&&limbAngles(p.character,b).hindLift>.7);
 }
 for(let i=22;i<60;i++)poses=gait.sample(players,p=>p,i/60,1/60,'glacier',true);
 for(const p of players)assert.equal(guardianMotion(p,1,false,false,poses.get(p.id)).state,'idle');
});
test('moving release starts from actual displayed feet, not the reserved destination',()=>{
 const g=new ZodiacGame();g.start();quiet(g);
 const p=g.players[0];p.x=5;p.y=5;p.ammo=1;g.move(0,1);advance(g,.03);
 assert.ok(g.throwBall(0,.5));const s=g.shots[0],pose=shotPresentation(s);
 assert.ok(s.launch.x<6);assert.ok(Math.abs(pose.x-(s.launch.x+.5+.38))<1e-8);
 assert.equal(p.ammo,0);
});
test('continuous leg mesh never folds during the twelve guardians gait or kick phases',async()=>{
 const {paintRiggedFrame,kickMotion}=await import('../public/guardian-rig.mjs');
 for(let character=0;character<12;character++)for(const leg of [-1,-.5,0,.5,1])for(const kick of [null,kickMotion(.12)]){
  let count=0;
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},drawImage(){},transform(a,b,c,d){assert.ok(a*d-b*c>0,'mesh fold '+character+' '+leg);count++;}};
  paintRiggedFrame(ctx,{sheet:{},sx:0,sy:0,sw:90,sh:120},character,100,{state:'run',leg},{nativeLeft:[2,7].includes(character),kick});
  if(character!==5)assert.ok(count>=40);
 }
});
