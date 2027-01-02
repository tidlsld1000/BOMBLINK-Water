import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {Rooms} from '../cloud-rooms.mjs';
import {successor,checkpoint,restore} from '../host-transfer.mjs';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
const ws=()=>({readyState:1,bufferedAmount:0,send(){}});
function setup(){
 const rooms=new Rooms(),room=rooms.create(ws(),{name:'host',map:'volcano',size:3});
 const first=rooms.add(room,ws(),{name:'one',team:1});
 const second=rooms.add(room,ws(),{name:'two',team:0});
 return {rooms,room,first,second}
}
function start(rooms,r){
 r.members.forEach(m=>rooms.ready(r,m,true));
 rooms.start(r,r.members[0],true);r.game.state='running';r.game.countdown=0;
}
test('first game uses arrival order, not numeric slot or live damage',()=>{
 const {rooms,room,first,second}=setup();start(rooms,room);
 room.game.players[second.id].damageDealt=300;
 assert.equal(room.host,0);assert.equal(rooms.lobby(room).nextHost,first.id);
 rooms.leave(room,room.members[0]);assert.equal(room.host,first.id)
});
test('last completed score survives team changes and resets only at next finish',()=>{
 const {rooms,room,first,second}=setup();start(rooms,room);
 room.game.players[0].damageDealt=999;
 room.game.players[second.id].damageDealt=155;
 room.game.players[first.id].damageDealt=20;
 room.game.elapsed=59.99;rooms.tick(.02);
 assert.equal(room.phase,'ended');assert.equal(successor(room),second);
 rooms.returnToLobby(room);rooms.chooseTeam(room,second,1);
 assert.equal(successor(room),second);
 start(rooms,room);room.game.players[first.id].damageDealt=500;
 assert.equal(successor(room),second);
 room.game.elapsed=59.99;rooms.tick(.02);
 assert.equal(successor(room),first)
});
test('ties, absent humans, AI and spectators',()=>{
 const {rooms,room,first,second}=setup();start(rooms,room);
 first.previousScore=second.previousScore=12;
 rooms.spectate(ws(),{code:room.code});
 assert.equal(successor(room),first);
 rooms.disconnect(room,first);assert.equal(successor(room),second);
 rooms.disconnect(room,second);assert.equal(successor(room),null)
});
test('transfer preserves field and does not include raw player credentials',async()=>{
 const {rooms,room,first}=setup();start(rooms,room);
 room.game.water.set(8,{x:8,y:0,expires:12});
 room.game.players[first.id].hp=342;room.game.players[first.id].ammo=1;
 const raw=JSON.stringify(await checkpoint(room,first));
 for(const m of room.members)assert.ok(!raw.includes(m.token));
 const {room:r}=restore(JSON.parse(raw),ws(),{code:room.code,id:first.id,token:first.token});
 assert.deepEqual(r.game.water,room.game.water);assert.equal(r.matchId,room.matchId);
 assert.equal(r.game.players[first.id].hp,342);assert.equal(r.game.players[first.id].ammo,1);
 assert.ok(r.bots.includes(0));assert.equal(r.game.duration,60)
});
test('checkpoint captures one detached instant before asynchronous token hashing',async()=>{
 const {rooms,room,first}=setup();start(rooms,room);
 room.game.elapsed=12;
 room.game.players[first.id].hp=342;room.game.players[first.id].ammo=1;
 room.game.water.set(8,{x:8,y:0,expires:24});
 const pending=checkpoint(room,first,true);
 room.game.elapsed=13;
 room.game.players[first.id].hp=200;room.game.players[first.id].ammo=0;
 room.game.water.get(8).expires=35;
 first.previousScore=88;
 const data=await pending;
 assert.equal(data.game.elapsed,12);
 assert.equal(data.game.players[first.id].hp,342);
 assert.equal(data.game.players[first.id].ammo,1);
 assert.equal(data.game.water[0][1].expires,24);
 assert.notEqual(data.members.find(m=>m.id===first.id).previousScore,88);
 room.game.players[first.id].hp=99;
 assert.equal(data.game.players[first.id].hp,342);
 for(const m of room.members)assert.ok(!JSON.stringify(data).includes(m.token));
});
async function until(fn){
 for(let i=0;i<400;i++){if(fn())return;await wait(10)}
 assert.fail('timeout: '+fn)
}
function client(t){
 const s=new CloudSocket(TabBus,null);
 s.onmessage=e=>{const m=JSON.parse(e.data);s[m.type+'Msg']=m};
 s.post=(type,data={})=>s.send(JSON.stringify({type,...data}));
 t.after(()=>s.close());return s
}
test('three real local channels: previous leader takes over, third player resumes and can change hosts again',async t=>{
 const a=client(t),b=client(t),c=client(t);
 await until(()=>a.readyState===1);a.post('create',{name:'A',size:2,map:'sky'});
 await until(()=>a.welcomeMsg);const code=a.welcomeMsg.code;
 b.post('join',{name:'B',code});await until(()=>b.welcomeMsg);
 c.post('join',{name:'C',code});await until(()=>c.welcomeMsg);
 const r=a.host.room;start(a.rooms,r);clearInterval(a.tick);
 r.game.players[c.welcomeMsg.id].damageDealt=50;
 r.game.elapsed=49.99;a.rooms.tick(.02);a.rooms.returnToLobby(r);
 start(a.rooms,r);r.game.elapsed=14;
 const id=r.matchId;r.game.players[b.welcomeMsg.id].hp=411;
 a.post('leave');await until(()=>c.host?.room?.members.every(m=>m.ws)&&a.leftMsg);
 assert.equal(c.host.room.host,c.welcomeMsg.id);assert.equal(c.host.room.code,code);
 assert.equal(c.host.room.matchId,id);assert.ok(c.host.room.game.elapsed>=14);
 assert.equal(c.host.room.game.players[b.welcomeMsg.id].hp,411);
 await until(()=>b.lobbyMsg.host===c.welcomeMsg.id);
 b.post('ping',{id:73});await until(()=>b.pongMsg?.id===73);
 c.post('leave');await until(()=>b.host?.room&&c.leftMsg);
 assert.equal(b.host.room.host,b.welcomeMsg.id);
 assert.equal(b.host.room.matchId,id);
});
test('first lobby transfer permits a new join with the same room code',async t=>{
 const a=client(t),b=client(t),c=client(t);
 await until(()=>a.readyState===1);a.post('create',{name:'A',size:2,map:'volcano'});
 await until(()=>a.welcomeMsg);const code=a.welcomeMsg.code;
 b.post('join',{name:'B',code});await until(()=>b.welcomeMsg);
 a.post('leave');await until(()=>a.leftMsg&&b.host?.room);
 assert.equal(b.host.room.host,b.welcomeMsg.id);
 b.post('map',{map:'sky'});c.post('join',{name:'C',code});
 await until(()=>c.lobbyMsg?.map==='sky');
 assert.equal(c.lobbyMsg.host,b.welcomeMsg.id);
 assert.equal(c.lobbyMsg.nextHost,c.welcomeMsg.id);
});
test('an offline player can resume after transfer but cannot displace the selected host',async t=>{
 const a=client(t),b=client(t),c=client(t);
 await until(()=>a.readyState===1);a.post('create',{name:'A',size:2,map:'volcano'});
 await until(()=>a.welcomeMsg);const code=a.welcomeMsg.code;
 b.post('join',{name:'B',code});await until(()=>b.welcomeMsg);
 c.post('join',{name:'C',code});await until(()=>c.welcomeMsg);
 const member=a.host.room.members.find(m=>m.name==='B');
 member.previousScore=400;
 a.rooms.disconnect(a.host.room,member);b.close();
 a.post('leave');await until(()=>a.leftMsg&&c.host?.room);
 const d=client(t);await until(()=>d.readyState===1);
 d.post('resume',{code,token:b.welcomeMsg.token});await until(()=>d.lobbyMsg);
 assert.equal(d.welcomeMsg.id,b.welcomeMsg.id);
 assert.equal(d.lobbyMsg.host,c.welcomeMsg.id);
 assert.equal(d.lobbyMsg.nextHost,d.welcomeMsg.id);
});
test('direct data channel hands lobby authority to the first joiner',async t=>{
 const peers=[];
 class Peer{
  constructor(){peers.push(this)}
  createDataChannel(){return this.channel={readyState:'open',label:'game',bufferedAmount:0}}
  createOffer(){return {type:'offer',sdp:'offer'}}
  createAnswer(){return {type:'answer',sdp:'answer'}}
  setLocalDescription(d){this.localDescription=d}
  async setRemoteDescription(d){
   if(d.type!=='answer')return;
   const other=peers[1].createDataChannel();
   for(const [a,b] of [[this.channel,other],[other,this.channel]]){
    a.send=data=>queueMicrotask(()=>b.onmessage({data}));
    a.close=()=>{a.readyState=b.readyState='closed';queueMicrotask(()=>b.onclose?.())};
   }
   peers[1].ondatachannel({channel:other});this.channel.onopen()
  }
  close(){this.channel?.close()}
 }
 const a=new CloudSocket(TabBus,Peer),b=new CloudSocket(TabBus,Peer);
 t.after(()=>{a.close();b.close()});
 await until(()=>a.readyState===1);
 a.send(JSON.stringify({type:'create',name:'first',size:2,map:'sky'}));
 await until(()=>a.host?.room);const code=a.host.room.code;
 b.send(JSON.stringify({type:'join',name:'next',code}));
 await until(()=>b.identity);assert.ok(b.peerConnection);
 a.send(JSON.stringify({type:'leave'}));
 await until(()=>b.host?.room&&!a.host);
 assert.equal(b.host.room.code,code);
 assert.equal(b.host.room.host,b.identity.id);
 assert.equal(b.host.room.members.length,1);
});
