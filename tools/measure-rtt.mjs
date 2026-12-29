// Measures real end-to-end app WebSocket ping/pong, not ICMP or visual delay.
// Usage: node tools/measure-rtt.mjs https://bomblink-water.onrender.com [samples]
import WebSocket from '../vendor/ws/wrapper.mjs';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

export function summarizeRTT(samples,expected){
 const sorted=[...samples].sort((a,b)=>a-b);
 const round=x=>Math.round(x*100)/100;
 const percentile=p=>sorted.length?round(sorted[Math.ceil(p*sorted.length)-1]):null;
 return {expected,received:sorted.length,missing:expected-sorted.length,
  p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:percentile(1),
  below50Ms:sorted.length===expected&&expected>=20&&sorted[Math.ceil(.95*sorted.length)-1]<50};
}
export async function measureRTT(base,samples=30,{intervalMs=1000,timeoutMs=12000,onSample=()=>{}}={}){
 if(!Number.isInteger(samples)||samples<20||samples>300)throw Error('Sample count must be 20–300.');
 const url=new URL(base);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Use a plain HTTP(S) server address.');
 const origin=url.origin;
 const socketURL=new URL('/socket',origin);socketURL.protocol=url.protocol==='https:'?'wss:':'ws:';
 const ws=new WebSocket(socketURL,{origin,handshakeTimeout:25000});
 const start=performance.now();
 const results=[];let connectMs=null, failure=null;
 try{
  await new Promise((resolve,reject)=>{
   ws.once('open',resolve);ws.once('error',reject);ws.once('close',()=>reject(Error('Socket closed before open')));
  });
  connectMs=Math.round((performance.now()-start)*100)/100;
  for(let id=1;id<=samples;id++){
   const elapsed=await new Promise((resolve,reject)=>{
    let started;
    const cleanup=()=>{clearTimeout(timer);ws.off('message',onMessage);ws.off('close',onClose);ws.off('error',onError);};
    const finish=(error,value)=>{cleanup();error?reject(error):resolve(value);};
    const onClose=()=>finish(Error('Socket closed'));
    const onError=e=>finish(e);
    const onMessage=raw=>{try{const m=JSON.parse(raw.toString());if(m.type==='pong'&&m.id===id)finish(null,performance.now()-started);}catch{}};
    const timer=setTimeout(()=>finish(Error('Ping timed out')),timeoutMs);
    ws.on('message',onMessage);ws.once('close',onClose);ws.once('error',onError);
    started=performance.now();
    ws.send(JSON.stringify({type:'ping',id}),{compress:false},err=>{if(err)finish(err);});
   });
   results.push(elapsed);onSample(id,elapsed);
   if(id<samples)await delay(intervalMs);
  }
 }catch(e){failure=e.message;}
 finally{ws.terminate();}
 return {origin,connectMs,...summarizeRTT(results,samples),failure,samplesMs:results.map(x=>Math.round(x*100)/100)};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const base=process.argv[2]||'https://bomblink-water.onrender.com',samples=Number(process.argv[3]||30);
 try{
  const report=await measureRTT(base,samples,{onSample:(id,ms)=>console.log('ping '+id+': '+ms.toFixed(2)+' ms')});
  console.log(JSON.stringify(report,null,2));
  if(!report.below50Ms)process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
