import test from 'node:test';
import assert from 'node:assert/strict';
import {packSharedRoster,decodeRoster,packFrameTables} from '../roster-wire.mjs';
import {trafficBench} from '../traffic53-bench.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {ZodiacGame,ARENA_MAPS} from '../zodiac-engine.mjs';

const json=x=>JSON.parse(JSON.stringify(x));
test('sparse/default columns preserve optional fields, false, zero, null and nested objects',()=>{
 const players=Array.from({length:12},(_,id)=>({id,active:true,hp:700,ammo:id%3?0:1,
  ...(id%3===0?{buff:0}:id%3===1?{buff:null}:{}),charged:false,
  ...(id===7?{motion:{x0:0,x1:1}}:{}),displayName:'플레이어 '+id}));
 const msg=json({type:'state',state:{roster:packSharedRoster(players)}});
 decodeRoster(msg);assert.deepEqual(msg.state.players,players);
});

test('dense water ownership and ordered splash cells round-trip without rounding',()=>{
 const players=Array.from({length:12},(_,id)=>({id,active:true,hp:700}));
 const water=Array.from({length:384},(_,i)=>[i%24,Math.floor(i/24),12.123456+i*.001,i%3?9.1:0,i%3?1:0,...(i%3?[i%12]:[])]);
 const events=Array.from({length:12},(_,i)=>({type:i%2?'shock':'splash',at:1.11234,x:i,y:0,cells:[[i,0],[i,1],[i+1,1]],size:2,height:3}));
 const frame={water,events,shots:[],actions:[],lightning:[],supplies:[],items:[],castleShots:[]};
 const msg=json({type:'state',state:{...frame,...packFrameTables(frame,players)}});
 decodeRoster(msg);
 assert.deepEqual(msg.state,{...frame,players});
});

test('all nine maps: new and legacy 12-player frames are independently identical including initial/final',()=>{
 for(const map of ARENA_MAPS){
  const rooms=new Rooms(),g=new ZodiacGame({map,teamSize:6,random:()=>.32});
  g.start();const peers=[{fastPlay:true,volleyTables:true,sharedTables:true},{fastPlay:true,volleyTables:true},{fastPlay:false}].map(ws=>Object.assign(ws,{readyState:1,bufferedAmount:0,send(raw){this.msg=JSON.parse(raw)}}));
  const room={game:g,members:peers.map(ws=>({ws})),spectators:[],matchId:'map-'+map};
  for(const phase of ['running','ended']){
   g.state=phase;rooms.snapshot(room);
   assert.ok(peers[0].msg.state.roster.columns||peers[0].msg.state.roster.keys);
   for(const ws of peers)decodeRoster(ws.msg);
   assert.deepEqual(peers[0].msg,peers[2].msg);assert.deepEqual(peers[1].msg,peers[2].msg);
  }
 }
});

test('six versus six with simultaneous charged and ordinary shots: wire savings without a delta dependency',()=>{
 for(const map of ['aqua','space','volcano']){
  const s=trafficBench(map,96,6000);
  assert.ok(s.shots>=30&&s.charges>=12&&s.maxWater>20);
  assert.ok(s.savedPercent>=12,JSON.stringify(s));
 }
});

import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {setTimeout as wait} from 'node:timers/promises';
async function until(fn,timeout=10000){const stop=performance.now()+timeout;while(!fn()){assert.ok(performance.now()<stop,'timed out');await wait(10)}}

test('12 encrypted local clients negotiate independent tables and agree on a charged volley',async t=>{
 const clients=Array.from({length:12},()=>new CloudSocket(TabBus,null));
 for(const c of clients){
  c.onmessage=e=>{const m=JSON.parse(e.data);c[m.type+'Msg']=m};
  c.post=(type,data={})=>c.send(JSON.stringify({type,...data}));
  t.after(()=>c.close());
 }
 const a=clients[0];await until(()=>clients.every(c=>c.readyState===1));
 a.post('create',{name:'host',size:6,map:'space'});await until(()=>a.welcomeMsg);
 const code=a.welcomeMsg.code;
 for(let i=1;i<12;i++){
  clients[i].post('join',{name:'guest'+i,code});await until(()=>clients[i].welcomeMsg);
 }
 const room=a.host.room;
 assert.equal(room.members.length,12);assert.ok(room.members.every(m=>m.ws.sharedTables));
 clearInterval(a.tick);
 for(const m of room.members)a.rooms.ready(room,m,true);
 a.rooms.start(room,room.members[0],false);
 room.game.state='running';room.game.countdown=0;
 for(const m of room.members){
  const p=room.game.players[m.id];p.ammo=1;p.charged=m.id%2===0;
  a.rooms.input(room,m,{type:'throw',power:.6,probe:m.id+1,matchId:room.matchId});
 }
 assert.equal(room.game.shots.length,12);
 for(let i=0;i<60;i++)a.rooms.tick(.025);
 a.rooms.snapshot(room);
 const elapsed=room.game.elapsed;
 await until(()=>clients.every(c=>c.stateMsg?.matchId===room.matchId&&c.stateMsg.state.elapsed===elapsed));
 for(const c of clients)assert.deepEqual(c.stateMsg,a.stateMsg);
 assert.ok(room.game.water.size>0);
});

// Previous traversal kept here only as an independent reference for exact
// timing, ownership, disconnected components and traversal ordering.
function referenceEnergize(g,cells,until,owner){
 const seen=new Set(),connected=[];
 for(const seed of cells){
  const pending=[seed],component=[];let deadline=until,source=until>g.elapsed?owner:null,sourceCell=-1;
  while(pending.length){
   const [x,y]=pending.pop(),k=x+','+y;if(seen.has(k))continue;seen.add(k);
   const w=g.water.get(k);if(!w||w.expires<=g.elapsed||g.isWall(x,y))continue;
   component.push(w);
   const existing=w.electricUntil??0,cell=y*24+x;
   if(existing>deadline||(existing===deadline&&sourceCell>=0&&cell<sourceCell)){deadline=existing;source=w.electricOwner??null;sourceCell=cell;}
   for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]])pending.push([x+dx,y+dy]);
  }
  if(deadline>g.elapsed)for(const w of component){w.electricUntil=deadline;w.electricOwner=source;w.electric=true;connected.push(w);}
 }
 return connected;
}
test('indexed electric flood matches original traversal and damage ownership on every map',()=>{
 for(const map of ARENA_MAPS)for(let seed=1;seed<=8;seed++){
  let rng=seed,random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const a=new ZodiacGame({map,teamSize:6,random}),b=new ZodiacGame({map,teamSize:6,random});
  a.elapsed=b.elapsed=10;
  for(let i=0;i<384;i++){
   if(random()<.22)continue;
   const x=i%24,y=Math.floor(i/24),until=random()<.2?15:random()<.2?16:0;
   a.water.set(x+','+y,{x,y,expires:random()<.1?9:25,electricUntil:until,electric:until>10,electricOwner:i%12});
  }
  b.water=new Map(structuredClone([...a.water]));
  for(let volley=0;volley<12;volley++){
   const cells=Array.from({length:12},()=>[Math.floor(random()*24),Math.floor(random()*16)]);
   const until=volley%2?0:15;
   assert.deepEqual(a.energize(cells,until,volley),referenceEnergize(b,cells,until,volley));
   assert.deepEqual(a.water,b.water);
  }
 }
});
