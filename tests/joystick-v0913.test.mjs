import test from 'node:test';
import assert from 'node:assert/strict';
import {joystickVector,tryLandscape} from '../public/mobile-joystick.mjs';
test('joystick maps full circular drag to the existing four-direction movement with a dead zone',()=>{
 assert.equal(joystickVector(0,0).direction,undefined);
 assert.equal(joystickVector(20,3).direction,1);
 assert.equal(joystickVector(-20,3).direction,3);
 assert.equal(joystickVector(3,20).direction,2);
 assert.equal(joystickVector(3,-20).direction,0);
 assert.ok(Math.hypot(...Object.values(joystickVector(100,100)).slice(0,2))<=50.0001);
});
test('orientation failure is safely reported',async()=>{
 assert.equal(await tryLandscape({documentElement:{requestFullscreen:async()=>{throw Error('no');}}},null),false);
 let locked=false;assert.equal(await tryLandscape({fullscreenElement:true},{lock:async()=>{locked=true;}}),true);assert.equal(locked,true);
});
