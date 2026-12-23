import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../server/rooms.mjs';
import {createServer} from '../server/index.mjs';
import WebSocket from '../vendor/ws/wrapper.mjs';
const socket=()=>({readyState:1,bufferedAmount:0,messages:[],send(s){this.messages.push(JSON.parse(s));}});
test('choose a team on entry and change it while preserving host and resume identity',()=>{
 const rooms=new Rooms(),a=socket(),b=socket();
 const room=rooms.create(a,{name:'Host',size:2,team:1});
 const host=room.members[0];assert.equal(host.team,1);assert.equal(room.host,6);
 rooms.join(b,{code:room.code,name:'Guest',team:0});
 rooms.ready(room,host,true);rooms.chooseTeam(room,host,0);
 assert.equal(host.team,0);assert.equal(host.id,1);assert.equal(room.host,1);assert.equal(host.ready,false);
 const welcome=a.messages.filter(m=>m.type==='welcome').at(-1);assert.equal(welcome.id,1);
 const next=socket();rooms.disconnect(room,host);rooms.resume(next,{code:room.code,token:host.token});
 assert.equal(next.messages.find(m=>m.type==='welcome').id,1);
 rooms.chooseTeam(room,host,1);assert.equal(room.host,6);
});
test('full teams, invalid choices and in-game changes are rejected without modifying membership',()=>{
 const rooms=new Rooms(),room=rooms.create(socket(),{name:'A',size:1,team:0});
 rooms.join(socket(),{code:room.code,name:'B',team:1});
 const [a,b]=room.members;rooms.ready(room,a,true);rooms.ready(room,b,true);
 assert.throws(()=>rooms.chooseTeam(room,a,1),/가득/);
 assert.throws(()=>rooms.chooseTeam(room,a,9),/팀/);
 assert.equal(a.id,0);assert.equal(a.ready,true);
 rooms.start(room,a,false);
 assert.throws(()=>rooms.chooseTeam(room,a,0),/대기실/);
});
test('six slots per team are enforced and released slots can be reused',()=>{
 const rooms=new Rooms(),room=rooms.create(socket(),{name:'A',size:6,team:0});
 for(let i=1;i<6;i++)rooms.join(socket(),{code:room.code,name:'B'+i,team:0});
 assert.throws(()=>rooms.join(socket(),{code:room.code,name:'Full',team:0}),/가득/);
 rooms.join(socket(),{code:room.code,name:'Green',team:1});
 const freed=room.members[2];rooms.leave(room,freed);
 rooms.chooseTeam(room,room.members.at(-1),0);
 assert.equal(room.members.at(-1).id,freed.id);
});
test('live websocket team selection updates the lobby and client identity',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;
 const ws=new WebSocket(origin.replace('http:','ws:')+'/socket',{origin});
 const queue=[],waiters=[];
 ws.on('message',raw=>{const m=JSON.parse(raw);const i=waiters.findIndex(w=>w.type===m.type);if(i<0)queue.push(m);else{const [w]=waiters.splice(i,1);clearTimeout(w.timer);w.resolve(m);}});
 const wait=type=>{const i=queue.findIndex(m=>m.type===type);if(i>=0)return Promise.resolve(queue.splice(i,1)[0]);return new Promise((resolve,reject)=>{const w={type,resolve,timer:setTimeout(()=>reject(Error('timeout '+type)),3000)};waiters.push(w);});};
 try{
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  ws.send(JSON.stringify({type:'create',name:'Host',size:2,team:0}));
  assert.equal((await wait('welcome')).id,0);await wait('lobby');
  ws.send(JSON.stringify({type:'team',team:1}));
  assert.equal((await wait('welcome')).id,6);
  const lobby=await wait('lobby');assert.equal(lobby.host,6);assert.equal(lobby.members[0].team,1);
 }finally{ws.terminate();app.close();}
});
