import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../cloud-rooms.mjs';
import {session} from '../cloud-session.mjs';
import {checkpoint,restore} from '../host-transfer.mjs';
const peer=()=>({readyState:1,bufferedAmount:0,messages:[],send(raw){this.messages.push(JSON.parse(raw));}});
function fixture(){
 const rooms=new Rooms(), a=peer(),b=peer(),c=peer(),room=rooms.create(a,{name:'host',size:2,map:'sky'});
 const guest=rooms.add(room,b,{name:'guest'}),third=rooms.add(room,c,{name:'third'});
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],true);room.game.state='running';room.game.countdown=0;
 return {rooms,room,a,b,c,guest,third};
}
test('missed same-round disconnect lobby repaired by existing heartbeat; no extra broadcast on match',async()=>{
 const {rooms,room,a,b,guest}=fixture();
 const m=room.members[0],s=session(rooms,a,true,{room,member:m});
 const previous=rooms.lobby(room);
 rooms.disconnect(room,guest);a.messages=[];
 await s.receive(JSON.stringify({type:'ping',id:1,lobbyPhase:previous.phase,lobbyMatchId:previous.matchId,lobbyRevision:previous.revision}));
 assert.deepEqual(a.messages.map(x=>x.type),['pong','lobby']);
 const repair=a.messages[1];assert.notEqual(repair.revision,previous.revision);
 assert.equal(repair.members.find(x=>x.id===guest.id).temporaryAI,true);
 a.messages=[];await s.receive(JSON.stringify({type:'ping',id:2,lobbyPhase:repair.phase,lobbyMatchId:repair.matchId,lobbyRevision:repair.revision}));
 assert.deepEqual(a.messages.map(x=>x.type),['pong']);
});
test('resumed slot reuses id and health but changes lobby revision; every recipient gets same revision',()=>{
 const {rooms,room,a,b,guest}=fixture();
 const revision=rooms.lobby(room).revision,player=room.game.players[guest.id];player.hp=437;
 rooms.disconnect(room,guest);
 const disconnected=rooms.lobby(room).revision;
 a.messages=[];const next=peer();rooms.resume(next,{code:room.code,token:guest.token});
 const hostLobby=a.messages.find(x=>x.type==='lobby'),guestLobby=next.messages.find(x=>x.type==='lobby');
 assert.equal(hostLobby.revision,guestLobby.revision);
 assert.notEqual(revision,hostLobby.revision);assert.notEqual(disconnected,hostLobby.revision);
 assert.equal(guestLobby.members.find(x=>x.id===guest.id).temporaryAI,false);
 assert.equal(room.game.players[guest.id].hp,437);
});
test('revision survives checkpoint but new authority emits unique revision on welcome',async()=>{
 const {rooms,room,guest}=fixture(),old=rooms.lobby(room).revision;
 const data=await checkpoint(room,guest,true);
 assert.equal(data.lobbyRevision,old);
 const adopted=restore(data,peer(),{code:room.code,id:guest.id,token:guest.token});
 const newRooms=new Rooms();newRooms.rooms.set(room.code,adopted.room);
 newRooms.welcome(adopted.room,adopted.member);
 const newRevision=newRooms.lobby(adopted.room).revision;
 assert.notEqual(newRevision,old);assert.equal(adopted.room.host,guest.id);
});
test('congested connection defers missed roster repair; subsequent ping repairs',()=>{
 const {rooms,room,a,guest}=fixture();const prev=rooms.lobby(room);
 rooms.disconnect(room,guest);a.messages=[];
 a.bufferedAmount=8192;
 assert.equal(rooms.repairLobby(room,room.members[0],prev.phase,prev.matchId,prev.revision),false);
 assert.equal(a.messages.length,0);
 a.bufferedAmount=0;
 assert.equal(rooms.repairLobby(room,room.members[0],prev.phase,prev.matchId,prev.revision),true);
 assert.equal(a.messages[0].type,'lobby');
});

