import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {centerCompanions,centerVisualPoint,centerPhase,centerTiming,supplierPresentationPose,supplierBounds,drawCenterEvent,cutBeachWater,SUPPLIER_SPRITE_HEIGHT} from '../public/center-suppliers.mjs';
import {referencePoint,referenceCorners} from '../public/reference-arena.mjs';
import {installSupplierClear} from '../public/supplier-dance.mjs?v=090';
const project=(x,y)=>referencePoint(x,y,'beach');
const mock=()=>{const calls=[];const ctx=new Proxy({},{get:(o,k)=>o[k]??((...a)=>calls.push([k,...a])),set:(o,k,v)=>{o[k]=v;calls.push([k,v]);return true;}});return {ctx,calls,layer:{width:1672,height:941,getContext:()=>ctx}};};
const art={naturalWidth:310,naturalHeight:308,complete:true};
test('both beach creatures breach the real water, overshoot and dance well above their emergence point without clipping',()=>{
 for(const row of [3,9])for(let kind=0;kind<4;kind++){
  const entries=centerCompanions('beach',kind,row).map((b,i)=>({b,i,q:centerVisualPoint('beach',b,i,project)}));
  assert.equal(entries.length,2);
  for(const {q,i} of entries){
   const pose=age=>supplierPresentationPose('beach',centerPhase('beach',age),q,i,age,false);
   const {entry,hold}=centerTiming('beach');
   const h=q.scale*SUPPLIER_SPRITE_HEIGHT;
   const p0=pose(0),settled=pose(entry);
   assert.ok(p0.dy*q.scale>h);
   assert.ok(settled.dy*q.scale<=-69);
   assert.ok(q.y+settled.dy*q.scale<=355.001);
   assert.ok(h>=210,'large, readable artwork');
   let peak=Infinity;
   for(let j=0;j<=80;j++){
    const age=entry*j/80,p=pose(age),foot=q.y+p.dy*q.scale;
    peak=Math.min(peak,foot);
    assert.ok(foot-h>=0,'no cropped heads');
   }
   assert.ok(peak<q.y+settled.dy*q.scale-5,'visible leap above hold height');
   for(let age=entry;age<entry+hold;age+=.025){
    const p=pose(age),b=supplierBounds('beach',q,centerPhase('beach',age),i,age,false);
    assert.ok(q.y+p.dy*q.scale-h>=12);
    assert.ok(b.bottom<q.y-40);
   }
   const end=pose(entry+hold-.00001),exit=pose(entry+hold);
   assert.ok(Math.abs(end.dy-exit.dy)<.01,'no abrupt drop at exit');
  }
  const a=entries[0].q,b=entries[1].q;
  assert.ok(b.x+b.airShift-(a.x+a.airShift)>370,'pair has separate silhouettes');
 }
});
test('beach combat masking erases exact wet tile polygons, not giant actor or projectile rectangles',()=>{
 const {ctx,calls}=mock();
 const corners=referenceCorners(8,3,'beach');
 const n=cutBeachWater(ctx,[{kind:'water',corners},{kind:'actor',left:0,right:1672,top:0,bottom:941},{kind:'shot',left:0,right:1672,top:0,bottom:941}]);
 assert.equal(n,1);
 assert.equal(calls.filter(([k])=>k==='moveTo').length,1);
 assert.equal(calls.filter(([k])=>k==='lineTo').length,3);
 assert.ok(!calls.some(([k])=>k==='roundRect'));
});
test('two decoded beach sprites are actually drawn under dense foreground combat and low-motion preference',()=>{
 for(const row of [3,9])for(const reduced of [false,true])for(let kind=0;kind<4;kind++){
  const {ctx,layer,calls}=mock();
  const rects=[{kind:'actor',left:0,top:0,right:1672,bottom:941},{kind:'shot',left:0,top:0,right:1672,bottom:941}];
  for(let y=0;y<16;y++)for(let x=0;x<24;x++){
   const q=referenceCorners(x,y,'beach');
   rects.push({kind:'water',corners:q,left:Math.min(...q.map(p=>p.x)),right:Math.max(...q.map(p=>p.x)),top:Math.min(...q.map(p=>p.y)),bottom:Math.max(...q.map(p=>p.y))});
  }
  const result=drawCenterEvent(ctx,{layer,map:'beach',monster:{kind,row,start:10},elapsed:11.4,project,reduced,combatRects:rects,images:[art,art,art,art]});
  assert.equal(result.count,2);assert.equal(result.drawn,2);assert.equal(result.alpha,1);
  assert.equal(calls.filter(([k])=>k==='drawImage').length,3);
  assert.ok(!calls.some(([k])=>k==='roundRect'));
 }
});
test('prepared beach bitmap is rendered even while its HTML image is not decoded',()=>{
 const {ctx,layer}=mock(),pending={complete:false,naturalWidth:0,naturalHeight:0},bitmap={width:309,height:308};
 installSupplierClear(pending,bitmap);
 const result=drawCenterEvent(ctx,{layer,map:'beach',monster:{kind:0,row:9,start:10},elapsed:11,project,images:[pending,art,art,art]});
 assert.equal(result.drawn,2);
});
test('all four original beach PNGs are present and match their expected transparent sprite dimensions',()=>{
 for(let i=0;i<4;i++){
  const png=readFileSync(new URL('../public/supply-beach-'+i+'-v084.png',import.meta.url));
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.ok(png.readUInt32BE(16)>=300);
  assert.equal(png[25],6,'RGBA source');
 }
});
