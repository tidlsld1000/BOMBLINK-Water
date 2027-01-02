import test from 'node:test';
import assert from 'node:assert/strict';
import {benchmark} from '../six-bench.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
import {shotPresentation} from '../guardian-rig.mjs';
import {actionPhase} from '../zodiac-animation.mjs';

for(const [relay,loss,limit] of [[false,false,95],[true,false,106],[true,true,113]]){
 test('6v6 volley presentation: '+(relay?96:32)+'ms, loss='+loss,()=>{
  const r=benchmark(relay,loss,true);
  assert.equal(r.remoteShots,121);assert.equal(r.shots,11);
  assert.ok(r.remoteMs<limit);assert.ok(r.firstMs<=20);
  assert.ok(r.stalls<=11);
 });
}
for(const distance of [2,9,16]){
 test('confirmed kick and projectile stay aligned until impact, distance '+distance,()=>{
  const play=createSnapshotPlayback(),end=.8+distance*.065;
  let before=-1,early=false,done=false,frames=[];
  for(let now=0;now<2300;now+=8){
   if(now%32===0){
    const elapsed=now/1000,age=elapsed-.8,steps=Math.floor(age/.065);
    const shot={id:22,owner:6,launch:{x:12,y:8},distance,steps,clock:age-steps*.065,x:12-steps,y:8,dx:-1,dy:0,targetX:12-distance,targetY:8};
    const frame={state:'running',map:'beach',elapsed,players:[],shots:age>=0&&elapsed<end?[shot]:[],actions:age>=0&&age<.7?[{owner:6,at:.8}]:[],hit:elapsed>=end};
    frames.push([frame,JSON.stringify(frame)]);play.push(frame,now);
   }
   const view=play.sample(now,0);
   assert.ok(view.shots.length<=1);
   if(view.state.hit){assert.ok(view.time>=end-1e-7);done=true}
   if(!view.shots.length){if(before>=0)assert.ok(done);continue}
   assert.ok(!done);
   if(view.time<.8)early=true;
   const shot=view.shots[0],pos=shotPresentation(shot,shot.renderAge??view.time-view.state.elapsed);
   assert.ok(pos.progress>=before-1e-7);
   if(view.time<1) {
    // The foot follows through after the ball reaches its target. Flight stops at 100%.
    const phase=actionPhase(view.actions,6,view.time);
    assert.notEqual(phase,null);
    assert.ok(Math.abs(Math.min(phase*.7,distance*.065)-pos.progress*distance*.065)<1e-6,JSON.stringify({now,time:view.time,end,phase,progress:pos.progress}));
   }
   if(view.time>=.8+Math.min(.22,distance*.065*.65))assert.ok(Math.abs(pos.progress-Math.min(1,(view.time-.8)/(distance*.065)))<1e-6);
   before=pos.progress;
  }
  assert.ok(early&&done);
  for(const [f,original] of frames)assert.equal(JSON.stringify(f),original);
 });
}