import {createMatchHealth,shouldRestoreMatchView} from '../connection-health.mjs';
test('a fresh running frame after stale recovery reopens gameplay once, even with an already-applied running state',()=>{
 const health=createMatchHealth(),round='test-round',f=elapsed=>({state:'running',elapsed});
 health.receiveFrame(round,0,f(1));
 assert.equal(health.status(round,2400),'stale');
 let panelHidden=false; // roster update opened the overlay during a stall
 const transition=(frameFreshness,phase='playing',resultsClosed=false)=>{
  if(shouldRestoreMatchView({phase,frameFreshness,panelHidden,resultsClosed}))panelHidden=true;
 };
 transition(health.receiveFrame(round,2410,f(1)));assert.equal(panelHidden,false);
 transition(health.receiveFrame(round,2420,f(.5)));assert.equal(panelHidden,false);
 transition(health.receiveFrame(round,2430,f(1.1)));assert.equal(panelHidden,true);
 assert.equal(health.status(round,2430),'live');
 assert.equal(shouldRestoreMatchView({phase:'playing',frameFreshness:'fresh',panelHidden:true,resultsClosed:false}),false);
 panelHidden=false;
 transition('fresh','ended');assert.equal(panelHidden,false);
 transition('fresh','playing',true);assert.equal(panelHidden,false);
});

import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import {MEMBER_TIMEOUT_MS} from '../connection-health.mjs';
async function until(fn,ms=5000){const end=performance.now()+ms;while(!fn()){if(performance.now()>end)assert.fail('timeout '+fn);await wait(10)}}
test('12 encrypted clients: one missed temporary-AI or resume lobby is repaired over the actual ping path',async t=>{
 const client=()=>{
  const c=new CloudSocket(TabBus,null);
  c.post=(type,data={})=>c.send(JSON.stringify({type,...data}));
  c.onmessage=e=>{const m=JSON.parse(e.data);c[m.type+'Msg']=m};
  t.after(()=>c.close());return c;
 };
 const all=Array.from({length:12},client),[host,watcher,victim]=all;
 await until(()=>all.every(c=>c.readyState===1));
 host.post('create',{name:'host',size:6,map:'sky'});
 await until(()=>host.welcomeMsg);const code=host.welcomeMsg.code;
 for(let i=1;i<12;i++){all[i].post('join',{code,name:'guest'+i});await until(()=>all[i].welcomeMsg);}
 const room=host.host.room;
 for(const m of room.members)host.rooms.ready(room,m,true);
 host.rooms.start(room,room.members[0],false);clearInterval(host.tick);
 room.game.state='running';room.game.countdown=0;room.game.elapsed=2;
 host.rooms.snapshot(room);
 await until(()=>all.every(c=>c.stateMsg?.state.state==='running'&&c.lobbyMsg?.phase==='playing'));
 const pre=watcher.lobbyMsg,identity=victim.identity,member=room.members.find(m=>m.id===identity.id);
 const deliver=watcher.deliver.bind(watcher);let rejectLobby=true;
 watcher.deliver=raw=>{if(rejectLobby&&JSON.parse(raw).type==='lobby')return;deliver(raw)};
 victim.close();member.lastContact=Date.now()-MEMBER_TIMEOUT_MS-1;
 host.rooms.tick(.025);
 await until(()=>all[3].lobbyMsg?.members.find(m=>m.id===member.id)?.temporaryAI);
 assert.equal(watcher.lobbyMsg.revision,pre.revision);rejectLobby=false;
 const ping=(id,m)=>watcher.post('ping',{id,lobbyPhase:m.phase,lobbyMatchId:m.matchId,lobbyRevision:m.revision});
 ping(100,pre);
 await until(()=>watcher.lobbyMsg.members.find(m=>m.id===member.id)?.temporaryAI);
 assert.equal(watcher.lobbyMsg.matchId,pre.matchId);
 assert.notEqual(watcher.lobbyMsg.revision,pre.revision);
 const absent=watcher.lobbyMsg;rejectLobby=true;
 const resumed=client();await until(()=>resumed.readyState===1);resumed.post('resume',{code,token:identity.token});
 await until(()=>resumed.welcomeMsg&&all[3].lobbyMsg?.members.find(m=>m.id===member.id)?.online);
 assert.equal(watcher.lobbyMsg.revision,absent.revision);
 rejectLobby=false;ping(101,absent);
 await until(()=>watcher.lobbyMsg.members.find(m=>m.id===member.id)?.online);
 assert.equal(watcher.lobbyMsg.revision,resumed.lobbyMsg.revision);
 assert.equal(resumed.identity.id,identity.id);
 assert.equal(room.matchId,pre.matchId);
 assert.ok(!room.bots.includes(identity.id));
});
