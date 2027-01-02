// Use the same real engine samples as V0.9.62. Model exact envelope sizes
// and message counts after individually authenticated packet grouping.
// Does not connect to Supabase, measure RTT, or estimate billable deliveries.
import {relayBench} from './relay62-bench.mjs';
import {createRelayBatch} from './cloud-relay.mjs';
import {ARENA_MAPS} from './zodiac-engine.mjs';
import assert from 'node:assert/strict';
const id=i=>'00000000-0000-0000-0000-'+String(i).padStart(12,'0');
const packet=(i,n,bytes)=>({kind:'packet',id:id(i),from:'host',n,iv:'A'.repeat(16),body:'A'.repeat(4*Math.ceil((bytes+16)/3))});
function wireBytes(payload,ref){
 return Buffer.byteLength(JSON.stringify({topic:'realtime:bw1-ABCDEF',event:'broadcast',payload:{type:'broadcast',event:'link',payload},ref:String(ref)}));
}
const metric=()=>({messages:0,bytes:0,packets:0});
function emit(out,x,ref){out.messages++;out.bytes+=wireBytes(x,ref);out.packets+=x.packets?.length??1;}
function group(packets,metric,seq,{priority=false,slow=false}={}){
 if(priority){for(const p of packets)emit(metric,p,seq);return;}
 let timeout;
 const b=createRelayBatch(packets.length,x=>emit(metric,x,seq),{setTimer(fn){timeout=fn;return 1;},clearTimer(){timeout=null;}});
 if(slow){
  for(const p of packets.slice(0,-1))b.add(p);
  timeout?.();b.add(packets.at(-1));
 }else packets.forEach(p=>b.add(p));
 b.flush();
}
const maps=[];
for(const map of ARENA_MAPS){
 const before=metric(),normal=metric(),mixed=metric();
 const r=await relayBench(map,12000,({seq,packedBytes})=>{
  const packets=Array.from({length:11},(_,i)=>packet(i,seq,packedBytes));
  for(const p of packets)emit(before,p,seq);
  group(packets,normal,seq);
  group(packets,mixed,seq,{priority:seq%5===0,slow:seq%4===0});
 });
 assert.equal(before.packets,normal.packets);assert.equal(before.packets,mixed.packets);
 maps.push({map,frames:r.frames,old:before,normal,mixed,normalReductionPct:100*(1-normal.messages/before.messages),mixedReductionPct:100*(1-mixed.messages/before.messages)});
}
function sum(key){return maps.reduce((a,x)=>({messages:a.messages+x[key].messages,bytes:a.bytes+x[key].bytes,packets:a.packets+x[key].packets}),metric());}
const before=sum('old'),normal=sum('normal'),mixed=sum('mixed');
console.log(JSON.stringify({simulated:true,scope:'host outbound Realtime state messages only; 11 relay guests, 9 maps x 12 seconds, 96ms samples; mixed: every fifth frame priority bypass, every fourth frame a late guest',before,normal,mixed,normalReductionPct:100*(1-normal.messages/before.messages),mixedReductionPct:100*(1-mixed.messages/before.messages),maps},null,2));
