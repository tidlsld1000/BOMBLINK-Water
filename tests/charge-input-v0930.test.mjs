import test from 'node:test';
import assert from 'node:assert/strict';
import {createChargeInput} from '../public/charge-input.mjs';
import {createTouchKick} from '../public/touch-anywhere-kick.mjs';
function fixture(){
 let time=1000,id=0;const fired=[];
 const input=createChargeInput({now:()=>time,eligible:()=>id,fire:(charge,seconds)=>fired.push({charge,seconds})});
 return {input,fired,advance:n=>time+=n,select:n=>id=n};
}
test('a second finger or keyboard release cannot fire a surface charge',()=>{
 const {input,fired,advance}=fixture();
 assert.equal(input.begin('surface'),true);
 assert.equal(input.begin('button:2'),false);
 assert.equal(input.release('button:2'),false);
 assert.equal(input.release('keyboard'),false);
 assert.equal(input.cancel('button:2'),false);
 advance(450);assert.equal(input.release('surface'),true);
 assert.equal(fired.length,1);assert.equal(fired[0].charge.id,0);
 assert.equal(fired[0].seconds,.45);
 assert.equal(input.release('surface'),false);
});
test('button ownership survives other pointers and capture loss cancels only its owner',()=>{
 const {input,fired}=fixture();
 input.begin('button:11');
 assert.equal(input.cancel('button:12'),false);
 assert.equal(input.release('button:12'),false);
 assert.equal(input.cancel('button:11'),true);
 assert.equal(input.release('button:11'),false);
 assert.equal(fired.length,0);
});
test('keyboard, surface and button can charge in sequence without sharing ownership',()=>{
 const {input,fired,advance}=fixture();
 const touch=createTouchKick({canStart:()=>!input.current,begin:()=>input.begin('surface'),
  release:()=>input.release('surface'),cancel:()=>input.cancel('surface')});
 input.begin('keyboard');
 assert.equal(touch.down({pointerType:'touch',pointerId:1}),false);
 input.release('keyboard');
 touch.down({pointerType:'touch',pointerId:1});
 input.cancel(); // match reset
 assert.equal(input.begin('button:2'),true);
 touch.cancel({pointerId:1}); // stale capture must not cancel the new charge
 advance(100);assert.equal(input.release('button:2'),true);
 assert.equal(fired.length,2);
});
test('ineligible players cannot start charging and cancellation never fires',()=>{
 const {input,fired,select}=fixture();select(null);
 assert.equal(input.begin('keyboard'),false);
 select(3);assert.equal(input.begin('keyboard'),true);
 assert.equal(input.cancel(),true);assert.equal(fired.length,0);
});
