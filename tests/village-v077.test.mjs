import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {ZodiacGame,DURATION} from '../public/zodiac-engine.mjs';
import {VILLAGE_ART_RECTS,referencePoint,REF_WIDTH,REF_HEIGHT} from '../public/reference-arena.mjs';

test('original spring and beach art retain exact uploaded bytes and aspect ratio',async()=>{
 const originals=[
  ['blossom',1103,620,'66a34fd03fd82f435c7c26cc8f5fa2e69f278be757695af051f241b86a31e489'],
  ['beach',1108,614,'41488d3ac526697278cfa5e7c05ae1999dc26527440096e83a5062e073310de4']
 ];
 for(const [map,w,h,sha] of originals){
  const bytes=await readFile(new URL('../public/arena-'+map+'-original-v'+(map==='beach'?'079':'077')+'.webp',import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  const rect=VILLAGE_ART_RECTS[map];assert.ok(Math.abs(rect.w/rect.h-w/h)<1e-9);
  assert.ok(rect.w<=REF_WIDTH+1e-6&&rect.h<=REF_HEIGHT+1e-6);
 }
});
test('all three village splashes stay on playable floor and share projected geometry',()=>{
 for(const map of ['blossom','candy','beach']){
  const g=new ZodiacGame({map,random:()=>.3});
  // The new photo-aligned plane clips outer cells near the camera.
  // Exercise the actual inner/outer valid impact cells at each depth.
  for(const [team,wanted,y] of [[0,12,0],[0,20,9],[0,23,15],[1,10,0],[1,3,9],[1,0,15]]){
   let x=wanted;
   while(g.isWall(x,y)&&(team===0?x>12:x<10))x+=team===0?-1:1;
   assert.equal(g.isWall(x,y),false);
   g.impact({team,owner:team?6:0,size:7,charge:true},x,y);
   const e=g.events.at(-1);
   assert.equal(e.x,x);assert.equal(e.y,y);
   assert.ok(e.cells.some(([a,b])=>a===x&&b===y));
   for(const [a,b] of e.cells){
    assert.equal(g.isWall(a,b),false);
    assert.ok(g.water.has(a+','+b));
    const points=[referencePoint(a,b,map),referencePoint(a+1,b,map),referencePoint(a,b+1,map)];
    assert.ok(points[1].x>points[0].x&&points[2].y>points[0].y);
   }
  }
  assert.equal([...g.water.values()].some(w=>g.isWall(w.x,w.y)),false);
  assert.equal(DURATION,116);
 }
});
