import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,canPlayerOccupy} from '../zodiac-engine.mjs';
import {FIELD_OBJECTS} from '../arena-tiles.mjs';
import {itemReady} from '../pickup-lifetime.mjs';
const quiet={multiplayer:true,players:{},bots:[]};
for(const [map,limit,carrier,lead,travel] of [['sky',50,'radiance',1.5,1],['volcano',60,'meteor',0,1.65]]){
 test(map+' scheduled item creation and landing windows',()=>{
  let g=new ZodiacGame({map,teamSize:6,random:()=>.55});g.start();g.nextCastleShot=Infinity;
  let seen=new Set(),kinds=new Set();
  for(let step=0;step<limit*20;step++){
   g.step(.05,quiet);
   if(g.monster)kinds.add(g.monster.kind);
   if(!g.items.length||seen.has(g.items[0].at))continue;
   let first=g.items[0];seen.add(first.at);
   assert.ok(Math.abs(first.at-10*seen.size-lead)<1e-5);
   assert.equal(g.items.length,6);
   assert.equal(g.items.filter(i=>i.team===0).length,3);
   for(const i of g.items){
    assert.equal(i.from.carrier,carrier);assert.ok(canPlayerOccupy(map,i.team,i.x,i.y));
    assert.equal(itemReady(i,i.at+travel-.001),false);
    assert.equal(itemReady(i,i.at+travel),true);
    assert.equal(itemReady(i,i.at+travel+5),false);
   }
   g.pause();let t=g.elapsed;g.step(.1,quiet);assert.equal(g.elapsed,t);g.pause()
  }
  assert.equal(seen.size,limit/10-1);assert.equal(kinds.size,4);
  assert.equal(g.elapsed,limit);assert.equal(g.state,'ended')
 });
 test(map+' ten solid obstacles and legal team starts',()=>{
  assert.equal(FIELD_OBJECTS[map].length,10);
  for(let o of FIELD_OBJECTS[map])assert.ok(!canPlayerOccupy(map,o.x<11?0:1,o.x,o.y));
  for(let teamSize=1;teamSize<=6;teamSize++){
   let g=new ZodiacGame({map,teamSize});
   for(let p of g.players.filter(p=>p.active))assert.ok(g.canOccupy(p.team,p.x,p.y))
  }
 })
}

import {flameX,burnDepth,dragonFlight} from '../realms.mjs';
test('dragon crosses the arena and turns through front view without a jump',()=>{
 for(let t=0;t<200;t+=10){
  const start=dragonFlight(t);
  assert.equal(start.dir,t%20===0?-1:1);
  assert.equal(start.track,start.dir<0?1450:0);
  assert.equal(dragonFlight(t+5).track,725);
  let prev=start;
  for(let n=1;n<=600;n++){
   const p=dragonFlight(t+n/60);
   assert.ok(start.dir*(p.track-prev.track)>=-1e-7);
   assert.ok(start.dir*(p.pose.x-prev.pose.x)>=-1e-7);
   for(const key of ['mouth','impact']){
    assert.ok(Math.abs(p[key]-prev[key])<9);
    assert.ok(p[key]>=0&&p[key]<=1450);
   }
   assert.ok(p.pose.jawY>0&&p.pose.jawY<300);
   assert.ok(Math.abs(p.pose.yaw-prev.pose.yaw)<.021);
   prev=p;
  }
  assert.equal(prev.dir,-start.dir);
  assert.ok(Math.abs(prev.pose.yaw)<1e-7);
  assert.ok(prev.pose.head*prev.pose.tail<0);
  assert.ok(Math.abs(prev.pose.bank)>.2);
  assert.ok(start.dir===-1?flameX(t+8.65)<10:flameX(t+8.65)>1440);
 }
});
test('the camera-facing wing becomes the far wing on each bank',()=>{
 for(const t of [10,20,30,40,50,60]){
  const depth=a=>dragonFlight(a).pose.project(0,200,0).z;
  assert.ok(depth(t-1)*depth(t+1)<0);
  const q=dragonFlight(t).pose;
  assert.ok(q.size>dragonFlight(t-3).pose.size);
  assert.ok(q.project(0,100,0).x-q.project(0,-100,0).x>190);
 }
});
test('the burn advances with each pass without receding',()=>{
 assert.ok(burnDepth(100,13)>burnDepth(1300,13));
 for(let x=0;x<1450;x+=25){
  let prev=0;
  for(let n=0;n<=600;n++){
   const now=burnDepth(x,n/10);
   assert.ok(now>=prev&&now<=1);prev=now;
  }
  assert.ok(prev>.95)
 }
 assert.equal(burnDepth(100,3),0);
 assert.ok(burnDepth(1100,3)>0);
});
test('sky floor spirits gate actual pickups until one second including on pause',()=>{
 for(const kind of ['supplies','lightning','items']){
  const g=new ZodiacGame({map:'sky',random:()=>.3});
  g.start();g.supplies=[];g.elapsed=2;
  if(kind==='supplies')g.spawnSupply(0);
  if(kind==='lightning')g.spawnLightning();
  if(kind==='items')g.dropItems({carrier:'radiance'});
  const p=g.players[0],obj=g[kind][0];
  assert.equal(obj.landAt,3);
  p.x=obj.x;p.y=obj.y;p.ammo=0;p.motion=null;
  g.pause();g.step(.1,quiet);assert.equal(g.elapsed,2);g.pause();
  g.elapsed=2.999;g.collect(p);assert.ok(g[kind].includes(obj));
  g.elapsed=3;g.collect(p);assert.ok(!g[kind].includes(obj));
 }
});

import {flightPose,tailPath} from '../dragon-flight.mjs';
import {FINALE_SECONDS} from '../realms.mjs';
test('both turns keep the entire tapered tail in the plate and attached at the hip',()=>{
 for(let i=8*60;i<=23*60;i++){
  const t=i/60,p=dragonFlight(t).pose,points=tailPath(t,p);
  const hip=p.project(-87,0,26);
  assert.ok(Math.hypot(points[0].x-hip.x,points[0].y-hip.y)<points[0].r);
  assert.ok(points.at(-1).r<1);
  points.forEach(({x,y,r},j)=>{
   assert.ok(x>=r&&x+r<=1450&&y>=r&&y+r<342);
   if(j)assert.ok(Math.hypot(x-points[j-1].x,y-points[j-1].y)<9)
  })
 }
});
test('last pass ends at 60 seconds, then the breath faces the centre of the field',()=>{
 const game=new ZodiacGame({map:'volcano',random:()=>.4});
 game.start();
 for(let i=0;i<1210&&game.state!=='ended';i++)game.step(.05,quiet);
 assert.equal(game.elapsed,60);
 assert.equal(game.state,'ended');
 assert.equal(flightPose(60,1450,0).mouth,dragonFlight(60).mouth);
 for(let a=1.18;a<FINALE_SECONDS;a+=.05){
  const p=flightPose(60+a,1450,1);
  assert.equal(p.mouth,725);
  assert.ok(Math.abs(p.head)+Math.abs(p.bank)<1e-9)
 }
});
