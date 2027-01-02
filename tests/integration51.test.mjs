import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../cloud-rooms.mjs';
import {ARENA_MAPS, MAP_DURATIONS} from '../zodiac-engine.mjs';
import {decodeRoster} from '../roster-wire.mjs';
import {unpackWater} from '../snapshot-water.mjs';
import {createResultsAcknowledgment} from '../results-navigation.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
import {addLifetime, itemReady} from '../pickup-lifetime.mjs';

function socket(mode=0){
 return {readyState:1,bufferedAmount:0,fastPlay:mode!==0,volleyTables:mode===2,relay:mode===2,
  frames:0,send(raw){const msg=JSON.parse(raw);if(msg.type==='state'){this.state=msg;this.frames++}else if(msg.type==='lobby')this.lobby=msg}};
}
function makeRoom(map){
 const rooms=new Rooms(),room=rooms.create(socket(0),{name:'host',size:6,map});
 for(let i=1;i<12;i++)rooms.add(room,socket(i%3),{name:'player'+i,team:i<6?0:1});
 return {rooms,room};
}
function start(rooms,room){
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],false);
}
function checkFrame(room){
 const g=room.game,frames=room.members.map(m=>structuredClone(m.ws.state));
 for(const f of frames){decodeRoster(f);assert.equal(f.matchId,room.matchId);assert.deepEqual(f,frames[0])}
 const s=frames[0].state;
 assert.equal(s.elapsed,g.elapsed);
 assert.equal(s.state,g.state);
 for(const k of ['map','winner','reason','shots','items','supplies','lightning','flight','monster','events','castleShots']){
  assert.deepEqual(s[k],JSON.parse(JSON.stringify(g[k])),k);
 }
 for(const [i,p] of s.players.entries())for(const k of ['x','y','hp','ammo','charged','damageDealt','speedUntil'])assert.equal(p[k],g.players[i][k],k);
 assert.equal(unpackWater(s.water,s.waterFormat).size,g.water.size);
 for(const [k,w] of unpackWater(s.water,s.waterFormat)){
  const actual=g.water.get(k);
  assert.ok(actual);assert.equal(w.expires,actual.expires);assert.equal(w.electricOwner,actual.electricOwner);
 }
 return s;
}

test('balloons, lightning and bonus item pickups all request an immediate shared snapshot',()=>{
 const {rooms,room}=makeRoom('sky');start(rooms,room);
 const g=room.game;g.state='running';g.countdown=0;g.supplies=[];g.lightning=[];g.items=[];
 const p=g.players[0],spot={x:p.x,y:p.y,team:p.team,at:0};
 p.ammo=0;p.charged=false;
 g.supplies.push(addLifetime(spot,0));assert.equal(rooms.tick(.008),true);assert.equal(p.ammo,1);
 assert.equal(rooms.tick(.008),false);
 g.lightning.push(addLifetime(spot,0));assert.equal(rooms.tick(.008),true);assert.equal(p.charged,true);
 assert.equal(rooms.tick(.008),false);
 g.items.push(addLifetime({...spot,type:'shoes',from:{carrier:'radiance'}},g.elapsed+1));
 assert.equal(rooms.tick(.008),false);assert.equal(g.items.length,1);
 while(g.elapsed<1.014)rooms.tick(.008);
 assert.ok(g.items.length===1&&!itemReady(g.items[0],g.elapsed));
 assert.equal(rooms.tick(.025),true);assert.ok(p.speedUntil>g.elapsed);assert.equal(g.items.length,0);
});

