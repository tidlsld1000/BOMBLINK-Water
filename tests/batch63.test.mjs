import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {createRelayBatch,selectRelayBatchPacket,RELAY_BATCH_MAX_BYTES,RELAY_BATCH_MAX_PACKETS,RELAY_BATCH_WAIT_MS,relayChannel} from '../cloud-relay.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {ZodiacGame} from '../zodiac-engine.mjs';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
const id=i=>'00000000-0000-0000-0000-'+String(i).padStart(12,'0');
const packet=(i,n=1,length=1000)=>({kind:'packet',id:id(i),from:'host',n,iv:'A'.repeat(16),body:'A'.repeat(length)});
async function until(fn){for(let i=0;i<500;i++){if(fn())return;await wait(10);}assert.fail('timeout');}
function fakeClock(){let fn;return {setTimer(f,ms){assert.equal(ms,RELAY_BATCH_WAIT_MS);fn=f;return 1;},clearTimer(){fn=null;},fire(){fn?.();}};}

test('11 healthy relay recipients share a single bounded envelope without altering packet fields',()=>{
 const sent=[],clock=fakeClock(),batch=createRelayBatch(11,x=>sent.push(x),clock);
 for(let i=0;i<10;i++)batch.add(packet(i));
 assert.equal(sent.length,0);assert.ok(batch.pendingBytes(id(0))>0);
 batch.add(packet(10));assert.equal(sent.length,1);
 assert.equal(sent[0].packets.length,11);assert.equal(batch.pendingBytes(id(0)),0);
 for(let i=0;i<11;i++)assert.deepEqual(selectRelayBatchPacket(sent[0],id(i)),packet(i));
});
test('split by size and count, oversized packet standalone, no loss or duplicate',()=>{
 const sent=[],b=createRelayBatch(25,x=>sent.push(x),fakeClock());
 const all=Array.from({length:25},(_,i)=>packet(i,1,i===3?RELAY_BATCH_MAX_BYTES:12000));
 all.forEach(x=>b.add(x));
 const flattened=sent.flatMap(x=>x.kind==='packets'?x.packets:[x]);
 assert.deepEqual(flattened,all);
 for(const x of sent)if(x.kind==='packets'){
  assert.ok(JSON.stringify(x).length<=RELAY_BATCH_MAX_BYTES);
  assert.ok(x.packets.length<=RELAY_BATCH_MAX_PACKETS);
 }
 const count=[],c=createRelayBatch(25,x=>count.push(x),fakeClock());
 for(let i=0;i<25;i++)c.add(packet(i,1,10));
 assert.deepEqual(count.map(x=>x.packets?.length??1),[12,12,1]);
});
test('slow recipient does not hold ready ones; collection timeout sends partial group, late packet alone',()=>{
 const sent=[],clock=fakeClock(),b=createRelayBatch(3,x=>sent.push(x),clock);
 b.add(packet(1));b.add(packet(2));clock.fire();
 assert.equal(sent.length,1);assert.equal(sent[0].packets.length,2);
 b.add(packet(3));assert.deepEqual(sent[1],packet(3));b.flush();assert.equal(sent.length,2);
});
test('receiver ignores malformed, duplicate, guest-originated, nested and oversized batch entries',()=>{
 const ok={kind:'packets',packets:[packet(1),packet(2)]};
 assert.equal(selectRelayBatchPacket(ok,id(4)),null);
 for(const bad of [[packet(1),packet(1)], [packet(1),{...packet(2),from:'guest'}],[packet(1),ok],[packet(1),packet(2,1,RELAY_BATCH_MAX_BYTES)]]){
  assert.equal(selectRelayBatchPacket({kind:'packets',packets:bad},id(1)),null);
 }
});
test('only normal periodic relay frames qualify; direct, priority pickup, final and hidden host bypass',()=>{
 const rooms=new Rooms(),g=new ZodiacGame({map:'aqua',teamSize:6});g.start();
 const messages=[],emit=()=>{},ws=(relay,bundle)=>({readyState:1,bufferedAmount:0,fastPlay:true,sharedTables:true,relay,bundle,emitRelayBatch:emit,send(data,opt){messages.push({ws:this,opt,data:JSON.parse(data)});}});
 const links=[ws(true,true),ws(true,true),ws(true,false),ws(false,true)],room={matchId:'r',game:g,members:links.map(ws=>({ws})),spectators:[]};
 rooms.snapshot(room,{periodic:true,now:0});
 assert.ok(messages[0].opt.batch);assert.equal(messages[0].opt.batch,messages[1].opt.batch);assert.equal(messages[2].opt,undefined);assert.equal(messages[3].opt,undefined);
 messages.length=0;rooms.snapshot(room,{periodic:true,pickedUp:true,now:100});
 assert.equal(messages.length,4);assert.ok(messages.every(x=>!x.opt));
 messages.length=0;rooms.snapshot(room,{now:200});assert.ok(messages.every(x=>!x.opt));
 const prior=globalThis.document;
 try{globalThis.document={hidden:true};messages.length=0;rooms.snapshot(room,{periodic:true,now:300});assert.equal(messages.length,4);assert.ok(messages.every(x=>!x.opt));}
 finally{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;}
});
test('a newer private packet flushes earlier queued state first, preserving encrypted per-link order',async t=>{
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const sent=[],got=[],bus={broadcast:x=>sent.push(x)};
 const a=relayChannel({bus,id:id(1),key,host:true,bundle:true,onData(){},onDrop(){}});
 const b=relayChannel({bus,id:id(1),key,host:false,bundle:true,onData:x=>got.push(x),onDrop(){}});
 t.after(()=>{a.dispose();b.dispose()});
 const group=createRelayBatch(3,x=>sent.push(x),fakeClock());
 a.send('{"type":"state","state":{"elapsed":1}}',{batch:group});
 await until(()=>group.pendingBytes(id(1))>0);
 assert.equal(sent.length,0);assert.ok(a.bufferedAmount>0);
 a.send('{"type":"launch","id":7}');
 await until(()=>sent.length===2);
 assert.deepEqual(sent.map(x=>x.n),[1,2]);
 sent.forEach(x=>b.receive(x));await until(()=>got.length===2);
 assert.deepEqual(got,['{"type":"state","state":{"elapsed":1}}','{"type":"launch","id":7}']);
});
test('12 encrypted local clients receive identical states after grouping; missing group repaired by next full state',async t=>{
 const wire=[];let drop=false;let dropped=0;
 class HostBus extends TabBus{
  broadcast(m){wire.push(m);if(drop&&m.kind==='packets'){dropped++;return;}super.broadcast(m);}
 }
 const clients=Array.from({length:12},(_,i)=>new CloudSocket(i===0?HostBus:TabBus,null));
 for(const c of clients){
  c.post=(type,data={})=>c.send(JSON.stringify({type,...data}));
  c.onmessage=e=>{const m=JSON.parse(e.data);c[m.type+'Msg']=m;};
  t.after(()=>c.close());
 }
 const a=clients[0];await until(()=>clients.every(c=>c.readyState===1));
 a.post('create',{name:'host',size:6,map:'aqua'});await until(()=>a.welcomeMsg);
 for(let i=1;i<12;i++){clients[i].post('join',{code:a.welcomeMsg.code,name:'guest'+i});await until(()=>clients[i].welcomeMsg);}
 const room=a.host.room;for(const m of room.members)a.rooms.ready(room,m,true);
 a.rooms.start(room,room.members[0],false);clearInterval(a.tick);
 await until(()=>clients.every(c=>c.stateMsg?.state.state==='countdown'));
 await until(()=>room.members.every(m=>!m.ws.bufferedAmount));
 assert.ok(room.members.slice(1).every(m=>m.ws.bundle));
 const g=room.game;g.state='running';g.countdown=0;g.elapsed=1;
 const start=performance.now()+1000;wire.length=0;
 a.rooms.snapshot(room,{periodic:true,now:start});
 await until(()=>clients.every(c=>c.stateMsg.state.elapsed===1));
 assert.ok(wire.some(x=>x.kind==='packets'));
 assert.ok(wire.filter(x=>x.kind==='packets'||x.kind==='packet').length<11);
 assert.ok(!JSON.stringify(wire).includes('"elapsed"'));
 await until(()=>room.members.every(m=>!m.ws.bufferedAmount));
 drop=true;g.elapsed=2;a.rooms.snapshot(room,{periodic:true,now:start+1000});
 await until(()=>dropped>0);await until(()=>room.members.every(m=>!m.ws.bufferedAmount));
 drop=false;g.elapsed=3;a.rooms.snapshot(room,{periodic:true,now:start+2000});
 await until(()=>clients.every(c=>c.stateMsg.state.elapsed===3));
 for(const c of clients)assert.deepEqual(c.stateMsg,a.stateMsg);
});
