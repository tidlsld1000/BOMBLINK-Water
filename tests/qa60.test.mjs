import test from 'node:test';
import assert from 'node:assert/strict';
import {createQaMetrics} from '../qa-metrics.mjs';
import {createChargeInput} from '../charge-input.mjs';
const sample={map:'sky',mode:'solo',state:'running',now:0,elapsed:0,duration:50,drawn:true,paintMs:4};
test('QA input counters are per-round, bounded to known categories, and exclude raw input',()=>{
 const q=createQaMetrics();q.input('keyboardMove');q.sample(sample);
 for(const key of ['keyboardMove','touchMove','touchMove','touchEnd','chargeStarted','chargeReleased','backgrounded','orientationChanged','private data','__proto__'])q.input(key);
 q.suspend();q.sample({...sample,state:'ended',now:3000,elapsed:3});
 const r=q.report();assert.equal(r.schema,3);
 assert.deepEqual(r.rounds[0].inputs,{keyboardMove:1,touchMove:2,touchEnd:1,chargeStarted:1,chargeRejected:0,chargeReleased:1,chargeCancelled:0,orientationChanged:1,backgrounded:1});
 assert.ok(!JSON.stringify(r).includes('private data'));
 q.sample({...sample,map:'beach',now:4000});assert.equal(q.current().inputs.touchMove,0);
});
test('QA observes charge lifecycle without changing ownership, timing or fire semantics',()=>{
 let clock=0,eligible=null,events=[],fires=[];
 const c=createChargeInput({now:()=>clock,eligible:()=>eligible,fire:(x,s)=>fires.push([x.id,s]),observe:e=>events.push(e)});
 assert.equal(c.begin('keyboard'),false);eligible='player';assert.equal(c.begin('keyboard'),true);
 assert.equal(c.begin('surface'),false);assert.equal(c.release('surface'),false);clock=420;c.present();clock=450;
 assert.equal(c.release('keyboard',true),true);assert.deepEqual(fires,[['player',.42]]);
 assert.equal(c.begin('surface'),true);assert.equal(c.cancel('keyboard'),false);assert.equal(c.cancel('surface'),true);
 assert.deepEqual(events,['chargeRejected','chargeStarted','chargeRejected','chargeReleased','chargeStarted','chargeCancelled']);
});
test('QA tracks partial running rounds separately from completed matches',()=>{
 const q=createQaMetrics();q.sample(sample);q.input('touchMove');q.sample({...sample,now:20,elapsed:.02});assert.equal(q.report().current.inputs.touchMove,1);
 q.sample({...sample,state:'ready',now:21});assert.equal(q.report().rounds[0].status,'aborted');assert.equal(q.report().current,null);
});
