import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {CloudSocket} from '../cloud-socket.mjs';
import {joystickVector} from '../mobile-joystick.mjs';

async function until(test){
 for(let i=0;i<150;i++){if(test())return;await wait(10)}
 assert.fail('timeout');
}
function fixture(t){
 const clients=new Set(),wire=[];
 class LocalBus{
  constructor(open,closed,signal){this.signal=signal;clients.add(this);open()}
  join(code,cb){this.code=code;cb(true)}
  leave(){this.code=null}
  close(){clients.delete(this)}
  broadcast(packet){
   wire.push(packet);
   for(const c of clients)if(c!==this&&this.code===c.code)queueMicrotask(()=>c.signal(structuredClone(packet)));
  }
 }
 function peer(){
  const c=new CloudSocket(LocalBus,null);
  c.messages=[];
  c.onmessage=e=>{const m=JSON.parse(e.data);c.messages.push(m);c[m.type+'Msg']=m};
  c.post=(type,args={})=>c.send(JSON.stringify({type,...args}));
  t.after(()=>c.close());return c;
 }
 return {peer,wire};
}
for(const map of ['space','aqua'])test(map+' • no WebRTC: join, two-way inputs, single shared pickup and reconnect',async t=>{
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
 assert.ok(picked);a.rooms.snapshot(room,{periodic:true,pickedUp:true});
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
