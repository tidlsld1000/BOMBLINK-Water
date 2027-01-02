import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSocket} from '../cloud-socket.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {ZodiacGame} from '../zodiac-engine.mjs';
import {decodeRoster} from '../roster-wire.mjs';

function makeHost(t,Peer){
 const messages=[];
 class Bus {
  constructor(open){open()}
  join(code,ready){ready(true)}
  broadcast(packet){messages.push(packet)}
  close(){} leave(){}
 }
 const host=new CloudSocket(Bus,Peer);
 host.send(JSON.stringify({type:'create',name:'host',map:'sky'}));
 t.after(()=>host.close());
 return {host,messages};
}
test('unavailable host reports failure promptly, without a new player',async t=>{
 const {host,messages}=makeHost(t,null),id=crypto.randomUUID();
 await host.signal({id,kind:'offer',sdp:'offer'});
 assert.deepEqual(messages,[{id,kind:'directUnavailable'}]);
 assert.equal(host.host.room.members.length,1);
});
test('early ICE survives reordering, is bounded and cleared on reset',async t=>{
 const seen=[];
 class Peer{
  async setRemoteDescription(){this.remote=true}
  async addIceCandidate(c){assert.ok(this.remote);seen.push(c.candidate)}
  createAnswer(){return {sdp:'answer',type:'answer'}}
  setLocalDescription(d){this.localDescription=d}
  close(){}
 }
 const {host}=makeHost(t,Peer);
 const id=crypto.randomUUID(),ice=(id,candidate)=>host.signal({id,kind:'ice',candidate:{candidate}});
 for(let i=0;i<50;i++)await ice(id,'candidate'+i);
 assert.equal(host.links.size,0);
 await host.signal({id,kind:'offer',sdp:'offer'});
 assert.equal(seen.length,16);
 assert.equal(seen[0],'candidate0');
 assert.equal(host.earlyIce.size,0);
 for(let i=0;i<50;i++)await ice(crypto.randomUUID(),'candidate');
 assert.equal(host.earlyIce.size,24);
 host.reset();assert.equal(host.earlyIce.size,0)
});
for(const teamSize of [1,2])test(teamSize+'v'+teamSize+' relay snapshots restore full state and reduce bytes',()=>{
 const game=new ZodiacGame({map:'volcano',teamSize,random:()=>.33});game.start();
 const capture=relay=>({relay,readyState:1,bufferedAmount:0,fastPlay:true,send(s){this.raw=s}});
 const a=capture(true),b=capture(false),room={game,members:[{ws:a},{ws:b}],spectators:[],matchId:'sample'};
 const rooms=new Rooms();
 for(let i=0;i<25;i++){
  game.step(.05,{multiplayer:true,players:{0:{dir:1}},bots:[]});
  rooms.snapshot(room);
  const m=JSON.parse(a.raw);decodeRoster(m);
  assert.deepEqual(m,JSON.parse(b.raw));assert.ok(a.raw.length<b.raw.length)
 }
});
test('small backlogs allow one immediate movement acknowledgment, congestion still defers',()=>{
 for(const bufferedAmount of [2048,8192,80000]){
  const game=new ZodiacGame({map:'sky',teamSize:1});game.start();
  Object.assign(game.players[0],{x:3,y:8});const messages=[];
  const ws={fastPlay:true,readyState:1,bufferedAmount,send(s){messages.push(JSON.parse(s))}};
  const room={game,phase:'playing',code:'q',members:[{id:0,ws,dir:1,lastInput:Date.now()}],bots:[],spectators:[]};
  const rooms=new Rooms();rooms.rooms.set(room.code,room);rooms.tick(.008);
  assert.equal(messages.length,bufferedAmount<8192?1:0);
  ws.bufferedAmount=0;rooms.tick(.008);rooms.tick(.008);
  assert.deepEqual(messages.map(m=>m.type),['motion'])
 }
});
