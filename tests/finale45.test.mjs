import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {createResultsAcknowledgment} from '../results-navigation.mjs';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {stormPhase} from '../resort-finale.mjs';

test('a late play frame cannot restart a finished match or repeat its finale',()=>{
 const r=createResultsAcknowledgment(),send=()=>true;
 r.onLobby('playing','a');
 assert.equal(r.onSnapshot('ended','a',send),false);
 for(const phase of ['running','countdown','ended'])assert.equal(r.onSnapshot(phase,'a',send),true);
 r.onLobby('ended','a');
 assert.equal(r.onSnapshot('running','a',send),true);
 r.onLobby('playing','b');
 assert.equal(r.onSnapshot('ended','a',send),true);
 assert.equal(r.onSnapshot('countdown','b',send),false);
 assert.equal(r.onSnapshot('running','b',send),false);
});
test('an ended lobby arriving first still accepts final scores and retries a lost close',()=>{
 const r=createResultsAcknowledgment(),acks=[],send=m=>acks.push(m);
 r.onLobby('ended','a');
 assert.equal(r.onSnapshot('running','a',send),true);
 assert.equal(r.onSnapshot('ended','a',send),false);
 r.close(send);assert.equal(r.onSnapshot('ended','a',send),true);
 assert.equal(acks.length,2);r.clear();r.onLobby('playing','b');
 assert.equal(r.onSnapshot('running','b',send),false);
});
async function until(fn){const end=performance.now()+5000;while(!fn()){assert.ok(performance.now()<end,String(fn));await wait(10)}}
function client(t){
 const socket=new CloudSocket(TabBus,null),ack=createResultsAcknowledgment();
 socket.post=(type,data={})=>socket.send(JSON.stringify({type,...data}));
 socket.onmessage=e=>{
  const m=JSON.parse(e.data);
  if(m.type==='lobby')ack.onLobby(m.phase,m.matchId);
  if(m.type==='state'&&ack.onSnapshot(m.state.state,m.matchId,x=>socket.post(x.type,x)))return;
  socket[m.type+'Msg']=m;
 };
 t.after(()=>socket.close());return socket;
}
test('two local clients share resort scores, close separately, return and play again',async t=>{
 const a=client(t),b=client(t),both=[a,b];
 await until(()=>both.every(x=>x.readyState===1));
 a.post('create',{name:'host',size:1,map:'beach'});await until(()=>a.welcomeMsg);
 b.post('join',{name:'guest',code:a.welcomeMsg.code});await until(()=>b.welcomeMsg);
 const room=a.host.room;clearInterval(a.tick);
 for(let round=0;round<2;round++){
  for(const m of room.members)a.rooms.ready(room,m,true);
  a.rooms.start(room,room.members[0],false);
  const g=room.game,id=room.matchId;
  g.state='running';g.countdown=0;
  for(let i=0;i<340&&room.phase==='playing';i++)a.rooms.tick(.25);
  assert.equal(room.phase,'ended');
  await until(()=>both.every(s=>s.stateMsg?.matchId===id&&s.stateMsg.state.state==='ended'));
  for(const peer of both){
   const state=peer.stateMsg.state;
   assert.equal(state.map,'beach');assert.equal(state.winner,g.winner);
   assert.deepEqual(state.players.map(p=>p.hp),g.players.map(p=>p.hp));
   assert.equal(stormPhase(1,2).shock,true);
  }
  b.post('resultsClosed',{matchId:id});
  await until(()=>room.resultsSeen.size===1);
  assert.equal(room.phase,'ended');
  a.post('resultsClosed',{matchId:id});
  await until(()=>both.every(s=>s.lobbyMsg?.phase==='lobby'));
  assert.equal(room.phase,'lobby');
 }
});
