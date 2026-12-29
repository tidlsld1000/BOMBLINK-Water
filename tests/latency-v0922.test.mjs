import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import WebSocket from '../vendor/ws/wrapper.mjs';
import {createServer} from '../server/index.mjs';
import {Rooms} from '../server/rooms.mjs';
import {measureRTT,summarizeRTT} from '../tools/measure-rtt.mjs';

test('periodic snapshots are not queued behind even a small backlog; fresh frames and final state still arrive',()=>{
 const peer=()=>({readyState:1,bufferedAmount:0,out:[],send(s,options){this.out.push({packet:JSON.parse(s),options});}});
 const rooms=new Rooms(),player=peer(),viewer=peer(),room=rooms.create(player,{name:'test',size:6});
 rooms.ready(room,room.members[0],true);rooms.start(room,room.members[0],true);
 rooms.spectate(viewer,{code:room.code,name:'viewer'});
 player.out.length=viewer.out.length=0;
 player.bufferedAmount=1;
 for(let i=0;i<15;i++)rooms.snapshot(room,{periodic:true});
 assert.equal(player.out.length,0);assert.equal(viewer.out.length,15);
 player.bufferedAmount=0;rooms.snapshot(room,{periodic:true});assert.equal(player.out.length,1);
 assert.deepEqual(player.out[0].packet,viewer.out.at(-1).packet);
 player.bufferedAmount=8192;viewer.bufferedAmount=8192;
 room.game.state='ended';rooms.snapshot(room);
 for(const ws of [player,viewer])assert.equal(ws.out.at(-1).packet.state.state,'ended');
});

test('RTT reports all samples, never passes if missing or p95 is 50 ms or above',()=>{
 assert.equal(summarizeRTT(Array(20).fill(49.9),20).below50Ms,true);
 assert.equal(summarizeRTT([...Array(18).fill(10),50,100],20).below50Ms,false);
 assert.equal(summarizeRTT(Array(19).fill(1),20).below50Ms,false);
 assert.equal(summarizeRTT(Array(2).fill(1),2).below50Ms,false);
 assert.equal(summarizeRTT([],30).p95Ms,null);
});
test('standalone RTT diagnostic receives all 20 actual application pongs', {timeout:7000}, async()=>{
 const app=createServer();try{
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const report=await measureRTT('http://127.0.0.1:'+app.server.address().port,20,{intervalMs:10,timeoutMs:1000});
  assert.equal(report.failure,null);assert.equal(report.received,20);assert.equal(report.missing,0);
  assert.equal(report.samplesMs.length,20);console.log('LOOPBACK PROBE '+JSON.stringify(report));
 }finally{app.close();}
});

test('12 real sockets: 6v6 active movement, 240 matched pongs and every peer receives world snapshots', {timeout:15000}, async()=>{
 const app=createServer(),clients=[];
 try{
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
  const origin='http://127.0.0.1:'+app.server.address().port;
  const host=origin.replace('http','ws')+'/socket';
  const samples=[];
  for(let i=0;i<12;i++){
   const ws=new WebSocket(host,{origin,perMessageDeflate:true});
   const c={ws,inbox:[],states:0,motions:0,errors:[],pending:new Map()};
   clients.push(c);
   ws.on('message',raw=>{
    const m=JSON.parse(raw.toString());
    if(m.type==='state'){c.states++;return;}
    if(m.type==='motion'){c.motions++;return;}
    if(m.type==='pong'){
     const t=c.pending.get(m.id);
     if(t!==undefined){c.pending.delete(m.id);samples.push(performance.now()-t);}
     return;
    }
    if(m.type==='error')c.errors.push(m.message);
    if(m.type==='welcome')c.inbox.push(m);
   });
   await once(ws,'open');
   ws.send(JSON.stringify(i===0?{type:'create',name:'P0',size:6,team:0}:{type:'join',code:clients[0].inbox[0].code,name:'P'+i,team:i<6?0:1}));
   for(let n=0;n<200&&!c.inbox.length;n++)await delay(5);
   assert.equal(c.inbox.length,1,JSON.stringify(c.errors));
  }
  const room=app.rooms.rooms.get(clients[0].inbox[0].code);
  assert.equal(room.members.length,12);
  for(const c of clients)c.ws.send(JSON.stringify({type:'ready',value:true}));
  for(let n=0;n<200&&!room.members.every(m=>m.ready);n++)await delay(5);
  assert.ok(room.members.every(m=>m.ready));
  clients[0].ws.send(JSON.stringify({type:'start'}));
  for(let n=0;n<500&&room.game?.state!=='running';n++)await delay(10);
  assert.equal(room.game?.state,'running');
  const startStates=clients.map(c=>c.states);
  for(let id=1;id<=20;id++){
   for(let i=0;i<clients.length;i++){
    const c=clients[i];
    c.ws.send(JSON.stringify({type:'input',dir:(i+id)%4}));
    if(id%5===0)c.ws.send(JSON.stringify({type:'throw',power:.7}));
    c.pending.set(id,performance.now());
    c.ws.send(JSON.stringify({type:'ping',id}),{compress:false});
   }
   await delay(75);
  }
  for(let n=0;n<100&&samples.length<240;n++)await delay(10);
  assert.equal(samples.length,240);
  assert.ok(clients.every((c,i)=>c.states>startStates[i]+5&&c.pending.size===0&&c.errors.length===0));
  console.log('6V6 LOOPBACK '+JSON.stringify({...summarizeRTT(samples,240),players:12,frames:clients.map((c,i)=>c.states-startStates[i]),motions:clients.reduce((total,c)=>total+c.motions,0)}));
 }finally{for(const c of clients)c.ws.terminate();app.close();}
});
