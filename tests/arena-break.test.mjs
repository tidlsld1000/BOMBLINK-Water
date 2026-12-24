import test from 'node:test';
import assert from 'node:assert/strict';
import {breakMesh,breakStrength,drawArenaBreak} from '../public/arena-break.mjs';
import {referencePoint} from '../public/reference-arena.mjs';
test('break patch spans the divider and both adjacent courts',()=>{
 for(const map of ['beach','candy','blossom']){
  const mesh=breakMesh(9,(x,y)=>referencePoint(x,y,map));
  assert.equal(mesh.length,48);
  const middle=referencePoint(11.5,9.5,map).x;
  assert.ok(mesh.some(p=>p.x<middle)&&mesh.some(p=>p.x>middle));
  assert.equal(breakStrength(null,map),0);
  assert.equal(breakStrength({phase:'hold',f:1},map),map==='candy'?1:0);
  assert.equal(breakStrength({phase:'exit',f:1},map),0);
 }
});
test('blossom and beach never break the ground, even during entry and exit',()=>{
 for(const map of ['blossom','beach'])for(const phase of ['enter','hold','exit'])for(const f of [0,.25,.5,.75,1]){
  assert.equal(breakStrength({phase,f},map),0);
  assert.doesNotThrow(()=>drawArenaBreak(null,{map,phase:{phase,f}}));
 }
 assert.ok(breakStrength({phase:'enter',f:.4},'candy')>0);
});

import {ZodiacGame} from '../public/zodiac-engine.mjs';
test('all four themed characters appear before even the shortest match ends',()=>{
 for(const map of ['beach','candy','blossom'])for(const random of [0,.3,.6,.99]){
  const g=new ZodiacGame({map,random:()=>random});g.start();g.nextCastleShot=Infinity;
  const seen=new Set();
  for(let t=0;t<40.1;t+=.05){
   g.step(.05,{multiplayer:true,bots:[],players:{}});
   if(g.monster)seen.add(g.monster.kind%4);
  }
  assert.deepEqual([...seen].sort(),[0,1,2,3]);
 }
});

import {centerCompanions} from '../public/center-suppliers.mjs';
test('candy and blossom have one supplier per visit; beach keeps two',()=>{
 for(const row of [3,9])for(let kind=0;kind<4;kind++){
  for(const map of ['candy','blossom'])assert.deepEqual(centerCompanions(map,kind,row),[{kind,row}]);
  const [a,b]=centerCompanions('beach',kind,row);
  assert.notEqual(a.kind,b.kind);assert.ok(a.row>=0&&b.row<16&&a.row<b.row);
 }
});
test('candy forest also launches collectible items during a match',()=>{
 const g=new ZodiacGame({map:'candy',random:()=>.4});g.start();g.nextCastleShot=Infinity;
 g.elapsed=4.99;g.step(.02,{multiplayer:true,bots:[],players:{}});
 assert.equal(g.flight.carrier,'candy-forest');
 g.elapsed=7.02;g.step(.02,{multiplayer:true,bots:[],players:{}});
 assert.equal(g.items.filter(i=>i.from?.carrier==='candy-forest').length,2);
});

import {centerPhase,centerTiming,centerVisualPoint,supplierEntryPose,SUPPLIER_SPRITE_HEIGHT} from '../public/center-suppliers.mjs';
test('blossom flies in over four seconds, growing monotonically from quarter size',()=>{
 const anchor=referencePoint(11.5,9.5,'blossom');
 const pose=f=>supplierEntryPose('blossom',{phase:'enter',f},anchor);
 assert.equal(centerTiming('blossom').entry,4);
 assert.equal(pose(0).k,.25);
 assert.ok(anchor.x+pose(0).dx*anchor.scale<anchor.x);
 for(let i=1;i<=100;i++)assert.ok(pose(i/100).k>=pose((i-1)/100).k);
 assert.equal(pose(1).k,1);
 assert.ok(Math.abs(pose(1).dx)<1e-8&&Math.abs(pose(1).dy)<1e-8);
 assert.equal(centerPhase('blossom',4).phase,'hold');
});
test('beach companions breach from the water beside the divider; candy pierces the wall',()=>{
 const buddies=centerCompanions('beach',0,9);
 for(const [i,b] of buddies.entries()){
  const beach=(x,y)=>referencePoint(x,y,'beach'),candy=(x,y)=>referencePoint(x,y,'candy');
  const q=centerVisualPoint('beach',b,i,beach),mid=beach(11.5,b.row+.5);
  assert.ok(Math.abs(q.x-mid.x)>100);
  assert.equal(q.y,mid.y);
  assert.equal(centerVisualPoint('candy',b,i,candy).x,candy(11.5,b.row+.5).x);
  for(const map of ['beach','candy']){
   const pose=f=>supplierEntryPose(map,{phase:'enter',f},q,i);
   assert.ok(pose(0).dy>SUPPLIER_SPRITE_HEIGHT);
   assert.ok(pose(.5).dy<pose(0).dy);
   if(map==='beach')assert.ok(pose(1).dy*q.scale<=-69);
   else assert.ok(Math.abs(pose(1).dy)<1e-8);
   assert.equal(centerTiming(map).entry,.8);
  }
 }
});

