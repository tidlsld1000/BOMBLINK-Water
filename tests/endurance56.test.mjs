import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../cloud-rooms.mjs';
import {ZodiacGame,ARENA_MAPS} from '../zodiac-engine.mjs';
import {createResultsAcknowledgment} from '../results-navigation.mjs';
import {createCelebrationLedger} from '../results-celebration.mjs';
import {saveResult} from '../player-history.mjs';
import {clearSupplierFrame,danceFrame,releaseSupplierFrames,supplierFrameStats,SUPPLIER_FRAME_MAX} from '../supplier-dance.mjs';

function rng(seed=56){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function fakeSocket(){return {readyState:1,bufferedAmount:0,fastPlay:true,volleyTables:true,send(s){const m=JSON.parse(s);if(m.type==='state')this.state=m;if(m.type==='lobby')this.lobby=m}}}
function storage(){const map=new Map();return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}}
test('same room: 27 consecutive full 6v6 rounds, rotating 9 arenas, each result acknowledged once',()=>{
 const rooms=new Rooms(),room=rooms.create(fakeSocket(),{name:'host',size:6,map:'glacier'});
 for(let i=1;i<12;i++)rooms.add(room,fakeSocket(),{name:'player'+i,team:i<6?0:1});
 const acks=room.members.map(()=>createResultsAcknowledgment()),seen=new Set();
 for(let round=0;round<27;round++){
  const map=ARENA_MAPS[round%9];
  rooms.setMap(room,room.members[0],map);
  for(const m of room.members)rooms.ready(room,m,true);
  rooms.start(room,room.members[0],false);
  const g=room.game,id=room.matchId;
  assert.ok(!seen.has(id));seen.add(id);assert.equal(g.elapsed,0);assert.equal(g.water.size,0);
  assert.ok(g.players.every(p=>p.hp===700&&p.damageDealt===0));
  g.random=rng(round+56);
  for(const a of acks)a.onLobby('playing',id);
  for(let tick=0;room.phase==='playing'&&tick<(g.duration+4)*4;tick++){
   if(tick===16){g.players[0].ammo=1;rooms.input(room,room.members[0],{type:'throw',power:.75,matchId:id});}
   rooms.tick(.25);
  }
  assert.equal(room.phase,'ended');assert.equal(g.elapsed,g.duration);
  for(const [i,m] of room.members.entries()){
   const s=m.ws.state;assert.equal(s.matchId,id);assert.equal(s.state.state,'ended');assert.equal(s.state.winner,g.winner);
   const a=acks[i];assert.equal(a.onSnapshot('ended',id,()=>{}),false);assert.equal(a.onSnapshot('ended',id,()=>{}),true);
   assert.equal(rooms.resultsClosed(room,m,'stale-round'),false);
   assert.ok(rooms.resultsClosed(room,m,id));
  }
  assert.equal(room.phase,'lobby');assert.equal(room.game,null);assert.equal(room.resultsSeen,null);assert.equal(room.bots.length,0);
  assert.ok(room.members.every(m=>!m.ready&&m.dir===null&&m.lastMotionSent===null));
 }
 assert.equal(seen.size,27);assert.equal(rooms.rooms.size,1);
});
test('same solo engine: 27 full rounds with AI, map and size changes, fresh state and frozen results',()=>{
 const g=new ZodiacGame({random:rng(),teamSize:1});
 const saved=storage(),ledger=createCelebrationLedger(saved);
 for(let i=0;i<27;i++){
  assert.ok(g.setMap(ARENA_MAPS[i%9]));assert.ok(g.setTeamSize(i%3+1));
  assert.equal(g.elapsed,0);assert.equal(g.water.size,0);assert.equal(g.shots.length,0);assert.equal(g.items.length,0);assert.equal(g.monster,null);
  assert.ok(g.players.filter(p=>p.active).every(p=>p.hp===700&&p.ammo===0&&p.damageDealt===0));
  g.start();let steps=0;
  while(g.state==='running'&&steps++<(g.duration+1)*4)g.step(.25);
  assert.equal(g.state,'ended');
  const before=JSON.stringify([g.elapsed,g.players,g.winner,g.items,g.events]);g.step(.25,{dir:1,throw:true});assert.equal(JSON.stringify([g.elapsed,g.players,g.winner,g.items,g.events]),before);
  const id='solo-'+i;assert.ok(ledger.claim(id));assert.ok(!ledger.claim(id));
  assert.equal(saveResult(saved,g,id).matches.length,i+1);assert.equal(saveResult(saved,g,id).matches.length,i+1);
  g.reset();assert.equal(g.state,'ready');
 }
});
test('supplier derived raster bounds and immediate eviction; original remains intact',()=>{
 const old=globalThis.document;
 const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(4)}},putImageData(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},transform(){}};
 globalThis.document={createElement(){return {width:1,height:1,getContext:()=>ctx}}};
 try{
  const im={width:1000,height:1200,complete:true};
  for(let repeat=0;repeat<3;repeat++){
   const clear=clearSupplierFrame(im);assert.equal(clear.height,SUPPLIER_FRAME_MAX);
   for(let i=0;i<16;i++)danceFrame(clear,(i+.01)/14);
   assert.equal(supplierFrameStats(im).frames,16);assert.ok(supplierFrameStats(im).pixels<=17*512*512);
   releaseSupplierFrames(im);assert.deepEqual(supplierFrameStats(im),{frames:0,pixels:0});
   assert.equal(im.width,1000);assert.equal(im.height,1200);
  }
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});

test('map switches cancel queued warmups, retain one map cache and rewarm cleanly',async()=>{
 const originals=Object.fromEntries(['document','Image','requestIdleCallback','cancelIdleCallback','__bomblinkAsset'].map(k=>[k,globalThis[k]]));
 const idle=new Map();let seq=0;
 const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(4)}},putImageData(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},transform(){}};
 globalThis.document={createElement(){return {width:1,height:1,getContext:()=>ctx}}};
 globalThis.Image=class{constructor(){this.naturalWidth=80;this.naturalHeight=100;this.complete=true;}decode(){return Promise.resolve()}addEventListener(){}};
 globalThis.__bomblinkAsset=()=> 'data:image/png;base64,';
 globalThis.requestIdleCallback=fn=>{idle.set(++seq,fn);return seq};
 globalThis.cancelIdleCallback=id=>idle.delete(id);
 try{
  const {prepareSupplierMap,supplierCacheStats}=await import('../center-suppliers.mjs');
  const run=()=>{let limit=100;while(idle.size&&limit--){const [id,fn]=idle.entries().next().value;idle.delete(id);fn({timeRemaining:()=>20});}assert.ok(limit>0)};
  prepareSupplierMap('beach');const late=idle.values().next().value;
  prepareSupplierMap('candy');assert.equal(idle.size,1);
  late({timeRemaining:()=>20});assert.equal(supplierCacheStats().pending,1);
  run();assert.equal(supplierCacheStats().maps.candy.frames,64);
  prepareSupplierMap('blossom');assert.equal(supplierCacheStats().maps.candy.frames,0);run();
  assert.equal(supplierCacheStats().maps.blossom.frames,64);assert.equal(supplierCacheStats().pending,0);
  prepareSupplierMap('beach');run();assert.equal(supplierCacheStats().maps.beach.frames,64);
  assert.equal(supplierCacheStats().maps.blossom.frames,0);
  prepareSupplierMap('volcano');assert.equal(supplierCacheStats().maps.beach.frames,0);
  assert.equal(supplierCacheStats().pending,0);
 }finally{for(const [k,v] of Object.entries(originals)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
