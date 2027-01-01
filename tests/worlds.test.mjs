import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,movementCellType,canPlayerStep,canPlayerOccupy,wall} from '../zodiac-engine.mjs';
import {FIELD_OBJECTS,dividerAt} from '../arena-tiles.mjs';
import {centerTiming,centerPhase,supplierEntryPose,centerVisualPoint} from '../center-suppliers.mjs';
import {planetRadius,whalePose,spine} from '../arena-worlds.mjs';
import {referencePoint} from '../reference-arena.mjs';
const quiet={multiplayer:true,players:{},bots:[]};
for(const [map,duration] of [['space',70],['aqua',60],['desert',60]]){
 test(map+' obstacles occupy exactly one tile and every open tile is reachable',()=>{
  const objects=FIELD_OBJECTS[map];
  assert.equal(new Set(objects.map(o=>o.x+24*o.y)).size,objects.length);
  for(const {x,y,w,h} of objects){
   assert.equal(w*h,1);assert.equal(movementCellType(map,x,y),'obstacle');
   for(const team of [0,1])assert.equal(canPlayerOccupy(map,team,x,y),false);
  }
  for(let size=1;size<=6;size++){
   const g=new ZodiacGame({map,teamSize:size});
   for(const p of g.players.filter(p=>p.active))assert.ok(g.canOccupy(p.team,p.x,p.y));
  }
  for(const team of [0,1]){
   const queue=[[team?20:3,9]],seen=new Set();
   while(queue.length){
    const [x,y]=queue.shift(),k=x+24*y;if(seen.has(k))continue;
    seen.add(k);
    for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y+1],[x,y-1]])if(canPlayerStep(map,team,x,y,nx,ny))queue.push([nx,ny]);
   }
   for(let y=0;y<16;y++)for(let x=0;x<24;x++)assert.equal(seen.has(x+24*y),canPlayerOccupy(map,team,x,y));
  }
 });
 test(map+' timed match, four supplier visits, pause and protected drops',()=>{
  const g=new ZodiacGame({map,teamSize:6,random:()=>.35});g.start();
  g.nextCastleShot=Infinity;const visits=new Set();
  for(let i=0;i<4*duration;i++){
   g.step(.25,quiet);
   for(const s of [...g.supplies,...g.items])assert.ok(g.canOccupy(s.team,s.x,s.y));
   for(const s of g.lightning)assert.equal(g.isWall(s.x,s.y),false);
   if(g.monster)visits.add(g.monster.kind);
   if(Math.abs(g.elapsed-(map==='desert'?7:14))<1e-6){
    assert.equal(g.items.filter(o=>o.team===0).length,3);assert.equal(g.items.filter(o=>o.team===1).length,3);
    g.pause();g.step(.25,quiet);assert.equal(Math.round(g.elapsed),map==='desert'?7:14);g.pause();
   }
  }
  assert.equal(g.elapsed,duration);assert.equal(g.state,'ended');assert.equal(visits.size,4);
  if(map==='desert'){
   assert.equal(g.monsterCount,4);
   assert.deepEqual(centerTiming(map),{entry:3.8,hold:3.2,exit:1});
   return;
  }
  assert.deepEqual(centerTiming(map),centerTiming('blossom'));
  const q=centerVisualPoint(map,{row:9},0,(x,y)=>referencePoint(x,y,map));
  for(const age of [0,1,2,3.8,4,6])assert.deepEqual(supplierEntryPose(map,centerPhase(map,age),q),supplierEntryPose('blossom',centerPhase('blossom',age),q));
 });
 test(map+' throws and splash cannot cross back over the actual ridge',()=>{
  const g=new ZodiacGame({map});
  for(let y=0;y<16;y++){
   assert.ok(wall(dividerAt(map,y),y,80,map));
   for(const team of [0,1]){
    const p={x:team?23:0,y,team,hp:700},targets=g.throwTargets(0,p);
    assert.ok(targets.length);
    for(const target of targets){
     assert.ok(g.canOccupy(1-team,target.x,y));
     g.water.clear();g.impact({team,size:7},target.x,y);
     for(const w of g.water.values())assert.ok(g.canOccupy(1-team,w.x,w.y));
    }
   }
  }
 });
}
test('planet grows until the end, whale crosses in alternating directions',()=>{
 assert.ok(planetRadius(0)<planetRadius(.5)&&planetRadius(.5)<planetRadius(1));
 assert.equal(planetRadius(1.1),planetRadius(1));
 assert.ok(whalePose(0).x<0&&whalePose(25.99).x>1672);
 assert.ok(whalePose(26).x>1672&&whalePose(51.99).x<0);
 assert.equal(whalePose(13).dir,1);assert.equal(whalePose(39).dir,-1);
});
test('slow whale turns out of view and keeps joint lengths during strokes and glides',()=>{
 let high=0,low=0;
 for(let i=0;i<520;i++){
  const t=i/10,p=whalePose(t),q=whalePose(t+.05);
  const speed=(q.x-p.x)*p.dir/.05;
  assert.ok(speed>70&&speed<110);
  if(i%260===0)assert.ok(Math.abs(p.x-836)>836+p.width/2);
  const j=spine(p);
  for(let k=1;k<j.length;k++){
   const d=Math.hypot(j[k].x-j[k-1].x,j[k].y-j[k-1].y);
   assert.ok(Math.abs(d-15)<1e-6);
  }
  const tip=j.at(-1).y-161;
  high=Math.max(high,tip);low=Math.min(low,tip);
 }
 assert.ok(high>40&&low< -40);
});
