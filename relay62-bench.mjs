// Offline model: real 6v6 game state snapshots and exact encrypted/base64
// message lengths. No server calls, device FPS or Internet latency measurement.
import {Rooms} from './cloud-rooms.mjs';
import {ZodiacGame,ARENA_MAPS,canPlayerStep} from './zodiac-engine.mjs';
import {encodeRelayState,decodeRelayState} from './cloud-relay.mjs';
import assert from 'node:assert/strict';
const enc=new TextEncoder();
const percentile=(values,q)=>{const s=values.slice().sort((a,b)=>a-b);return s[Math.ceil(s.length*q)-1];};
function wireBytes(rawBytes,seq){
 const frame={topic:'realtime:bw1-ABCDEF',event:'broadcast',payload:{type:'broadcast',event:'link',payload:{
  kind:'packet',id:'00000000-0000-0000-0000-000000000000',from:'host',n:seq,iv:'A'.repeat(16),body:'A'.repeat(4*Math.ceil((rawBytes+16)/3))
 }},ref:String(seq)};
 return Buffer.byteLength(JSON.stringify(frame));
}
export async function relayBench(map,duration=12000,onFrame=null){
 const g=new ZodiacGame({map,teamSize:6,random:()=>.34});
 g.start();g.supplies=[];g.nextSupply=[100,100];g.nextLightning=100;g.nextMonster=100;
 let raw,oldBytes=0,newBytes=0,frames=0,compressedFrames=0,shots=0,maxWater=0;
 const comp=[],decomp=[];
 const ws={readyState:1,bufferedAmount:0,fastPlay:true,volleyTables:true,sharedTables:true,relay:true,send(s){if(s.startsWith('{"type":"state",'))raw=s;}};
 const members=g.players.map(p=>({id:p.id,dir:p.team?3:1,lastInput:Date.now(),ws:p.id===0?ws:null}));
 const room={code:'bench',game:g,phase:'playing',matchId:'fixture',members,spectators:[],bots:[]};
 const rooms=new Rooms();rooms.rooms.set(room.code,room);
 for(let ms=0;ms<=duration;ms+=8){
  if(ms%1000===400)for(const p of g.players)if(p.hp>0){
   p.ammo=1;p.charged=p.id%2===0;p.fistUntil=g.elapsed+2;p.fistStacks=p.id%3;
   if(g.throwBall(p.id,.7,p.id+ms+1))shots++;
  }
  for(const m of members){
   const p=g.players[m.id];
   if(!canPlayerStep(map,p.team,p.x,p.y,p.x+(m.dir===1?1:-1),p.y,g.elapsed))m.dir=(m.dir+2)%4;
   m.lastInput=Date.now();
  }
  rooms.tick(.008);
  if(room.phase!=='playing')break;
  if(ms%96!==0)continue;
  rooms.snapshot(room);assert.ok(raw);
  const start=performance.now(),packed=await encodeRelayState(raw),middle=performance.now();
  assert.equal(await decodeRelayState(packed,true),raw);
  comp.push(middle-start);decomp.push(performance.now()-middle);
  const seq=++frames;
  if(packed[0]===1)compressedFrames++;
  onFrame?.({seq,packedBytes:packed.byteLength,rawBytes:enc.encode(raw).byteLength});
  oldBytes+=wireBytes(enc.encode(raw).byteLength,seq)*11;
  newBytes+=wireBytes(packed.byteLength,seq)*11;
  maxWater=Math.max(maxWater,g.water.size);
 }
 return {map,frames,compressedFrames,shots,maxWater,oldBytes,newBytes,savingPct:100*(1-newBytes/oldBytes),encodeP95Ms:percentile(comp,.95),decodeP95Ms:percentile(decomp,.95)};
}
if(process.argv[1]?.endsWith('relay62-bench.mjs')){
 const results=[];
 for(const map of ARENA_MAPS)results.push(await relayBench(map));
 const oldBytes=results.reduce((s,x)=>s+x.oldBytes,0),newBytes=results.reduce((s,x)=>s+x.newBytes,0);
 console.log(JSON.stringify({simulated:true,scope:'host outbound state only, 11 relay guests, 96ms samples, 12 seconds per map; JSON encrypted/base64 packet model',oldBytes,newBytes,savingPct:100*(1-newBytes/oldBytes),results},null,2));
}
