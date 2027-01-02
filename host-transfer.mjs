import {ZodiacGame} from './zodiac-engine.mjs?v=0969';
import {scoreValue} from './match-results.mjs?v=0929';

// members retains arrival order through team changes and reconnections.
export function successor(room){
 let best=null;
 for(const m of room.members){
  if(m.id===room.host||m.ws?.readyState!==1||m.role==='spectator')continue;
  if(!best||(m.previousScore??-1)>(best.previousScore??-1))best=m;
 }
 return best;
}
export function finishScores(room){
 for(const m of room.members)m.previousScore=scoreValue(room.game.players[m.id]?.damageDealt);
}
// Only transfer verifiers for other members, never their resume credentials.
export async function verifier(value){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function checkpoint(room,next,recovery=false){
 const {members,spectators,game,resultsSeen,resultsDeadline,bots,host,...meta}=room;
 const active=members.filter(m=>recovery||m.id!==host);
 const now=Date.now();
 // Freeze the entire wire state before yielding to asynchronous hashing.
 const state=JSON.parse(JSON.stringify({
  ...meta,waiting:active.filter(m=>m.id!==host&&m!==next&&m.ws?.readyState===1).map(m=>m.id),
  host:next.id,bots:room.phase==='playing'?[...new Set([...bots,host])]:bots,
  resultsSeen:resultsSeen?[...resultsSeen]:null,
  remaining:resultsDeadline==null?null:Math.max(0,resultsDeadline-now),
  game:game?{...game,water:[...game.water]}:null,
  members:active.map(m=>({
   id:m.id,name:m.name,character:m.character,team:m.team,ready:m.id===host?false:m.ready,
   previousScore:m.previousScore,away:m.ws?0:Math.max(0,now-m.disconnected)
  }))
 }));
 const hashes=await Promise.all(active.map(m=>m.tokenHash??verifier(m.token)));
 state.members.forEach((m,i)=>{m.tokenHash=hashes[i]});
 return state;
}
export function restore(data,self,identity,{checkpointAgeMs=0}={}){
 if(!identity||data.code!==identity.code||data.host!==identity.id)throw Error('방장 정보 불일치');
 const {remaining,game,resultsSeen,members,waiting,...meta}=data;
 const now=Date.now();
 const room={...meta,spectators:[],game:null,
  resultsSeen:resultsSeen?new Set(resultsSeen):null,
  resultsDeadline:remaining===null?null:now+Math.max(0,remaining-(Number.isFinite(checkpointAgeMs)?Math.max(0,checkpointAgeMs):0)),lastResultRetry:null,
  members:members.map(({away,...m})=>({...m,dir:null,lastInput:0,ws:null,disconnected:now-away}))};
 const owner=room.members.find(m=>m.id===room.host);
 if(!owner)throw Error('방장 정보 없음');
 Object.assign(owner,{token:identity.token,ws:self,disconnected:0,lastContact:now});
 delete owner.tokenHash;
 if(game){
  room.game=Object.assign(new ZodiacGame({teamSize:room.size,map:room.map}),game,{water:new Map(game.water)});
  if(room.phase==='playing')room.bots=[...new Set([...room.bots,...room.members.filter(m=>!m.ws).map(m=>m.id)])].filter(id=>id!==owner.id);
 }
 return {room,member:owner,waiting}
}
