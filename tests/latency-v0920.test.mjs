import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import WebSocket from '../vendor/ws/wrapper.mjs';
import {createServer} from '../server/index.mjs';
import {Rooms} from '../server/rooms.mjs';
import {createSnapshotPlayback} from '../public/network-playback.mjs';

test('steady 20 Hz feed presents at least 45 ms closer to the server than the old buffer',()=>{
 const old=createSnapshotPlayback({delay:.120}),fast=createSnapshotPlayback();
 let a,b;
 for(let i=0;i<=300;i++){
  const now=i*1000/60+57;
  if(i%3===0){
   const frame={map:'blossom',state:'running',elapsed:i/60,players:[]};
   old.push(frame,now);fast.push(frame,now);
  }
  a=old.sample(now);b=fast.sample(now);
  assert.ok(b.time<=b.latestState.elapsed);
 }
 assert.ok(b.time-a.time>=.045);
});
test('players and spectators recover from queued snapshots and still receive the final result',()=>{
 const peer=()=>({readyState:1,bufferedAmount:0,out:[],send(s){this.out.push(JSON.parse(s))}});
 const rooms=new Rooms(),player=peer(),viewer=peer();
 const room=rooms.create(player,{name:'A',size:6});
 rooms.ready(room,room.members[0],true);
 rooms.start(room,room.members[0],true);
 rooms.spectate(viewer,{code:room.code,name:'B'});
 for(const ws of [player,viewer]){ws.bufferedAmount=10000;ws.out.length=0;}
 rooms.snapshot(room,{periodic:true});
 for(const ws of [player,viewer]){assert.equal(ws.out.length,0);ws.bufferedAmount=0;}
 rooms.snapshot(room,{periodic:true});
 for(const ws of [player,viewer]){assert.equal(ws.out[0].state.players.length,12);ws.bufferedAmount=10000;}
 room.game.state='ended';rooms.snapshot(room);
 for(const ws of [player,viewer])assert.equal(ws.out.at(-1).state.state,'ended');
});
test('negotiated compression shrinks a full room update and legacy connections get identical data', {timeout:5000},async()=>{
 const app=createServer(),clients=[];
 try{
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const host='127.0.0.1:'+app.server.address().port;
  for(const enabled of [false,true]){
   const client=new WebSocket('ws://'+host+'/socket',{origin:'http://'+host,perMessageDeflate:enabled});
   clients.push(client);await once(client,'open');
   assert.equal(client.extensions.includes('permessage-deflate'),enabled);
  }
  const peers=[...app.wss.clients];
  const rooms=new Rooms(),hostSocket={readyState:1,bufferedAmount:0,send(){}};
  const room=rooms.create(hostSocket,{name:'host',size:6});
  rooms.ready(room,room.members[0],true);rooms.start(room,room.members[0],true);
  room.spectators=peers.map(ws=>({ws}));
  const start=clients.map(ws=>ws._socket.bytesRead);
  const received=clients.map(ws=>once(ws,'message'));
  rooms.snapshot(room,{periodic:true});
  const [plain,compressed]=await Promise.all(received);
  assert.deepEqual(plain[0],compressed[0]);
  const bytes=clients.map((ws,i)=>ws._socket.bytesRead-start[i]);
  assert.ok(bytes[1]<bytes[0]*.6);
  for(const ws of clients){
   const response=once(ws,'message');
   ws.send(JSON.stringify({type:'ping',id:123456}));
   assert.deepEqual(JSON.parse((await response)[0]),{type:'pong',id:123456});
  }
 }finally{for(const ws of clients)ws.terminate();app.close();}
});
