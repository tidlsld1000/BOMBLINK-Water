import test from 'node:test';
import assert from 'node:assert/strict';
import {createTouchKick} from '../public/touch-anywhere-kick.mjs';
test('touch kick is owned by a single finger and ignores controls and mouse',()=>{
 const events=[],c=createTouchKick({canStart:()=>true,begin:()=>{events.push('begin');return true},release:()=>events.push('release'),cancel:()=>events.push('cancel')});
 assert.equal(c.down({pointerType:'touch',pointerId:1,excluded:true}),false);
 assert.equal(c.down({pointerType:'mouse',pointerId:1}),false);
 assert.equal(c.down({pointerType:'touch',pointerId:2}),true);
 assert.equal(c.down({pointerType:'touch',pointerId:3}),false);
 assert.equal(c.up({pointerId:3}),false);assert.equal(c.up({pointerId:2}),true);
 assert.deepEqual(events,['begin','release']);
 c.down({pointerType:'touch',pointerId:4});c.cancel({pointerId:4});c.up({pointerId:4});
 assert.deepEqual(events,['begin','release','begin','cancel']);
});
test('touch has no effect without ammo or when spectating or paused',()=>{
 let enabled=false,ready=false,count=0;
 const c=createTouchKick({canStart:()=>enabled,begin:()=>ready,release:()=>count++,cancel:()=>{}});
 assert.equal(c.down({pointerType:'touch',pointerId:1}),false);
 enabled=true;assert.equal(c.down({pointerType:'touch',pointerId:1}),false);
 ready=true;assert.equal(c.down({pointerType:'touch',pointerId:1}),true);c.clear();assert.equal(count,0);
});
