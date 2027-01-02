// When ICE cannot establish a data channel, use the room's Realtime bus.
// Use a fresh Web Crypto session for each guest. Never broadcast the player
// name, resume token, inputs, or snapshots as plaintext on a public topic.
const enc=new TextEncoder(),dec=new TextDecoder(),curve={name:'ECDH',namedCurve:'P-256'};
function encode(bytes){
 let str='';
 for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(str);
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
// Negotiate native lossless compression only for host -> guest state frames.
// Control, admission credentials, recovery checkpoints and close messages
// remain on the original encrypted UTF-8 path. No delta/base-frame dependency.
export const RELAY_STATE_LIMIT=256*1024,RELAY_COMPRESS_MIN=1800;
const COMPRESSED=1;
export const relayCompressionAvailable=()=>typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
export async function encodeRelayState(raw,enabled=true){
 const original=enc.encode(raw);
 if(!enabled||!relayCompressionAvailable()||!raw.startsWith('{"type":"state",')||
    original.length<RELAY_COMPRESS_MIN||original.length>RELAY_STATE_LIMIT)return original;
 try{
  const stream=new Blob([original]).stream().pipeThrough(new CompressionStream('deflate'));
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
  // Require meaningful savings to justify the extra decoding operation.
  if(compressed.length+1>original.length*.9)return original;
  const result=new Uint8Array(compressed.length+1);
  result[0]=COMPRESSED;result.set(compressed,1);return result;
 }catch{return original;}
}
// One immutable compressed snapshot can serve every encrypted guest link.
// Bound retained snapshots and never put credentials in this shared cache.
export function createRelayStateCache(encodeState=encodeRelayState){
 const cache=new Map();
 return raw=>{
  if(!raw.startsWith('{"type":"state",')||raw.length<RELAY_COMPRESS_MIN||raw.length>RELAY_STATE_LIMIT)
   return Promise.resolve(enc.encode(raw));
  if(cache.has(raw))return cache.get(raw);
  const task=Promise.resolve().then(()=>encodeState(raw)).catch(()=>enc.encode(raw));
  cache.set(raw,task);while(cache.size>4)cache.delete(cache.keys().next().value);
  return task;
 };
}
const sharedState=createRelayStateCache();
export async function decodeRelayState(bytes,enabled){
 if(bytes[0]!==COMPRESSED)return dec.decode(bytes);
 if(!enabled||!relayCompressionAvailable())throw Error('Unnegotiated state compression');
 const reader=new Blob([bytes.subarray(1)]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 const chunks=[];let total=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;
   if(total>RELAY_STATE_LIMIT)throw Error('Oversize state');
   chunks.push(value);
  }
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 const raw=new Uint8Array(total);let at=0;
 for(const chunk of chunks){raw.set(chunk,at);at+=chunk.byteLength;}
 const data=dec.decode(raw);
 if(!data.startsWith('{"type":"state",'))throw Error('Invalid compressed state');
 return data;
}

// A world snapshot has one independently encrypted packet per guest. Send
// those ciphertexts inside one bounded Realtime broadcast, without sharing
// keys or changing their sequence numbers. A missing/slow link cannot hold
// the other links beyond the small collection window.
export const RELAY_BATCH_MAX_BYTES=48000,RELAY_BATCH_MAX_PACKETS=12,RELAY_BATCH_WAIT_MS=4;
const envelopeOverhead=JSON.stringify({kind:'packets',packets:[]}).length;
export function createRelayBatch(expected,emit,{setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let packets=[],size=envelopeOverhead,arrived=0,closed=false,timer=null;
 const pending=new Map();
 function emitPending(){
  if(!packets.length)return;
  const list=packets;packets=[];size=envelopeOverhead;pending.clear();
  emit(list.length===1?list[0]:{kind:'packets',packets:list});
 }
 function flush(){
  if(closed)return;
  closed=true;if(timer!==null)clearTimer(timer);timer=null;emitPending();
 }
 function add(packet){
  if(closed){emit(packet);return;}
  // Packet fields are all ASCII (UUID, base64, sequence), so chars == bytes.
  const cost=JSON.stringify(packet).length+1;
  if(packets.length>=RELAY_BATCH_MAX_PACKETS||size+cost>RELAY_BATCH_MAX_BYTES)emitPending();
  if(envelopeOverhead+cost>RELAY_BATCH_MAX_BYTES)emit(packet);
  else {packets.push(packet);size+=cost;pending.set(packet.id,cost);}
  if(++arrived>=expected)flush();
  else if(timer===null)timer=setTimer(flush,RELAY_BATCH_WAIT_MS);
 }
 return {add,flush,pendingBytes:id=>pending.get(id)??0};
}
// Select only this connection's authenticated packet. Never forward nested
// bundles or guest-originated entries to a host's input processing.
export function selectRelayBatchPacket(message,id){
 const list=message?.packets;
 if(message?.kind!=='packets'||!Array.isArray(list)||list.length<2||list.length>RELAY_BATCH_MAX_PACKETS)return null;
 let selected=null,total=envelopeOverhead;
 const seen=new Set();
 for(const p of list){
  if(p?.kind!=='packet'||p.from!=='host'||typeof p.id!=='string'||!/^[a-f0-9-]{36}$/.test(p.id)||
     seen.has(p.id)||!Number.isSafeInteger(p.n)||p.n<1||typeof p.iv!=='string'||p.iv.length!==16||
     typeof p.body!=='string'||p.body.length>RELAY_BATCH_MAX_BYTES)return null;
  seen.add(p.id);total+=JSON.stringify({kind:p.kind,id:p.id,from:p.from,n:p.n,iv:p.iv,body:p.body}).length+1;
  if(total>RELAY_BATCH_MAX_BYTES)return null;
  if(p.id===id)selected=p;
 }
 return selected;
}

export async function relayIdentity(){
 const keys=await crypto.subtle.generateKey(curve,false,['deriveKey']);
 const pub=encode(new Uint8Array(await crypto.subtle.exportKey('raw',keys.publicKey)));
 return {pub,async connect(peer){
  if(typeof peer!=='string'||peer.length!==88)throw Error('Invalid relay identity');
  const other=await crypto.subtle.importKey('raw',decode(peer),curve,false,[]);
  return crypto.subtle.deriveKey({name:'ECDH',public:other},keys.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }};
}
export function relayChannel({bus,id,key,host,compression=false,bundle=false,onData,onDrop}){
 let open=true,sent=0,received=0,out=Promise.resolve(),inbox=Promise.resolve(),queued=0,last=performance.now(),pendingBatch=null;
 const side=host?'host':'guest';
 const cipher=(iv,from,n)=>({name:'AES-GCM',iv,additionalData:enc.encode(id+'|'+from+'|'+n)});
 const watchdog=setInterval(()=>{if(performance.now()-last>15500)drop()},3000);
 function drop(){
  if(!open)return;
  open=false;pendingBatch?.flush();pendingBatch=null;clearInterval(watchdog);onDrop();
 }
 function send(data,{batch=null}={}){
  if(!open)return;
  const n=++sent;queued+=data.length;
  const payload=host&&compression?sharedState(data):Promise.resolve(enc.encode(data));
  out=out.then(async()=>{
   if(!open)return;
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const raw=await crypto.subtle.encrypt(cipher(iv,side,n),key,await payload);
   if(!open)return;
   // Flush earlier periodic work before this link's newer priority packet.
   // This preserves per-link wire ordering and never delays the priority send.
   const group=host&&bundle?batch:null;
   if(pendingBatch&&pendingBatch!==group)pendingBatch.flush();
   pendingBatch=group;
   const packet={kind:'packet',id,from:side,n,iv:encode(iv),body:encode(new Uint8Array(raw))};
   if(group)group.add(packet);else bus.broadcast(packet);
  }).catch(drop).finally(()=>{queued-=data.length});
 }
 function receive(m){
  if(!open||m.id!==id||m.from!==(host?'guest':'host')||!Number.isSafeInteger(m.n)||m.n<=received||
    typeof m.iv!=='string'||m.iv.length!==16||typeof m.body!=='string'||m.body.length>(host?11000:350000))return;
  inbox=inbox.then(async()=>{
   if(!open||m.n<=received)return;
   let bytes;
   try{bytes=await crypto.subtle.decrypt(cipher(decode(m.iv),m.from,m.n),key,decode(m.body))}catch{return}
   if(!open)return;
   if(bytes.byteLength===0){received=m.n;last=performance.now();drop();return}
   let data;
   try{data=await decodeRelayState(new Uint8Array(bytes),!host&&compression)}catch{return}
   if(!open)return;
   received=m.n;last=performance.now();onData(data);
  }).catch(drop);
 }
 return {
  relay:true,bundle,emitRelayBatch:host&&bundle?packet=>bus.broadcast(packet):null,send,receive,close(){send('');out.finally(drop)},
  dispose(){open=false;pendingBatch?.flush();pendingBatch=null;clearInterval(watchdog)},
  get readyState(){return open?1:3},
  get bufferedAmount(){return queued+(pendingBatch?.pendingBytes(id)??0)+(bus.ws?.bufferedAmount??0)}
 };
}