for(const map of ARENA_MAPS)test(map+' — two full 6v6 rounds, compact and plain frames, exact results and pickup timers',()=>{
 const {rooms,room}=makeRoom(map),ids=new Set(),ack=createResultsAcknowledgment(),play=createSnapshotPlayback();
 let samples=0,itemsSeen=0,pickups=0;
 for(let round=0;round<2;round++){
  start(rooms,room);
  const g=room.game,id=room.matchId;
  ack.onLobby('playing',id);ids.add(id);assert.equal(g.duration,MAP_DURATIONS[map]);
  assert.equal(g.elapsed,0);assert.equal(g.water.size,0);assert.equal(g.shots.length,0);assert.ok(g.players.every(p=>p.hp===700&&p.damageDealt===0));
  checkFrame(room);
  // Deterministic placements and attacks for reproducible full-duration runs.
  let rng=1234+round;g.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  for(let tick=0;room.phase==='playing'&&tick<(g.duration+4)*4;tick++){
   // Two disconnected humans are replaced by AI briefly, and then resume.
   if(tick===20){for(const m of [room.members[2],room.members[9]])rooms.disconnect(room,m)}
   if(tick===28){for(const m of [room.members[2],room.members[9]])rooms.resume(socket(m.id%3),{code:room.code,token:m.token})}
   // One real accepted launch and naturally generated supplies/bonuses.
   if(tick===16){g.players[0].ammo=1;rooms.input(room,room.members[0],{type:'throw',power:.75})}
   const got=rooms.tick(.25);if(got)pickups++;
   if((tick%4===0||room.phase==='ended')&&room.members.every(m=>m.ws)){
    if(room.phase==='playing')rooms.snapshot(room);
    const s=checkFrame(room);samples++;itemsSeen+=s.items.length;
    if(s.state==='running'){assert.equal(ack.onSnapshot(s.state,id,()=>{}),false);play.push(s,tick*250);assert.ok(play.sample(tick*250,0));}
    for(const i of s.items){assert.ok(i.expires>i.landAt);if(i.from?.carrier==='radiance')assert.ok(Math.abs(i.landAt-i.at-1)<1e-8);}
   }
  }
  assert.equal(room.phase,'ended');assert.equal(g.elapsed,g.duration);assert.equal(g.reason,'snowfall');
  assert.equal(ack.onSnapshot('ended',id,()=>{}),false);assert.equal(ack.onSnapshot('running',id,()=>{}),true);
  ack.onLobby('ended',id);play.clear();assert.equal(play.sample(0,0),null);
  assert.ok(!rooms.resultsClosed(room,room.members[0],'old'));
  for(const m of room.members)assert.ok(rooms.resultsClosed(room,m,id));
  assert.equal(room.phase,'lobby');assert.equal(room.game,null);assert.equal(room.members.length,12);assert.equal(room.bots.length,0);
  ack.onLobby('lobby',null);
 }
 assert.equal(ids.size,2);assert.ok(samples>50);assert.ok(itemsSeen>0);assert.ok(pickups>0);
});

test('late input from the previous match cannot move, launch or activate abilities in a new match',()=>{
 const {rooms,room}=makeRoom('aqua');start(rooms,room);
 const old=room.matchId;room.game.elapsed=room.game.duration-.01;room.game.state='running';rooms.tick(.025);
 for(const m of room.members)rooms.resultsClosed(room,m,old);
 start(rooms,room);const g=room.game,m=room.members[0],p=g.players[m.id];g.state='running';g.countdown=0;
 p.ammo=1;p.abilityReadyAt=0;
 const before=structuredClone(p);
 for(const msg of [{type:'input',dir:1},{type:'throw',power:.7},{type:'ability'}])rooms.input(room,m,{...msg,matchId:old});
 assert.equal(m.dir,null);assert.deepEqual(p,before);assert.equal(g.shots.length,0);
 rooms.input(room,m,{type:'input',dir:1,matchId:room.matchId});
 assert.equal(m.dir,1);
 rooms.input(room,m,{type:'throw',power:.7,matchId:room.matchId});
 assert.equal(g.shots.length,1);
});

test('one room cycles all maps without retaining previous round state',()=>{
 const {rooms,room}=makeRoom('glacier'),play=createSnapshotPlayback(),ids=new Set(),heap=[];
 for(const map of [...ARENA_MAPS,...ARENA_MAPS]){
  rooms.setMap(room,room.members[0],map);start(rooms,room);
  const id=room.matchId,g=room.game;ids.add(id);
  assert.equal(g.elapsed,0);assert.equal(g.water.size,0);assert.equal(g.items.length,0);
  // Accelerated clock but actual game simulation steps and result transition.
  for(let t=0;room.phase==='playing'&&t<(g.duration+4)*4;t++){
   rooms.tick(.25);
   if(t%4===0&&room.phase==='playing'&&g.state==='running'){
    rooms.snapshot(room);const frame=structuredClone(room.members[1].ws.state);decodeRoster(frame);
    play.push(frame.state,t*250);play.sample(t*250,0);
   }
  }
  assert.equal(room.phase,'ended');
  for(const m of room.members)rooms.resultsClosed(room,m,id);
  play.clear();for(const m of room.members)delete m.ws.state;
  assert.equal(play.sample(0,0),null);assert.equal(room.game,null);assert.equal(room.matchId,null);
  assert.equal(room.resultsSeen,null);assert.deepEqual(room.bots,[]);assert.equal(rooms.rooms.size,1);
  if(global.gc){global.gc();heap.push(Math.round(process.memoryUsage().heapUsed/1024));}
 }
 assert.equal(ids.size,18);
 if(heap.length)console.log('Repeated-round post-GC heap KiB:',heap.join(','));
});
