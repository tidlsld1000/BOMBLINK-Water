import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/index.mjs';
import WebSocket from '../vendor/ws/wrapper.mjs';
import { Rooms } from '../server/rooms.mjs';
const fake=()=>({readyState:1,bufferedAmount:0,messages:[],send(s){this.messages.push(JSON.parse(s));}});
test('room permissions, readiness, balanced slots and bot takeover',()=>{
 const rooms=new Rooms(),a=fake(),b=fake();
 const r=rooms.create(a,{name:'A',size:2});rooms.join(b,{code:r.code,name:'B'});
 const [host,guest]=r.members;assert.equal(host.id,0);assert.equal(guest.id,6);
 assert.throws(()=>rooms.start(r,guest,true));assert.throws(()=>rooms.start(r,host,true));
 rooms.ready(r,host,true);rooms.ready(r,guest,true);
 assert.throws(()=>rooms.start(r,host,false));rooms.start(r,host,true);
 assert.equal(r.bots.length,2);
 const x=r.game.players[0].x;rooms.input(r,host,{type:'input',dir:0});rooms.tick(.05);
 assert.notEqual(r.game.players[0].y,9);assert.equal(r.game.players[0].x,x);
 rooms.disconnect(r,guest);const c=fake();rooms.resume(c,{code:r.code,token:guest.token});assert.equal(guest.ws,c);
 rooms.leave(r,guest);assert.ok(r.bots.includes(6));
});
test('reject invalid settings and forged reconnect',()=>{
 const r=new Rooms();assert.throws(()=>r.create(fake(),{name:'x',size:99}));
 const room=r.create(fake(),{name:'x'});assert.throws(()=>r.resume(fake(),{code:room.code,token:'a'.repeat(48)}));
});
test('two live websocket clients play a server-authoritative match',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const port=app.server.address().port,origin='http://127.0.0.1:'+port;
 const clients=[];
 function client(){
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/socket',{origin});clients.push(ws);
  const inbox=[],waiters=[];
  ws.on('message',raw=>{const m=JSON.parse(raw);const i=waiters.findIndex(w=>w.type===m.type);if(i>=0){const [w]=waiters.splice(i,1);clearTimeout(w.timer);w.resolve(m);}else inbox.push(m);});
  const wait=type=>{const i=inbox.findIndex(m=>m.type===type);if(i>=0)return Promise.resolve(inbox.splice(i,1)[0]);return new Promise((resolve,reject)=>{const w={type,resolve,timer:setTimeout(()=>reject(Error('timeout '+type)),3000)};waiters.push(w);});};
  return {ws,wait,send:m=>ws.send(JSON.stringify(m)),open:new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);})};
 }
 try{
  const a=client(),b=client();await Promise.all([a.open,b.open]);
  a.send({type:'create',name:'Alpha',size:1});const welcome=await a.wait('welcome');
  b.send({type:'join',name:'Beta',code:welcome.code});const other=await b.wait('welcome');assert.equal(other.id,6);
  b.send({type:'start',fillBots:true});assert.match((await b.wait('error')).message,/방장/);
  a.send({type:'ready',value:true});b.send({type:'ready',value:true});
  await new Promise(r=>setTimeout(r,50));a.send({type:'start'});const state=await a.wait('state');assert.equal(state.state.state,'running');
  b.send({type:'input',dir:0});await new Promise(r=>setTimeout(r,150));
  assert.ok(app.rooms.rooms.get(welcome.code).game.players[6].y<9);
  const res=await fetch(origin+'/health');assert.equal((await res.json()).ok,true);
  assert.equal((await fetch(origin+'/')).status,200);
 }finally{for(const ws of clients)ws.terminate();app.close();}
});
