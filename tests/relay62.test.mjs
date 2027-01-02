import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {encodeRelayState,decodeRelayState,createRelayStateCache,relayChannel,relayCompressionAvailable,RELAY_STATE_LIMIT} from '../cloud-relay.mjs';

const frame=(elapsed=10)=>JSON.stringify({type:'state',matchId:'fixture',state:{elapsed,players:Array.from({length:12},(_,id)=>({id,hp:700,ammo:0,charged:false,motion:{start:elapsed,x:id,y:8},effect:'물방울'})),water:Array.from({length:300},(_,i)=>[i%24,Math.floor(i/24),18.12345,14.56789,1,2])}});
const bytes=s=>new TextEncoder().encode(s);
async function until(fn){for(let i=0;i<300;i++){if(fn())return;await wait(10);}assert.fail('timeout');}

test('large state compresses losslessly without changing float precision or Korean text',async()=>{
 assert.ok(relayCompressionAvailable());
 const raw=frame(),packed=await encodeRelayState(raw);
 assert.equal(packed[0],1);assert.ok(packed.length<bytes(raw).length*.6);
 assert.equal(await decodeRelayState(packed,true),raw);
 await assert.rejects(decodeRelayState(packed,false),/Unnegotiated/);
});
test('disabled compression, short states, ping, private admission, inheritance and close are original bytes',async()=>{
 for(const raw of [frame(),'',JSON.stringify({type:'state',state:{}}),...['ping','welcome','inherit','lobby','motion','launch'].map(type=>JSON.stringify({type,data:'secret'.repeat(1000)}))]){
  const direct=await encodeRelayState(raw,false);assert.deepEqual(direct,bytes(raw));
  if(raw!==frame())assert.deepEqual(await encodeRelayState(raw),bytes(raw));
 }
});
test('unavailable native API falls back to plain bytes',async()=>{
 const prior=globalThis.CompressionStream;
 try{globalThis.CompressionStream=undefined;assert.equal(relayCompressionAvailable(),false);assert.deepEqual(await encodeRelayState(frame()),bytes(frame()));}
 finally{globalThis.CompressionStream=prior;}
});
test('compressed state reader rejects corrupt, oversized and non-state data',async()=>{
 await assert.rejects(decodeRelayState(Uint8Array.of(1,2,3,4),true));
 async function force(raw){
  const data=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return Uint8Array.of(1,...data);
 }
 await assert.rejects(decodeRelayState(await force('{"type":"state","x":"'+ 'a'.repeat(RELAY_STATE_LIMIT)+'"}'),true),/Oversize/);
 await assert.rejects(decodeRelayState(await force('{"type":"welcome","token":"abc"}'),true),/Invalid compressed/);
});
test('eleven recipients share one compression operation; cache stays bounded and private data is not cached',async()=>{
 let calls=0;
 const cache=createRelayStateCache(async raw=>{calls++;return encodeRelayState(raw);});
 const raw=frame(),all=await Promise.all(Array.from({length:11},()=>cache(raw)));
 assert.equal(calls,1);assert.ok(all.every(v=>v===all[0]));
 const secret=JSON.stringify({type:'welcome',token:'x'.repeat(3000)});
 assert.deepEqual(await cache(secret),bytes(secret));assert.equal(calls,1);
 for(let i=0;i<4;i++)await cache(frame(i));
 await cache(raw);assert.equal(calls,6);
});
test('encrypted relay: next independent state survives a dropped snapshot; ping and close retain original semantics',async t=>{
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const hostPackets=[],guestPackets=[],received=[],hostData=[];
 const a=relayChannel({bus:{broadcast:m=>hostPackets.push(m)},id:'room',key,host:true,compression:true,onData:x=>hostData.push(x),onDrop(){}});
 const b=relayChannel({bus:{broadcast:m=>guestPackets.push(m)},id:'room',key,host:false,compression:true,onData:x=>received.push(x),onDrop(){}});
 t.after(()=>{a.dispose();b.dispose()});
 a.send(frame(10));a.send(frame(11));await until(()=>hostPackets.length===2);
 assert.ok(hostPackets[1].body.length<(bytes(frame(11)).length+16)*4/3*.6);
 assert.ok(!JSON.stringify(hostPackets).includes('matchId'));
 b.receive(hostPackets[1]);await until(()=>received.length===1);
 b.receive(hostPackets[0]);assert.deepEqual(received,[frame(11)]);
 b.send('{"type":"ping","id":7}');await until(()=>guestPackets.length===1);a.receive(guestPackets[0]);
 await until(()=>hostData.length===1);assert.equal(hostData[0],'{"type":"ping","id":7}');
 a.close();await until(()=>hostPackets.length===3);b.receive(hostPackets[2]);await until(()=>b.readyState===3);
});
test('unnegotiated peers exchange ordinary encrypted state unchanged',async t=>{
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 let pkt,result;
 const a=relayChannel({bus:{broadcast:m=>pkt=m},id:'old',key,host:true,onData(){},onDrop(){}});
 const b=relayChannel({bus:{broadcast(){}},id:'old',key,host:false,onData:x=>result=x,onDrop(){}});
 t.after(()=>{a.dispose();b.dispose()});
 a.send(frame());await until(()=>pkt);assert.equal(pkt.body.length,4*Math.ceil((bytes(frame()).length+16)/3));
 b.receive(pkt);await until(()=>result);assert.equal(result,frame());
});

import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
for(const supported of [true,false])test('room handshake '+(supported?'negotiates':'falls back from')+' state compression',async t=>{
 class GuestBus extends TabBus{
  broadcast(m){if(!supported&&m.kind==='relayRequest')m={...m,zip:false};super.broadcast(m);}
 }
 const host=new CloudSocket(TabBus,null),guest=new CloudSocket(GuestBus,null);
 for(const c of [host,guest]){
  c.post=(type,data={})=>c.send(JSON.stringify({type,...data}));
  c.onmessage=e=>{const m=JSON.parse(e.data);c[m.type+'Msg']=m;};
  t.after(()=>c.close());
 }
 await until(()=>host.readyState===1&&guest.readyState===1);
 host.post('create',{name:'host',size:6,map:'aqua'});await until(()=>host.welcomeMsg);
 guest.post('join',{code:host.welcomeMsg.code,name:'guest'});await until(()=>guest.welcomeMsg);
 assert.equal([...host.links.values()][0].compression,supported);
 assert.equal([...guest.links.values()][0].compression,supported);
 for(const m of host.host.room.members)host.rooms.ready(host.host.room,m,true);
 host.rooms.start(host.host.room,host.host.room.members[0],true);
 await until(()=>guest.stateMsg?.state.state==='countdown');
 assert.deepEqual(guest.stateMsg.state.players,host.stateMsg.state.players);
});
