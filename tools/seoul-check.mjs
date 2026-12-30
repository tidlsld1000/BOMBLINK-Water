import {randomBytes} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import WebSocket from '../vendor/ws/wrapper.mjs';
import {seoulSignals} from '../public/seoul-signals.mjs';
import {summarizeRTT} from './measure-rtt.mjs';
const matchId=randomBytes(16).toString('hex');
const room={phase:'playing',matchId,members:[{id:0},{id:6}]};
let failure='',ready=new Set(),received=0,start=0;
const samples=[];
class Socket extends WebSocket{
 constructor(url){super(url,{handshakeTimeout:10000});this.on('error',e=>failure=e.code||'WebSocket error')}
}
function client(id){
 return seoulSignals({Socket,notify:label=>{
  if(label==='ON')ready.add(id);
  if(label==='OFF'&&ready.has(id))failure||='channel lost';
  if(id===6&&label.startsWith('ON ')&&start){
   samples.push(performance.now()-start);start=0;received++;
  }
 }})
}
async function until(ok,ms){
 const end=performance.now()+ms;
 while(!ok()){
  if(failure||performance.now()>end)throw Error(failure||'Realtime timeout');
  await wait(10);
 }
}
const a=client(0),b=client(6);
try{
 console.log('BOMBLINK | Supabase Seoul | two clients | A -> B, not game RTT');
 a.sync(room,0);b.sync(room,6);
 await until(()=>ready.size===2,14000);
 for(let i=1;i<=30;i++){
  start=performance.now();a.stride();await until(()=>received===i,3000);
  if(i<30)await wait(500);
 }
 console.log('PASS: both clients joined and 30 signals arrived');
}catch(e){console.error('INCOMPLETE:',e.message);process.exitCode=1}
finally{
 a.close();b.close();
 const {below50Ms,...data}=summarizeRTT(samples,30);
 console.table([data]);
}
