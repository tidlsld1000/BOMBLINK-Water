import test from 'node:test';
import assert from 'node:assert/strict';
import {createConfirmedPath} from '../local-motion.mjs';
import {ARENA_MAPS,canPlayerStep,DIRECTIONS,canPlayerOccupy} from '../zodiac-engine.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
import {directionStream} from '../direction-stream.mjs';
import {movementBench} from '../movement-bench.mjs';
const p={id:0,character:1,team:0,x:3,y:8,dir:1,hp:700,active:true};
function start(){
 const path=createConfirmedPath(p,1,'aqua');
 const frame=(now,player=p)=>path.sample(path.horizon,.016,0,{player,now,time:1});
 return {path,frame};
}
test('local visual starts only along legal edges, including obstacles and team borders',()=>{
 for(const map of ARENA_MAPS)for(const team of [0,1]){
  let open=0,blocked=0;
  for(let y=0;y<16;y++)for(let x=0;x<24;x++){
   if(!canPlayerOccupy(map,team,x,y,1))continue;
   for(const [d,[dx,dy]] of DIRECTIONS.entries()){
    const player={...p,x,y,team},path=createConfirmedPath(player,1,map);
    path.intent(d,0);
    const pos=path.sample(1,.016,0,{player,now:16,time:1});
    const legal=canPlayerStep(map,team,x,y,x+dx,y+dy,1);
    assert.equal(pos.moving,legal);
    if(legal)open++;else blocked++;
   }
  }
  assert.ok(open&&blocked);
 }
});
test('unacknowledged start stays within a quarter tile and settles on release',()=>{
 const {path,frame}=start();
 path.intent(1,0);
 for(let t=16;t<=64;t+=16)assert.ok(frame(t).x<=3.25);
 path.intent(null,65);
 assert.equal(frame(80).x,3.25);
 assert.ok(frame(160).x<3.25);
 frame(176);assert.equal(frame(192).x,3);
 assert.equal(path.horizon,1);
});
test('matching stride is continuous and completes only once',()=>{
 const {path,frame}=start();
 path.intent(1,0);
 let x=3;
 for(let t=16;t<=208;t+=16){
  if(t===96)path.push({...p,x:4,motion:{at:1.05,duration:.11,x0:3,y0:8,x1:4,y1:8}},1.06);
  const pos=frame(t);
  assert.ok(pos.x>=x&&pos.x-x<.2&&pos.x<=4);
  if(t>=96&&t<=176)assert.ok(pos.x>x);
  x=pos.x;
 }
 assert.equal(x,4);
});
test('reverse control, immediate turn, rejection and death do not cut corners',()=>{
 const {path,frame}=start();
 path.intent(1,0);
 assert.ok(frame(16,{...p,reverseUntil:2}).x<3);
 path.intent(2,17);
 assert.equal(frame(32).x,3);
 const down=frame(48);
 assert.ok(down.y>8&&down.x===3);
 path.push({...p,x:4,motion:{at:1.05,duration:.11,x0:3,y0:8,x1:4,y1:8}},1.06);
 assert.equal(frame(64).y,8);
 assert.ok(frame(80).x>3);
 const b=start();b.path.intent(1,0);b.frame(16);
 assert.equal(b.frame(32,{...p,hp:0}).x,3);
});
test('preview affects only the local display and is cleared on resume',()=>{
 const play=createSnapshotPlayback(),state={state:'running',map:'aqua',elapsed:1,players:[p,{...p,id:1}]};
 play.push(state,0);play.direction(0,1,1);
 const sample=play.sample(16,0);
 assert.ok(sample.positions.get(0).x>3);
 assert.equal(sample.positions.get(1).x,3);
 assert.equal(sample.localPlayer.x,3);assert.equal(sample.time,1);
 play.resume(20);assert.equal(play.sample(36,0).positions.get(0).x,3);
});
test('relay stop retries at 32 and 64 ms even if the first two stops vanish',()=>{
 let now=0;const events=[];
 const pad=directionStream(m=>{events.push([now,m.dir]);return true},()=>{},()=>now);
 pad.update(1,true);
 for(now=16;now<=160;now+=16)pad.update(null,true);
 assert.deepEqual(events,[[0,1],[16,null],[48,null],[80,null]]);
});
test('same 12 clients and identical network payload with preview enabled and disabled',()=>{
 const before=movementBench(96,true,false),after=movementBench(96,true,true);
 assert.equal(before.own.median,80);
 assert.ok(after.own.p95<=16);
 assert.equal(after.wrong,0);assert.equal(after.bytes,before.bytes);
 assert.deepEqual(after.remote,before.remote);
});
