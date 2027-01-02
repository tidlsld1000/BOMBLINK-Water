import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms,RELAY_PICKUP_INTERVAL_MS} from '../cloud-rooms.mjs';
import {ZodiacGame,ARENA_MAPS} from '../zodiac-engine.mjs';
import {packFrameTables,decodeRoster} from '../roster-wire.mjs';

function fixture(){
 const game=new ZodiacGame({teamSize:6,map:'aqua'});game.start();
 const links=Array.from({length:12},(_,id)=>({readyState:1,bufferedAmount:0,relay:id!==0,fastPlay:true,sharedTables:true,
  bundle:true,emitRelayBatch(){},frames:[],send(raw,opt){const m=JSON.parse(raw);decodeRoster(m);this.frames.push({m,opt});}}));
 const room={matchId:'first',game,members:links.map(ws=>({ws})),spectators:[]};
 const rooms=new Rooms();
 return {game,links,room,send(now,pickedUp=false,periodic=true){game.elapsed=now/1000;rooms.snapshot(room,{now,pickedUp,periodic});}};
}
test('12-person pickup burst: first immediate, relay updates coalesce and direct stays immediate',()=>{
 const {game,links,send}=fixture();
 for(let i=0;i<12;i++){
  game.players[i].ammo=1;
  send(i*8,true);
 }
 assert.equal(links[0].frames.length,12);
 for(const link of links.slice(1)){
  assert.equal(link.frames.length,3);
  assert.equal(link.frames[0].m.state.elapsed,0);
  assert.ok(link.frames.every(f=>!f.opt)); // priority bypasses ordinary batch
  assert.equal(link.pendingPickup,true);
 }
 send(121); // next ordinary scheduler opportunity carries the pending pickup
 for(const link of links){
  assert.ok(link.frames.at(-1).m.state.players.every(p=>p.ammo===1));
  assert.equal(link.frames.at(-1).m.state.elapsed,.121);
  assert.equal(link.pendingPickup,false);
 }
 assert.equal(links[1].frames.length,4);
 assert.ok(RELAY_PICKUP_INTERVAL_MS===32);
});
test('pending pickup survives busy relay, isolated from healthy links, and clears on match change',()=>{
 const {links,room,send}=fixture(),bad=links[2],healthy=links[1];
 send(0,true);bad.bufferedAmount=4000;send(8,true);
 assert.ok(bad.pendingPickup);assert.ok(healthy.pendingPickup);
 send(40);assert.equal(healthy.frames.length,2);assert.equal(bad.frames.length,1);
 bad.bufferedAmount=0;send(72);
 assert.equal(bad.pendingPickup,false);assert.equal(bad.frames.length,2);
 send(80,true);assert.equal(bad.pendingPickup,true);
 room.matchId='second';send(81,true);assert.equal(bad.pendingPickup,false);
 assert.equal(bad.frames.at(-1).m.matchId,'second');
});
test('final snapshots bypass burst coalescing and congestion; ordinary batch resumes',()=>{
 const {game,links,send}=fixture();
 send(0,true);send(8,true);
 const relay=links[1];
 assert.ok(relay.pendingPickup);
 game.state='ended';relay.bufferedAmount=50000;
 send(9,false,false);
 assert.equal(relay.frames.at(-1).m.state.state,'ended');assert.equal(relay.pendingPickup,false);
 game.state='running';relay.bufferedAmount=0;send(100);
 assert.ok(relay.frames.at(-1).opt.batch);
});
const players=Array.from({length:12},(_,id)=>({id,hp:700,ammo:0}));
const makeWater=n=>Array.from({length:384},(_,i)=>[i%24,Math.floor(i/24),18.123456789+i%n,14.987654321,1,i%n%12]);
const frame=water=>({water,events:[],actions:[],supplies:[],lightning:[],items:[],castleShots:[],shots:[]});
function roundtrip(raw,expectShort){
 const packed=packFrameTables(raw,players);
 if(expectShort)assert.ok(packed.tileTable.tiles16);
 else assert.ok(!packed.tileTable?.tiles16);
 const m=JSON.parse(JSON.stringify({type:'state',state:{...raw,...packed}}));
 decodeRoster(m);assert.deepEqual(m.state,{...raw,players});
 return packed;
}
test('16-bit ordered water table preserves exact timers, ownership, order and full grid',()=>{
 for(const n of [1,4,12,100,170]){
  const raw=frame(makeWater(n));
  roundtrip(raw,true);
 }
});
test('large palettes fall back without truncation; mixed absent/null owner and legacy table decode',()=>{
 roundtrip(frame(makeWater(384)),false);
 const raw=frame(makeWater(4).map((r,i)=>i%3===0?r.slice(0,5):i%3===1?[...r.slice(0,5),null]:r).reverse());
 roundtrip(raw,true);
 const legacy={type:'state',state:{roster:{keys:['id'],rows:[[0,{}]]},tileTable:{effects:[[18,14,1,0]],tiles64:btoa(String.fromCharCode(0,0,0,0,1,127))}}};
 decodeRoster(legacy);assert.deepEqual(legacy.state.water,[[0,0,18,14,1,0],[23,15,18,14,1,0]]);
});
test('all nine maps: new peer and existing unnegotiated full snapshots agree through loss',()=>{
 for(const map of ARENA_MAPS){
  const rooms=new Rooms(),game=new ZodiacGame({map,teamSize:6});game.start();
  const links=[true,false].map(sharedTables=>({readyState:1,sharedTables,fastPlay:sharedTables,bufferedAmount:0,send(raw){this.raw=raw;}}));
  const room={game,matchId:map,members:links.map(ws=>({ws})),spectators:[]};
  for(let tick=0;tick<5;tick++){
   for(const row of makeWater(4+tick))if(!game.isWall(row[0],row[1])){
    const [x,y,expires,electricUntil,electric,electricOwner]=row;
    game.water.set(x+','+y,{x,y,expires,electricUntil,electric:!!electric,electricOwner});
   }
   game.elapsed=tick;rooms.snapshot(room);
   if(tick===1||tick===2)continue; // simulate loss; no previous packet needed
   const modern=JSON.parse(links[0].raw),plain=JSON.parse(links[1].raw);
   assert.ok(modern.state.tileTable?.tiles16);decodeRoster(modern);assert.deepEqual(modern,plain);
   assert.equal(modern.state.elapsed,tick);
  }
 }
});
