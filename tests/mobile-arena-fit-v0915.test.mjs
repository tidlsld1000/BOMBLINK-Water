import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaFit} from '../public/mobile-arena-fit.mjs';
test('landscape fills the viewport without cropping arena corners',()=>{
 const f=arenaFit(844,390,1672,941,true);
 assert.equal(f.x,0);assert.equal(f.y,0);
 assert.ok(Math.abs(f.scaleX*1672-844)<1e-8);
 assert.ok(Math.abs(f.scaleY*941-390)<1e-8);
});
test('regular layout retains proportions',()=>{
 const f=arenaFit(844,390,1672,941,false);
 assert.equal(f.scaleX,f.scaleY);
 assert.ok(f.x>=0&&f.y>=0);
});
