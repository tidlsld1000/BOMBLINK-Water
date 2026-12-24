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
 assert.equal(r.game.state,'countdown');
 const x=r.game.players[0].x,y=r.game.players[0].y;
 rooms.input(r,host,{type:'input',dir:0});rooms.tick(.05);assert.equal(r.game.players[0].y,y);
 for(let i=0;i<59;i++)rooms.tick(.05);assert.equal(r.game.state,'running');
 rooms.input(r,host,{type:'input',dir:0});rooms.tick(.05);assert.ok(r.game.players[0].y<y);assert.equal(r.game.players[0].x,x);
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
  a.send({type:'create',name:'Alpha',size:1,character:8});const welcome=await a.wait('welcome');
  b.send({type:'join',name:'Beta',code:welcome.code,character:5});const other=await b.wait('welcome');assert.equal(other.id,6);
  b.send({type:'start',fillBots:true});assert.match((await b.wait('error')).message,/방장/);
  a.send({type:'ready',value:true});b.send({type:'ready',value:true});
  await new Promise(r=>setTimeout(r,50));a.send({type:'start'});let state=await a.wait('state');assert.equal(state.state.state,'countdown');assert.equal(state.state.elapsed,0);
  assert.equal(state.state.players[0].character,8);assert.equal(state.state.players[6].character,5);
  const peer=await b.wait('state');assert.equal(peer.state.countdown,state.state.countdown);
  while(state.state.state==='countdown')state=await a.wait('state');
  assert.equal(state.state.state,'running');assert.ok(state.state.elapsed<.1);
  b.send({type:'input',dir:0});await new Promise(r=>setTimeout(r,150));
  assert.ok(app.rooms.rooms.get(welcome.code).game.players[6].y<9);
  const res=await fetch(origin+'/health');assert.equal((await res.json()).ok,true);
  assert.equal((await fetch(origin+'/')).status,200);
 }finally{for(const ws of clients)ws.terminate();app.close();}
});

test('authenticated resume replaces a half-open socket without losing membership',()=>{
 const rooms=new Rooms(),old=fake(),replacement=fake();
 let closeArgs;old.close=(...args)=>{closeArgs=args;};
 const room=rooms.create(old,{name:'Host',size:1}),member=room.members[0];
 member.dir=2;member.lastInput=123;
 assert.equal(rooms.resume(replacement,{code:room.code,token:member.token}),room);
 assert.equal(member.ws,replacement);assert.equal(member.dir,null);assert.equal(member.lastInput,0);
 assert.equal(closeArgs[0],4001);assert.equal(room.members.length,1);
});
test('expired disconnected sessions cannot resume',()=>{
 const rooms=new Rooms(),room=rooms.create(fake(),{name:'Host'}),member=room.members[0];
 rooms.disconnect(room,member);member.disconnected=Date.now()-31000;
 assert.throws(()=>rooms.resume(fake(),{code:room.code,token:member.token}));
});
test('live ping and resume replace the previous connection',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const port=app.server.address().port,origin='http://127.0.0.1:'+port,clients=[];
 const open=async()=>{
  const ws=new WebSocket('ws://127.0.0.1:'+port+'/socket',{origin});clients.push(ws);
  const messages=[],waiters=[];
  ws.on('message',raw=>{const m=JSON.parse(raw);const i=waiters.findIndex(w=>w.type===m.type);if(i<0)messages.push(m);else{const [w]=waiters.splice(i,1);clearTimeout(w.timer);w.resolve(m);}});
  const wait=type=>{const i=messages.findIndex(m=>m.type===type);if(i>=0)return Promise.resolve(messages.splice(i,1)[0]);return new Promise((resolve,reject)=>{const w={type,resolve,timer:setTimeout(()=>reject(Error('timeout '+type)),3000)};waiters.push(w);});};
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  return {ws,wait,send:m=>ws.send(JSON.stringify(m))};
 };
 try{
  const a=await open();a.send({type:'ping',id:123});assert.equal((await a.wait('pong')).id,123);
  a.send({type:'create',name:'Host'});const welcome=await a.wait('welcome');
  const closed=new Promise(r=>a.ws.once('close',code=>r(code)));
  const b=await open();b.send({type:'resume',code:welcome.code,token:welcome.token});
  assert.equal((await b.wait('welcome')).id,welcome.id);assert.equal(await closed,4001);
  assert.equal(app.rooms.rooms.get(welcome.code).members[0].ws.readyState,1);
  b.send({type:'ready',value:true});
 }finally{for(const ws of clients)ws.terminate();app.close();}
});

test('only lobby host changes map; resets readiness and starts on selected map',()=>{
 const rooms=new Rooms(),a=fake(),b=fake();
 const room=rooms.create(a,{name:'Host',size:1});
 rooms.join(b,{name:'Guest',code:room.code});
 const [host,guest]=room.members;
 rooms.ready(room,host,true);rooms.ready(room,guest,true);
 assert.throws(()=>rooms.setMap(room,guest,'beach'),/방장/);
 assert.throws(()=>rooms.setMap(room,host,'invalid'),/경기장/);
 assert.equal(room.map,'glacier');assert.ok(host.ready&&guest.ready);
 for(const map of ['blossom','candy','beach','glacier','beach']){
  rooms.setMap(room,host,map);
  assert.equal(a.messages.at(-1).map,map);assert.equal(b.messages.at(-1).map,map);
  assert.ok(!host.ready&&!guest.ready);
 }
 rooms.ready(room,host,true);rooms.ready(room,guest,true);
 rooms.start(room,host,false);assert.equal(room.game.map,'beach');
 assert.throws(()=>rooms.setMap(room,host,'candy'),/대기실/);
});
