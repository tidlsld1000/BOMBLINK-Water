import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {Rooms,pendingResultMembers} from '../cloud-rooms.mjs';
import {RESUME_GRACE_MS,MEMBER_TIMEOUT_MS} from '../connection-health.mjs';
import {checkpoint,restore,successor} from '../host-transfer.mjs';
import {RoomRecovery} from '../room-recovery.mjs';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {createResultsAcknowledgment} from '../results-navigation.mjs';
const ws=()=>({readyState:1,bufferedAmount:0,messages:[],send(raw){this.messages.push(JSON.parse(raw))}});
function fixture(size=2){
 const rooms=new Rooms(),room=rooms.create(ws(),{map:'sky',size,name:'Host'});
 const guest=rooms.add(room,ws(),{name:'Guest',team:1});
 const third=rooms.add(room,ws(),{name:'Third',team:0});
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],true);
 room.game.state='running';room.game.countdown=0;
 return {rooms,room,guest,third,host:room.members[0]};
}
function finish(rooms,room){
 room.game.elapsed=room.game.duration-.025;rooms.tick(.025);
 assert.equal(room.phase,'ended');
}
test('disconnect immediately before the last tick; preserve final results for a returning player',()=>{
 const {rooms,room,host,guest,third}=fixture(),id=room.matchId,token=guest.token;
 room.game.players[guest.id].damageDealt=123;
 rooms.disconnect(room,guest);finish(rooms,room);
 const winner=room.game.winner,hp=room.game.players.map(p=>p.hp);
 rooms.resultsClosed(room,host,id);rooms.resultsClosed(room,third,id);
 assert.equal(room.phase,'ended');assert.equal(room.matchId,id);
 assert.deepEqual(pendingResultMembers(room),[guest]);
 assert.equal(rooms.lobby(room).results.pending,1);assert.equal(rooms.lobby(room).results.reconnecting,1);
 const back=ws();rooms.resume(back,{code:room.code,token});
 const final=back.messages.findLast(m=>m.type==='state');
 assert.equal(final.matchId,id);assert.equal(final.state.state,'ended');assert.equal(final.state.winner,winner);
 assert.deepEqual(final.state.players.map(p=>p.hp),hp);
 assert.equal(final.state.players[guest.id].damageDealt,123);
 assert.equal(rooms.lobby(room).results.reconnecting,0);
 assert.equal(rooms.resultsClosed(room,guest,id),true);assert.equal(room.phase,'lobby');
});
test('reconnect grace and existing result deadline remain bounded; explicit departure never blocks',()=>{
 for(const mode of ['grace','deadline','leave']){
  const {rooms,room,guest,host,third}=fixture();
  rooms.disconnect(room,guest);finish(rooms,room);
  rooms.resultsClosed(room,host,room.matchId);rooms.resultsClosed(room,third,room.matchId);
  assert.equal(room.phase,'ended');
  if(mode==='grace'){
   assert.equal(rooms.finishResultsIfReady(room,guest.disconnected+RESUME_GRACE_MS),false);
   assert.equal(rooms.finishResultsIfReady(room,guest.disconnected+RESUME_GRACE_MS+1),true);
  }else if(mode==='deadline'){
   assert.equal(rooms.finishResultsIfReady(room,room.resultsDeadline),true);
  }else rooms.leave(room,guest);
  assert.equal(room.phase,'lobby');
 }
});
test('ended checkpoint restores highest previous score host, exact result and pending returners',async()=>{
 const {rooms,room,guest,third}=fixture();
 room.game.players[guest.id].damageDealt=350;room.game.players[third.id].damageDealt=10;
 finish(rooms,room);assert.equal(successor(room),guest);
 const data=await checkpoint(room,guest),id=room.matchId;
 const expected=room.game.players.map(p=>[p.hp,p.damageDealt]);
 const adopted=restore(data,ws(),{code:room.code,id:guest.id,token:guest.token},{checkpointAgeMs:7000});
 const r=adopted.room,newRooms=new Rooms();newRooms.rooms.set(r.code,r);
 assert.equal(r.phase,'ended');assert.equal(r.matchId,id);assert.equal(r.host,guest.id);
 assert.deepEqual(r.game.players.map(p=>[p.hp,p.damageDealt]),expected);
 assert.ok(r.resultsDeadline<=Date.now()+Math.max(0,data.remaining-7000));
 newRooms.resultsClosed(r,adopted.member,id);assert.equal(r.phase,'ended');
 const back=ws();const verifier=r.members.find(m=>m.id===third.id).tokenHash;
 newRooms.resume(back,{code:r.code,token:third.token},verifier);
 const final=back.messages.findLast(m=>m.type==='state');
 assert.equal(final.state.state,'ended');assert.equal(final.matchId,id);
 assert.deepEqual(final.state.players.map(p=>[p.hp,p.damageDealt]),expected);
 assert.equal(newRooms.resultsClosed(r,r.members.find(m=>m.id===third.id),id),true);
 assert.equal(r.phase,'lobby');assert.equal(r.host,guest.id);
});
function recovery(t){
 const socket={peer:{},identity:{id:1,code:'ABCDEF'},readyState:1,bus:{post(){},broadcast(){}},close(){this.closed=true}};
 const r=new RoomRecovery(socket);t.after(()=>r.stop());
 const lobby=(phase,matchId,nextHost=1)=>r.receive({type:'lobby',phase,matchId,nextHost});
 const watch=()=>r.receive({type:'watch',code:'ABCDEF',tag:'tag',slot:1});
 const standby=(phase,matchId)=>r.receive({type:'standby',tag:'tag',proof:'proof',data:{code:'ABCDEF',host:1,phase,matchId}});
 return {r,socket,lobby,watch,standby};
}
test('final arrives before lost end lobby: old running standby is discarded and cannot be replayed',t=>{
 const {r,lobby,watch,standby}=recovery(t);
 lobby('playing','round');watch();standby('playing','round');assert.ok(r.backup);
 r.receive({type:'state',matchId:'round',state:{state:'ended'}});
 assert.equal(r.backup,null);standby('playing','round');assert.equal(r.backup,null);
 standby('ended','round');assert.equal(r.backup.data.phase,'ended');
 lobby('ended','round');assert.equal(r.backup.data.phase,'ended');
 lobby('lobby',null);assert.equal(r.backup,null);standby('ended','round');assert.equal(r.backup,null);
 standby('lobby',null);assert.equal(r.backup.data.phase,'lobby');
});
test('lobby recovery still works; a stale terminal from another round cannot invalidate current copy',t=>{
 const {r,lobby,watch,standby}=recovery(t);
 lobby('lobby',null);watch();standby('lobby',null);assert.ok(r.backup);
 lobby('playing','new');standby('playing','new');assert.ok(r.backup);
 r.receive({type:'state',matchId:'old',state:{state:'ended'}});
 assert.equal(r.backup.data.matchId,'new');
 lobby('ended','new',2);assert.equal(r.backup,null);
 assert.ok(r.lastSeen>0);assert.equal(r.terminalMatchId,'new');
});
test('12 encrypted clients: disconnected player resumes terminal result exactly once and same room returns',async t=>{
 const client=()=>{
  const c=new CloudSocket(TabBus,null);c.ack=createResultsAcknowledgment();
  c.post=(type,data={})=>c.send(JSON.stringify({type,...data}));
  c.onmessage=e=>{
   const m=JSON.parse(e.data);
   if(m.type==='welcome')c.welcome=m;
   if(m.type==='lobby'){c.lobby=m;c.ack.onLobby(m.phase,m.matchId,m.results?.closed?.includes(c.welcome?.id));}
   if(m.type==='state'&&m.state.state==='ended'&&!c.ack.onSnapshot('ended',m.matchId,x=>c.post(x.type,x))){
    c.final=m.state;c.finalCount=(c.finalCount??0)+1;c.ack.close(x=>c.post(x.type,x));
   }
  };
  t.after(()=>c.close());return c;
 };
 async function until(fn){const deadline=performance.now()+8000;while(!fn()){assert.ok(performance.now()<deadline,'relay timeout');await wait(10);}}
 const all=Array.from({length:12},client),[host,victim]=all;
 await until(()=>all.every(c=>c.readyState===1));host.post('create',{name:'Host',size:6,map:'sky'});
 await until(()=>host.welcome);const code=host.welcome.code;
 for(let i=1;i<12;i++){all[i].post('join',{name:'P'+i,code});await until(()=>all[i].welcome);}
 const room=host.host.room;
 for(const m of room.members)host.rooms.ready(room,m,true);
 host.rooms.start(room,room.members[0],false);clearInterval(host.tick);
 await until(()=>all.every(c=>c.lobby?.phase==='playing'));
 const {id,token}=victim.welcome,member=room.members.find(m=>m.id===id),matchId=room.matchId;
 victim.close();member.lastContact=Date.now()-MEMBER_TIMEOUT_MS-1;
 room.game.state='running';room.game.players[id].damageDealt=99;
 finish(host.rooms,room);
 await until(()=>room.resultsSeen.size===11);
 assert.equal(room.phase,'ended');assert.equal(roomsPending(),1);
 function roomsPending(){return host.rooms.lobby(room).results.reconnecting;}
 const returned=client();await until(()=>returned.readyState===1);returned.post('resume',{code,token});
 await until(()=>returned.final&&room.phase==='lobby'&&returned.lobby?.phase==='lobby');
 assert.equal(returned.welcome.id,id);assert.equal(returned.finalCount,1);
 assert.deepEqual(returned.final,host.final);
 assert.equal(returned.final.players[id].damageDealt,99);
 assert.equal(returned.lobby.code,code);assert.equal(room.members.length,12);
 assert.equal(room.matchId,null);assert.notEqual(matchId,null);
});
