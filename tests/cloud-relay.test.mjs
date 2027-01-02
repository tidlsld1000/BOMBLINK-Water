import {directionStream} from '../direction-stream.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {CloudSocket} from '../cloud-socket.mjs';
import {joystickVector} from '../mobile-joystick.mjs';

async function until(test){
 for(let i=0;i<150;i++){if(test())return;await wait(10)}
 assert.fail('timeout');
}
function fixture(t,deliver=()=>true,delay=0){
 const clients=new Set(),wire=[];
 class LocalBus{
  constructor(open,closed,signal){this.signal=signal;clients.add(this);open()}
  join(code,cb){this.code=code;cb(true)}
  leave(){this.code=null}
  close(){clients.delete(this)}
  broadcast(packet){
   wire.push(packet);if(!deliver(packet))return;
   for(const c of clients)if(c!==this&&this.code===c.code){
    const receive=()=>c.signal(structuredClone(packet));
    if(delay)setTimeout(receive,delay);else queueMicrotask(receive);
   }
  }
 }
 function peer(Peer=null){
  const c=new CloudSocket(LocalBus,Peer);
  c.messages=[];
  c.onmessage=e=>{const m=JSON.parse(e.data);c.messages.push(m);c[m.type+'Msg']=m};
  c.post=(type,args={})=>c.send(JSON.stringify({type,...args}));
  t.after(()=>c.close());return c;
 }
 return {peer,wire};
}
for(const map of ['space','aqua','desert','sky','volcano'])test(map+' • no WebRTC: join, two-way inputs, single shared pickup and reconnect',async t=>{
 const {peer,wire}=fixture(t),a=peer(),b=peer();
 a.post('create',{map,size:2,team:0,name:'testblue'});
 const code=a.welcomeMsg.code;
 b.post('join',{code,team:0,name:'testguest'});
 await until(()=>b.welcomeMsg&&a.lobbyMsg.members.length===2);
 assert.equal((await b.routeStats()).route,'realtime');
 a.post('ready',{value:true});b.post('ready',{value:true});
 await until(()=>a.lobbyMsg.members.every(m=>m.ready));
 a.post('start',{fillBots:true});await until(()=>b.stateMsg?.state.state==='countdown');
 const room=a.host.room,g=room.game;
 clearInterval(a.tick);room.bots=[];g.countdown=0;g.state='running';
 Object.assign(g.players[0],{x:5,y:8});Object.assign(g.players[1],{x:7,y:8});
 g.supplies=[{x:6,y:8,team:0,at:0,landAt:0,expires:5}];
 a.post('input',{dir:joystickVector(45,0).direction});b.post('input',{dir:joystickVector(-45,0).direction});
 await until(()=>room.members[1].dir===3);
 let picked=false;
 for(let i=0;i<10;i++)if(a.rooms.tick(.008)){picked=true;break}
 assert.ok(picked);
 // A congested relay defers full frames; the production tick retries when drained.
 await until(()=>room.members.every(m=>(m.ws?.bufferedAmount??0)===0));
 a.rooms.snapshot(room,{periodic:true,pickedUp:true,now:performance.now()+1000});
 await until(()=>b.stateMsg.state.state==='running');
 for(const c of [a,b]){
  const s=c.stateMsg.state;
  assert.equal(s.supplies.length,0);
  assert.equal(s.players[0].ammo+s.players[1].ammo,1);
  assert.ok(s.players.some(p=>p.balloonPickup&&p.moveCd>0));
 }
 const token=b.welcomeMsg.token;
 assert.ok(!JSON.stringify(wire).includes(token)&&!JSON.stringify(wire).includes('testguest'));
 b.close();const d=peer();d.post('resume',{code,token});
 await until(()=>d.stateMsg?.state.state==='running');assert.equal(d.welcomeMsg.id,1);
 d.post('ping',{id:77});await until(()=>d.pongMsg?.id===77);
 assert.equal(d.stateMsg.state.map,map);
});
test('direct peers send ICE separately and prefer a working data channel',async t=>{
 const wire=[];
 const buses=[];
 class Bus{
  constructor(open,closed,onSignal){this.onSignal=onSignal;buses.push(this);open()}
  join(code,cb){cb(true)}
  leave(){}
  close(){}
  broadcast(m){wire.push(m);for(const b of buses)if(b!==this)queueMicrotask(()=>b.onSignal(m))}
 }
 const peers=[];
 class Peer{
  constructor(){peers.push(this);this.ice=[]}
  createDataChannel(){this.ch={label:'game',readyState:'open',bufferedAmount:0};return this.ch}
  createOffer(){return {sdp:'offer',type:'offer'}}
  createAnswer(){return {sdp:'answer',type:'answer'}}
  setLocalDescription(d){this.localDescription=d;this.onicecandidate({candidate:{toJSON:()=>({candidate:d.sdp})}})}
  async setRemoteDescription(d){
   await wait(5);
   if(d.type==='answer'){
    const a=this.ch,b=peers[1].createDataChannel();
    for(const [self,other] of [[a,b],[b,a]])self.send=data=>queueMicrotask(()=>other.onmessage({data}));
    peers[1].ondatachannel({channel:b});a.onopen();
   }
  }
  async addIceCandidate(c){this.ice.push(c)}
  close(){}
 }
 const a=new CloudSocket(Bus,Peer),b=new CloudSocket(Bus,Peer);
 t.after(()=>{b.close();a.close()});
 a.send(JSON.stringify({type:'create',name:'host',map:'aqua'}));
 b.send(JSON.stringify({type:'join',name:'guest',code:a.host.room.code}));
 await until(()=>a.host.room.members.length===2&&!b.pending);
 assert.deepEqual(peers.map(p=>p.ice.length),[1,1]);
 assert.equal(b.peer.relay,undefined);
 assert.deepEqual(wire.map(m=>m.kind),['offer','ice','answer','ice']);
});
class EmptyIce {
 async addIceCandidate(){}
 createDataChannel(){return {}}
 createOffer(){return {sdp:'no candidates',type:'offer'}}
 createAnswer(){return {sdp:'no candidates',type:'answer'}}
 setLocalDescription(d){this.localDescription=d;this.iceGatheringState='complete';this.onicecandidate({candidate:null})}
 async setRemoteDescription(){}
 close(){}
}
test('two empty ICE lists switch early without waiting for the direct timeout',async t=>{
 const {peer,wire}=fixture(t),a=peer(EmptyIce),b=peer(EmptyIce);
 a.post('create',{name:'host',map:'aqua'});
 b.post('join',{code:a.welcomeMsg.code,name:'guest'});
 await until(()=>b.welcomeMsg);
 assert.equal(b.peer.relay,true);
 assert.equal(wire.filter(m=>m.kind==='relayRequest').length,1);
 assert.equal(a.host.room.members.length,2);
});
for(const kind of ['relayRequest','relayAccept'])test('recovers a lost '+kind+' without a duplicate guest',async t=>{
 let dropped=false;
 const {peer,wire}=fixture(t,m=>{
  if(!dropped&&m.kind===kind){dropped=true;return false}
  return true;
 });
 const a=peer(),b=peer();
 a.post('create',{name:'host',map:'aqua'});
 b.post('join',{code:a.welcomeMsg.code,name:'guest'});
 await until(()=>b.welcomeMsg);
 const attempts=wire.filter(m=>m.kind==='relayRequest');
 assert.equal(attempts.length,2);
 assert.equal(attempts[0].id,attempts[1].id);
 assert.equal(a.links.size,1);
 assert.equal(a.host.room.members.length,2);
 assert.equal(b.messages.filter(m=>m.type==='welcome').length,1);
});
test('35ms each way: two dropped releases still stop the guest on the host',async t=>{
 let discard=0;
 const {peer}=fixture(t,m=>{
  if(discard&&m.kind==='packet'&&m.from==='guest'){discard--;return false}
  return true;
 },35);
 const a=peer(),b=peer();
 a.post('create',{name:'host',map:'aqua',size:1,team:0});
 b.post('join',{name:'guest',team:1,code:a.welcomeMsg.code});
 await until(()=>b.welcomeMsg);
 a.post('ready',{value:true});b.post('ready',{value:true});
 await until(()=>a.lobbyMsg.members.every(m=>m.ready));
 a.post('start');await until(()=>b.stateMsg?.state.state==='countdown');
 const room=a.host.room,guest=room.members.find(m=>m.id===b.welcomeMsg.id);
 room.game.countdown=0;room.game.state='running';
 const pad=directionStream(m=>{b.send(JSON.stringify(m));return true},()=>{});
 pad.update(joystickVector(-48,0).direction,b.peer.relay);
 await until(()=>guest.dir===3);
 discard=2;
 pad.update(undefined,true);
 await wait(65);pad.update(undefined,true);
 await wait(65);pad.update(undefined,true);
 await until(()=>guest.dir===null);
 assert.equal(discard,0);
 // Expiring a direction after 300ms alone never sets guest.dir to null.
 assert.equal(guest.ws.readyState,1);
 await wait(240);
 a.rooms.snapshot(room);
 await until(()=>b.stateMsg.state.players[guest.id].x===room.game.players[guest.id].x);
 assert.equal(b.stateMsg.state.state,'running');
});
test('only one side reporting empty ICE does not preempt the direct route',async t=>{
 class HasIce extends EmptyIce {
  setLocalDescription(d){
   this.onicecandidate({candidate:{toJSON:()=>({candidate:'host candidate'})}});
   super.setLocalDescription(d);
  }
  async addIceCandidate(){}
 }
 const {peer,wire}=fixture(t),a=peer(HasIce),b=peer(EmptyIce);
 a.post('create',{name:'host',map:'space'});
 b.post('join',{code:a.welcomeMsg.code,name:'guest'});
 await until(()=>wire.some(m=>m.kind==='answer'));
 assert.equal(wire.filter(m=>m.kind==='emptyIce').length,1);
 assert.equal(b.pending.relay,undefined);
 assert.ok(!wire.some(m=>m.kind==='relayRequest'));
});
test('12 local relay clients share the same volley, each receives only its own launch early',async t=>{
 const {peer}=fixture(t),peers=Array.from({length:12},()=>peer()),host=peers[0];
 host.post('create',{map:'aqua',size:6,team:0,name:'host'});
 const code=host.welcomeMsg.code;
 peers.slice(1).forEach((c,i)=>c.post('join',{name:'guest'+i,team:(i+1)%2,code}));
 await until(()=>peers.every(c=>c.welcomeMsg));
 for(const c of peers)c.post('ready',{value:true});
 await until(()=>host.host.room.members.every(m=>m.ready));
 host.post('start');
 await until(()=>peers.every(c=>c.stateMsg?.state.state==='countdown'));
 clearInterval(host.tick);
 const room=host.host.room,g=room.game;
 g.state='running';g.countdown=0;
 for(const p of g.players){p.ammo=1;p.y=8}
 for(const c of peers)c.post('throw',{power:.5});
 await until(()=>peers.every(c=>c.launchMsg));
 host.rooms.snapshot(room);
 await until(()=>peers.every(c=>c.stateMsg.state.shots.length===12));
 for(const c of peers){
  const list=c.messages.filter(m=>m.type==='launch'),s=c.stateMsg.state;
  assert.equal(list.length,1);assert.equal(list[0].shot.owner,c.welcomeMsg.id);
  assert.equal(s.players.length,12);assert.ok(s.players.every(p=>p.ammo===0));
  assert.equal(new Set(s.shots.map(v=>v.owner)).size,12);
  assert.deepEqual(s.shots,host.stateMsg.state.shots);
 }
});
