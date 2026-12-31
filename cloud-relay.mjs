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
export async function relayIdentity(){
 const keys=await crypto.subtle.generateKey(curve,false,['deriveKey']);
 const pub=encode(new Uint8Array(await crypto.subtle.exportKey('raw',keys.publicKey)));
 return {pub,async connect(peer){
  if(typeof peer!=='string'||peer.length!==88)throw Error('Invalid relay identity');
  const other=await crypto.subtle.importKey('raw',decode(peer),curve,false,[]);
  return crypto.subtle.deriveKey({name:'ECDH',public:other},keys.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }};
}
export function relayChannel({bus,id,key,host,onData,onDrop}){
 let open=true,sent=0,received=0,out=Promise.resolve(),inbox=Promise.resolve(),queued=0,last=performance.now();
 const side=host?'host':'guest';
 const cipher=(iv,from,n)=>({name:'AES-GCM',iv,additionalData:enc.encode(id+'|'+from+'|'+n)});
 const watchdog=setInterval(()=>{if(performance.now()-last>15500)drop()},3000);
 function drop(){
  if(!open)return;
  open=false;clearInterval(watchdog);onDrop();
 }
 function send(data){
  if(!open)return;
  const n=++sent;queued+=data.length;
  out=out.then(async()=>{
   if(!open)return;
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const raw=await crypto.subtle.encrypt(cipher(iv,side,n),key,enc.encode(data));
   if(open)bus.broadcast({kind:'packet',id,from:side,n,iv:encode(iv),body:encode(new Uint8Array(raw))});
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
   received=m.n;last=performance.now();
   if(bytes.byteLength===0){drop();return}
   onData(dec.decode(bytes));
  }).catch(drop);
 }
 return {
  relay:true,send,receive,close(){send('');out.finally(drop)},
  dispose(){open=false;clearInterval(watchdog)},
  get readyState(){return open?1:3},
  get bufferedAmount(){return queued+(bus.ws?.bufferedAmount??0)}
 };
}
