import test from 'node:test';
import assert from 'node:assert/strict';
import {movementBench} from '../movement-bench.mjs';
import {benchmark} from '../six-bench.mjs';
import {createConfirmedPath} from '../local-motion.mjs';

test('6v6: early starts under periodic loss do not change destinations or local feedback',()=>{
 const r=movementBench(96,true);
 assert.equal(r.own.n,192);assert.equal(r.remote.n,2112);
 assert.ok(r.remote.median<=128&&r.remote.p95<=176);
 assert.ok(r.own.p95<=8);assert.equal(r.wrong,0);
});
test('6v6: missed snapshots during volleys keep remote actors moving',()=>{
 const r=benchmark(true,true,true);
 assert.equal(r.remoteShots,121);assert.equal(r.shots,11);
 assert.ok(r.checks>7500&&r.stalls<30);assert.ok(r.kBps<80);
});
test('a long outage ends on the approved square and never creates a second step',()=>{
 const p={id:0,x:3,y:4,team:0,active:true,hp:700,character:0};
 const path=createConfirmedPath(p,0,'aqua');
 path.push({...p,x:4,motion:{at:.2,duration:.11,x0:3,y0:4,x1:4,y1:4}},.21);
 let x=3;
 for(let i=0;i<60;i++){
  const a=path.sample(.4,.016,0,null,true);
  assert.ok(a.x>=x&&a.x<=4);assert.equal(a.y,4);x=a.x;
 }
 assert.equal(x,4);assert.equal(path.sample(.4,.016,0,null,true).moving,false);
});
