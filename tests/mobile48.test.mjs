import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderBudget} from '../render-budget.mjs';
import {drawReferenceWater} from '../reference-arena.mjs';

function paints(hz,low,touch){
 const b=createRenderBudget();let n=0;
 b.begin(-100,true);
 if(low)for(let i=0;i<3;i++)b.record(21);
 for(let i=0;i<hz;i++)if(b.begin(i*1000/hz,true,true,touch))n++;
 return n;
}
test('busy mobile 6v6 reduces duplicate paints only at high refresh',()=>{
 for(const hz of [60,90,120,144]){
  assert.equal(paints(hz,true,true),hz>=120?hz/2:hz);
  assert.equal(paints(hz,false,true),hz);
  assert.equal(paints(hz,true,false),hz);
 }
});
test('background, resume and quality recovery',()=>{
 const b=createRenderBudget();b.begin(0,true);
 for(let j=0;j<3;j++)b.record(25);
 assert.ok(b.low);assert.ok(!b.begin(8,true,false,true));
 assert.ok(b.begin(10,true,true,true));
 for(let i=1;i<=370;i++)if(b.begin(10+i*1000/120,true,true,true))b.record(7);
 assert.equal(b.low,false);
});
test('wet tiles keep one distinct lightning path per electric tile',()=>{
 let strokes=0,starts=0,bolts=0,rings=0;
 const c={save(){},restore(){},beginPath(){starts=0},moveTo(){starts++},lineTo(){},closePath(){},clip(){},fill(){},quadraticCurveTo(){},ellipse(){rings++},createLinearGradient(){return {addColorStop(){}}},stroke(){strokes++;if(this.strokeStyle==='#fffce0')bolts+=starts}};
 const water=new Map();
 for(let x=0;x<20;x++)for(let y=0;y<10;y++)water.set(x+','+y,Object.freeze({x,y,electric:(x+y)%4===0}));
 drawReferenceWater(c,water,22,false,true,'beach');
 assert.equal(rings,50);assert.equal(bolts,50);assert.ok(strokes<=11);
});
