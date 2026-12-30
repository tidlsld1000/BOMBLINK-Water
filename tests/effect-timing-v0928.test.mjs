import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {effectProgress} from '../public/effect-timing.mjs';
import {APP_VERSION} from '../public/version.mjs';
test('future snapshot effects are not drawn before their timestamp',()=>{
  assert.equal(effectProgress(2,9.375,.8),null);
  assert.equal(effectProgress(0,5,.75),null);
});
test('effects start at zero and expire at the boundary',()=>{
  assert.equal(effectProgress(10,10,.8),0);
  assert.ok(Math.abs(effectProgress(10.4,10,.8)-.5)<1e-10);
  assert.equal(effectProgress(10.8,10,.8),null);
  assert.equal(effectProgress(99,10,.75),null);
});
test('invalid clocks and durations cannot reach canvas geometry',()=>{
  for(const args of [[NaN,1,1],[1,Infinity,1],[1,1,0],[1,1,-1],[1,1,NaN]])
    assert.equal(effectProgress(...args),null);
});
test('both effect drawing branches use the guarded presentation clock',async()=>{
  const src=await readFile(new URL('../public/zodiac-game.mjs',import.meta.url),'utf8');
  assert.match(src,/effectProgress\(game\.elapsed,e\.at,\.8\);if\(f===null\)continue/);
  assert.match(src,/effectProgress\(game\.elapsed,e\.at,\.75\);if\(f===null\)continue/);
});
test('release version identifies the render fix',()=>assert.equal(APP_VERSION,'0.9.29'));
test('actual effect renderer skips future events and draws active rings with valid radii',async()=>{
  const {runInNewContext}=await import('node:vm');
  const source=await readFile(new URL('../public/zodiac-game.mjs',import.meta.url),'utf8');
  const body=source.slice(source.indexOf('function effects('),source.indexOf('const groundLayer='));
  const radii=[];
  const ctx={save(){},restore(){},beginPath(){},stroke(){},strokeRect(){},
    ellipse(x,y,rx,ry){assert.ok(rx>=0&&ry>=0, 'negative canvas radius');radii.push([rx,ry]);}};
  const game={elapsed:2,events:[{type:'item',at:9.375,x:1,y:1},{type:'cannonHit',at:9.375,x:1,y:1},
    {type:'splash',at:9.375,x:1,y:1},{type:'item',at:1.9,x:1,y:1}]};
  const effects=runInNewContext(body+'; effects;', {game,c:ctx,T:48,effectProgress});
  effects(true);
  assert.equal(radii.length,1);
  game.events=[{type:'splash',at:2,x:1,y:1}];
  // Exercise the initial splash ring before particle drawing.
  effects(true);
  assert.equal(radii.length,1);
});