import {supplierBounds,supplierCutouts,cutSupplierForCombat,SUPPLIER_MAX_HEIGHT,SUPPLIER_IDLE_ALPHA,drawCenterEvent} from '../public/center-suppliers.mjs';
import {priorityWaterEdges} from '../public/reference-arena.mjs';
test('only overlapping combat areas are cut out, with full supplier opacity',()=>{
 for(const map of ['beach','blossom','candy']){
  const project=(x,y)=>referencePoint(x,y,map),q=centerVisualPoint(map,{row:9},0,project);
  assert.ok(q.scale*SUPPLIER_SPRITE_HEIGHT<=SUPPLIER_MAX_HEIGHT[map]+1e-8);
  const b=supplierBounds(map,q,{phase:'hold',f:1});
  assert.equal(SUPPLIER_IDLE_ALPHA,1);
  const inside={left:b.left+10,right:b.left+20,top:b.top+10,bottom:b.top+20};
  const outside={left:b.right+100,right:b.right+120,top:b.top,bottom:b.bottom};
  assert.equal(supplierCutouts([b],[inside,outside]).length,1);
  assert.equal(supplierCutouts([b],[]).length,0);
 }
});
test('combat cutouts use destination-out on the decorative layer',()=>{
 const ops=[],ctx=new Proxy({},{get:(o,k)=>o[k]??((...a)=>ops.push([k,...a])),set:(o,k,v)=>{o[k]=v;ops.push([k,v]);return true;}});
 cutSupplierForCombat(ctx,[{left:1,right:10,top:2,bottom:20}]);
 assert.ok(ops.some(([k,v])=>k==='globalCompositeOperation'&&v==='destination-out'));
 assert.ok(ops.some(([k])=>k==='roundRect'));
});
test('beach supplier draws no added splash',()=>{
 const calls=[],ctx=new Proxy({},{get:(_,k)=>k==='globalAlpha'?1:(...a)=>calls.push([k,...a]),set:()=>true});
 const layer={width:1672,height:941,getContext:()=>ctx};
 const result=drawCenterEvent(ctx,{layer,map:'beach',monster:{kind:0,row:9,start:10},elapsed:10.4,project:(x,y)=>referencePoint(x,y,'beach')});
 assert.equal(result.count,2);
 assert.ok(!calls.some(([k])=>['ellipse','arc','createRadialGradient','createLinearGradient','fill','stroke'].includes(k)));
});
test('water edges follow connected cells and electric boundaries',()=>{
 const water=new Map([['5,5',{x:5,y:5,electric:false}],['6,5',{x:6,y:5,electric:true}]]);
 for(const map of ['beach','candy','blossom','glacier']){
  const [wet,electric]=priorityWaterEdges(water,map);assert.equal(wet.length,6);assert.equal(electric.length,4);
 }
});
test('four single-character visits rotate every ten seconds',()=>{
 for(const map of ['candy','blossom']){
  const game=new ZodiacGame({map,random:()=>0});game.start();game.nextCastleShot=Infinity;
  const events=[];
  for(let t=0;t<40.1;t+=.05){game.step(.05,{multiplayer:true,bots:[],players:{}});
   if(game.monster&&!events.some(e=>e.start===game.monster.start)){
    const shown=centerCompanions(map,game.monster.kind,game.monster.row);assert.equal(shown.length,1);
    events.push({start:game.monster.start,kind:shown[0].kind});
   }
  }
  assert.deepEqual(events,[{start:10,kind:0},{start:20,kind:1},{start:30,kind:2},{start:40,kind:3}]);
 }
});
