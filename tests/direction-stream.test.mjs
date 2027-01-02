import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directionStream} from '../direction-stream.mjs';
import {joystickVector} from '../mobile-joystick.mjs';

const right=joystickVector(48,0).direction,left=joystickVector(-48,0).direction;
function pad(relay=true){
 let now=0,fail=false;
 const wire=[],changes=[];
 const stream=directionStream(m=>{
  if(fail)return false;
  wire.push([now,m.dir]);return true;
 },d=>changes.push(d),()=>now);
 return {wire,changes,reset:stream.reset,frame(t,d,blocked=false){
  now=t;fail=blocked;stream.update(d,relay);
 }};
}
test('release survives loss of two relay packets with no repeated gait',()=>{
 const p=pad();
 p.frame(0,right);p.frame(45,right);p.frame(90,right);
 for(let t=100;t<501;t+=10)p.frame(t,undefined);
 assert.deepEqual(p.wire,[[0,1],[90,1],[100,null],[140,null],[180,null]]);
 assert.deepEqual(p.changes,[1,null]);
});
test('quick reversal cancels any unsent stops and reset clears retries',()=>{
 const p=pad();
 p.frame(0,right);p.frame(10);p.frame(24,left);p.frame(75,left);p.frame(114,left);
 p.frame(120);p.reset();p.frame(125);p.frame(200);
 assert.deepEqual(p.wire,[[0,1],[10,null],[24,3],[114,3],[120,null],[125,null]]);
});
test('direct channels send one stop and retry failed local sends next frame',()=>{
 const p=pad(false);
 p.frame(0,right);p.frame(15,undefined,true);p.frame(30);p.frame(100);p.frame(200);
 assert.deepEqual(p.wire,[[0,1],[30,null]]);
});
