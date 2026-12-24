import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRenderBudget,renderDimensions} from '../public/render-budget.mjs';
import {packWater,unpackWater} from '../public/snapshot-water.mjs';
import {Rooms} from '../server/rooms.mjs';
import {createServer} from '../server/index.mjs';
import {APP_VERSION} from '../public/version.mjs';
import {ZodiacGame} from '../public/zodiac-engine.mjs';
const dir=new URL('../public/',import.meta.url);
test('original image dimensions preserved and WebP asset traffic reduced at least 65%',async()=>{
 const source=await readFile(new URL('zodiac-game.mjs',dir),'utf8')+await readFile(new URL('character-art.mjs',dir),'utf8');
 // This regression compares the thirteen legacy PNG-to-WebP conversions.
 // Village backgrounds are native, user-supplied WebP artwork without PNG
 // originals and have separate geometry/asset coverage.
 const names=[...new Set(source.match(/[\w-]+\.webp/g))].filter(name=>!name.startsWith('arena-'));
 let before=0,after=0;
 for(const name of names){
  const png=new URL(name.replace(/\.webp$/,'.png'),dir),webp=new URL(name,dir);
  const a=await readFile(png),b=await readFile(webp);
  before+=a.length;after+=b.length;
  assert.equal(b.toString('ascii',8,12),'WEBP');
  const chunk=b.toString('ascii',12,16);
  const actual=chunk==='VP8X'?[b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1]:
   chunk==='VP8 '?[b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff]:null;
  assert.deepEqual(actual,[a.readUInt32BE(16),a.readUInt32BE(20)]);
 }
 assert.equal(names.length,13);
 assert.ok(after<before*.35);
});
test('render budget throttles idle/hidden drawing, limits pixel count, and degrades under sustained overload',()=>{
 const budget=createRenderBudget();let count=0;
 for(let i=0;i<60;i++)if(budget.begin(i*1000/60,false))count++;
 assert.ok(count>=10&&count<=13);
 assert.equal(budget.begin(1000,false,false),false);
 assert.equal(budget.begin(1016,true),true);
 for(let i=1;i<10;i++)if(budget.begin(1016+i*40,true))budget.record(32);
 assert.equal(budget.low,true);
 const gpu=createRenderBudget();for(let i=0;i<8;i++)if(gpu.begin(i*40,true))gpu.record(3);assert.equal(gpu.low,true);
 assert.equal(budget.begin(3000,false),true);assert.equal(budget.low,false);
 const normal=renderDimensions(1920,1080,2),low=renderDimensions(1920,1080,2,true);
 assert.ok(normal.width*normal.height<=1600000);assert.ok(low.width*low.height<=850000);
 assert.ok(low.width<normal.width);
});
test('full compact water snapshots preserve all tile geometry, expiration, charge and damage attribution',()=>{
 const g=new ZodiacGame({teamSize:6});
 for(let y=0;y<16;y++)for(let x=0;x<24;x++){
  const electric=(x+y)%2===0;
  g.water.set(x+','+y,{x,y,expires:15+x/7,electricUntil:electric?5.6:0,electric,...(electric?{electricOwner:x%12}:x===1?{electricOwner:null}:{})});
 }
 const packed=JSON.parse(JSON.stringify(packWater(g.water)));
 assert.deepEqual(unpackWater(packed,1),g.water);
 assert.deepEqual(unpackWater([...g.water]),g.water);
 assert.ok(JSON.stringify(packed).length<JSON.stringify([...g.water]).length*.5);
});
test('slow peers skip only periodic snapshots, recover without deltas, receive critical state',()=>{
 const make=()=>({readyState:1,bufferedAmount:0,out:[],send(s){this.out.push(JSON.parse(s));}});
 const rooms=new Rooms(),fast=make(),slow=make();
 const room=rooms.create(fast,{name:'host',size:1,team:0});
 rooms.join(slow,{name:'guest',code:room.code,team:1});
 for(const member of room.members)rooms.ready(room,member,true);
 rooms.start(room,room.members[0],false);
 slow.bufferedAmount=45000;const n=slow.out.length,f=fast.out.length;
 rooms.snapshot(room,{periodic:true});
 assert.equal(slow.out.length,n);assert.equal(fast.out.length,f+1);
 slow.bufferedAmount=0;room.game.water.set('2,3',{x:2,y:3,expires:12,electric:false,electricUntil:0});
 rooms.snapshot(room,{periodic:true});
 assert.deepEqual(unpackWater(slow.out.at(-1).state.water,1),room.game.water);
 slow.bufferedAmount=45000;room.game.state='ended';rooms.snapshot(room);
 assert.equal(slow.out.at(-1).state.state,'ended');
});
test('static server caches WebP assets and responds to conditional and HEAD requests',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 try{
  let r=await fetch(base+'/winter-reference-arena-v057.webp');
  assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'image/webp');
  assert.match(r.headers.get('cache-control'),/max-age/);
  const tag=r.headers.get('etag'),length=Number(r.headers.get('content-length'));
  assert.equal((await r.arrayBuffer()).byteLength,length);
  r=await fetch(base+'/winter-reference-arena-v057.webp',{headers:{'If-None-Match':tag}});
  assert.equal(r.status,304);assert.equal((await r.arrayBuffer()).byteLength,0);
  r=await fetch(base+'/winter-reference-arena-v057.webp',{method:'HEAD'});
  assert.equal(r.status,200);assert.equal(Number(r.headers.get('content-length')),length);
  assert.equal((await r.arrayBuffer()).byteLength,0);
  r=await fetch(base+'/health');assert.equal((await r.json()).version,APP_VERSION);
 }finally{app.close();}
});
