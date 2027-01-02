import test from 'node:test';
import assert from 'node:assert/strict';
import {roundedPath,lastMatching} from '../compat69.mjs';
import {actionPhase} from '../zodiac-animation.mjs';
import {createInputFeedback} from '../input-feedback.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
test('native Canvas roundRect is preserved when available',()=>{
 const calls=[],ctx={roundRect(...args){calls.push(args)}};
 roundedPath(ctx,1,2,10,8,3);assert.deepEqual(calls,[[1,2,10,8,3]]);
});
test('older Canvas rounded path is closed, bounded, supports tiny controls and independent subpaths',()=>{
 const calls=[],ctx=Object.fromEntries(['moveTo','lineTo','arcTo','closePath'].map(k=>[k,(...args)=>calls.push([k,...args])]));
 roundedPath(ctx,10,20,8,4,10);roundedPath(ctx,0,0,0,6,4);
 assert.equal(calls.filter(x=>x[0]==='moveTo').length,2);assert.equal(calls.filter(x=>x[0]==='closePath').length,2);
 assert.ok(calls.slice(0,10).filter(x=>x[0]==='arcTo').every(x=>x.at(-1)===2));
 assert.ok(calls.slice(10).filter(x=>x[0]==='arcTo').every(x=>x.at(-1)===0));
 assert.ok(calls.flatMap(x=>x.slice(1)).every(Number.isFinite));
});
test('reverse lookup works without Array.findLast, chooses latest and does not mutate input',()=>{
 const a=Object.freeze([{owner:1,at:1},{owner:0,at:2},{owner:1,at:3}]);
 assert.equal(lastMatching(a,x=>x.owner===1),a[2]);assert.equal(lastMatching(a,x=>x.owner===9),undefined);
 assert.equal(lastMatching(undefined,()=>true),undefined);
 assert.deepEqual(a.map(x=>x.at),[1,2,3]);
});
test('kick animation and local prediction work without the modern Array.findLast API',()=>{
 const original=Array.prototype.findLast;
 try{
  Array.prototype.findLast=undefined;
  const actions=[{owner:0,at:1},{owner:0,at:2},{owner:1,at:2.1}];
  assert.ok(Math.abs(actionPhase(actions,0,2.2)-.2/.7)<1e-8);
  assert.equal(actionPhase(actions,0,3),null);
  let clock=0;
  const feedback=createInputFeedback(()=>clock),p={id:0,team:0,hp:700,ammo:1,throwCd:0,x:3,y:8};
  feedback.release(p,2);clock=200;assert.ok(Math.abs(feedback.phase(actions,p,2.2)-200/700)<1e-8);
  const play=createSnapshotPlayback();
  play.push({state:'running',map:'glacier',elapsed:2,players:[{...p,character:1,active:true,dir:1}],shots:[],actions},0);
  assert.equal(play.sample(0,0).localPlayer.id,0);
 }finally{Array.prototype.findLast=original;}
});
