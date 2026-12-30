import test from 'node:test';
import assert from 'node:assert/strict';
import {createLedger,mountProbe,summaryText} from '../touch-diagnostics.mjs';
import {chargePower} from '../zodiac-engine.mjs';
const target={x:14,y:4};
const hit=(probe,id=probe,x=14)=>({probe,id,owner:0,type:'splash',x,y:4});
const observe=(l,...events)=>l.observe({selected:0,events});
test('ten moving hits in request order, delayed impacts and replayed frames',()=>{
 const l=createLedger();
 for(let i=1;i<=10;i++)l.request(i,target,{moving:true,full:i===3});
 for(let i=10;i>=1;i--)observe(l,hit(i),hit(i));
 assert.deepEqual(l.summary(),{best:10,full:1,max:0,unknown:0,duplicates:0});
 assert.match(summaryText(l),/10\/10/);
});
test('a second shot for one request invalidates the streak even with matching totals',()=>{
 const l=createLedger();
 for(let i=1;i<=2;i++)l.request(i,target,{moving:true,full:true});
 observe(l,hit(1),hit(1,3));
 assert.deepEqual(l.summary(),{best:0,full:0,max:0,unknown:1,duplicates:1});
});
test('earlier miss retained after a later perfect impact, stationary shot breaks streak',()=>{
 const l=createLedger();
 for(let i=1;i<=5;i++)l.request(i,target,{moving:i!==4,full:i===2});
 observe(l,hit(1),hit(2,2,16),hit(3),hit(4),hit(5));
 assert.equal(l.summary().max,2);assert.equal(l.summary().best,1);assert.equal(l.summary().full,0);
});
test('no target or no impact is unverified',()=>{
 const l=createLedger();l.request(1,null);l.request(2,target);
 l.observe({selected:0,shots:[hit(2)],events:[hit(1)]});
 assert.equal(l.summary().max,null);assert.equal(l.summary().unknown,2);
});
test('final snapshot included, summary persists until lobby, next game is clean',()=>{
 let note;
 const panel={style:{}},table={before(n){note=n;}};
 globalThis.window={addEventListener(){}};
 globalThis.document={...window,body:{append(){}},createElement:()=>({style:{},remove(){note=null;}}),
 querySelector:q=>q.endsWith('table-wrap')?table:note};
 try{
  const hud=mountProbe(chargePower);
  const draw=(state,events=[])=>hud.draw({selected:0,state,events},null,false);
  draw('countdown');draw('running');const id=hud.request(1.15,target,true);
  draw('paused');draw('running');draw('ended',[hit(id)]);draw('ended');
  assert.match(note.textContent,/연속 정확 착탄 1\/10/);assert.match(note.textContent,/100% 정확 착탄 1회/);
  draw('ready');assert.equal(note,null);draw('running');draw('ended');
  assert.match(note.textContent,/요청 0/);
 }finally{delete globalThis.window;delete globalThis.document;}
});
