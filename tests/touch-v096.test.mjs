import test from 'node:test';
import assert from 'node:assert/strict';
import {createTouchDirections} from '../public/touch-controls.mjs';
test('two simultaneous fingers release independently and cancel safely',()=>{
 const out=[],d=createTouchDirections(x=>out.push(x));
 d.down(1,0);d.down(2,1);d.up(2);d.up(1);
 assert.deepEqual(out,[0,1,0,undefined]);
 d.down(3,2);d.clear();d.up(3);assert.equal(out.at(-1),undefined);
});
