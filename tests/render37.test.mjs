import test from 'node:test';
import assert from 'node:assert/strict';
import {layerSize,surfaceNeeded,overlayNeeded} from '../render-budget.mjs';

test('mobile layers use visible pixels, restore after rotation and respect source limits',()=>{
 assert.deepEqual(layerSize(844,390,1160,867),{width:844,height:390});
 assert.deepEqual(layerSize(390,844,1160,867),{width:390,height:844});
 assert.deepEqual(layerSize(1920,1080,1160,867),{width:1160,height:867});
 assert.deepEqual(layerSize(0,0,1672,941),{width:1,height:1});
});
test('empty overlay skips landed shots but keeps water and airborne warnings',()=>{
 const water=new Map();
 assert.equal(surfaceNeeded([{landed:true}],[]),false);
 assert.equal(overlayNeeded(water,false,[{type:'ability'}]),false);
 assert.equal(overlayNeeded(water,surfaceNeeded([{landed:false}],[]),[]),true);
 water.set('1:1',{electric:true});
 assert.equal(overlayNeeded(water,false,[]),true);
 water.clear();
 assert.equal(overlayNeeded(water,false,[]),false);
});
test('all four transient impact types can activate an otherwise dry layer',()=>{
 for(const type of ['item','cannonHit','shock','splash']){
  const events=[{type}],surface=surfaceNeeded([],events);
  assert.equal(surface,['item','cannonHit'].includes(type));
  assert.equal(overlayNeeded(new Map(),surface,events),true);
 }
});
