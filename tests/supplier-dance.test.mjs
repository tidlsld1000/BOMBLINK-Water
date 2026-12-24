import test from 'node:test';
import assert from 'node:assert/strict';
import {SUPPLIER_SCALE,danceVertex} from '../public/supplier-dance.mjs';
import {countdownCue,createCountdownCues} from '../public/countdown-cues.mjs';
test('suppliers are four times larger and limbs alternate through a dance cycle',()=>{
 assert.equal(SUPPLIER_SCALE,4);
 const a=danceVertex(.12,.4,.25),b=danceVertex(.12,.4,.75);
 assert.notDeepEqual(a,b);
 assert.notDeepEqual(danceVertex(.3,.93,.25),danceVertex(.3,.93,.75));
 assert.ok(Math.abs(danceVertex(.1,.4,0)[0]-danceVertex(.1,.4,1)[0])<1e-8);
});
test('countdown cues follow the three seconds and start',()=>{
 assert.deepEqual([3,2,1].map(t=>countdownCue('countdown',t,0)),['3','2','1']);
 assert.equal(countdownCue('running',0,0),'start');
 assert.equal(countdownCue('running',0,1),null);
 const cues=createCountdownCues();for(const n of [3,2,1])cues.sync('countdown',n,0,true,.5);
 cues.stop();
});
test('dance alternates limbs throughout the cycle with a visible amplitude',()=>{
 const range=(u,v)=>{const ys=Array.from({length:16},(_,i)=>danceVertex(u,v,i/16)[1]);return Math.max(...ys)-Math.min(...ys);};
 for(const u of [.12,.88])assert.ok(range(u,.45)>.25);
 assert.ok(range(.3,.95)>.25);
});
