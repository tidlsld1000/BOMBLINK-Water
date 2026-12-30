// Smooth authoritative remote actors without predicting their physics.
import {visualPosition,ARENA_MAPS} from './zodiac-engine.mjs?v=0925';
import {createConfirmedPath} from './local-motion.mjs?v=0925';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// One 50 ms snapshot plus a small margin on stable links. The jitter
// estimator adds headroom for irregular arrivals independently of RTT.
export const PLAYBACK_DELAY=.060;
export function sampleConfirmedMotion(p,q,time,baseTime,nextTime){
 const valid=q&&q.character===p.character&&q.hp>0&&p.hp>0&&Math.hypot(q.x-p.x,q.y-p.y)<2;
 // The later snapshot knows the actual start of a turn. Use that motion
 // instead of joining two sampled points with a diagonal line.
 const actor=valid&&q.motion&&q.motion.at<=time+1e-8?q:p;
 const m=actor.motion;
 if(m){
  const pos=visualPosition(actor,time);
  return {...pos,moving:time>=m.at-1e-8&&time<m.at+m.duration-1e-6,
   dir:m.x1>m.x0?1:m.x1<m.x0?3:m.y1>m.y0?2:m.y1<m.y0?0:actor.dir};
 }
 const a=visualPosition(p,baseTime);
 const b=valid&&!q.motion?visualPosition(q,nextTime):a;
 const f=valid&&nextTime>baseTime?clamp((time-baseTime)/(nextTime-baseTime),0,1):0;
 const moving=Math.hypot(b.x-a.x,b.y-a.y)>1e-6;
 return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,moving,dir:moving?(Math.abs(b.x-a.x)>Math.abs(b.y-a.y)?(b.x>a.x?1:3):(b.y>a.y?2:0)):p.dir};
}
export function createSnapshotPlayback({delay=PLAYBACK_DELAY}={}){
 let frames=[],tracks=new Map(),clock=null,lastFrame=null,lastArrival=null,firstArrival=null,offset=null,jitter=0,started=false;
 function clear(){frames=[];tracks.clear();clock=null;lastFrame=null;lastArrival=null;firstArrival=null;offset=null;jitter=0;started=false;}
 function push(state,now){
  if(state.state!=='running'){clear();return;}
  const old=frames.at(-1);
  if(old&&state.elapsed<old.elapsed-1e-6)return;
  const observed=now/1000-state.elapsed;
  if(!frames.length){clock=state.elapsed;lastFrame=now;firstArrival=now;offset=observed;}
  else {
   const gap=state.elapsed-frames.at(-1).elapsed;
   if(gap>1e-6){
    jitter=.9*jitter+.1*Math.min(.25,Math.abs((now-lastArrival)/1000-gap));
    offset+=clamp(observed-offset,-.04,.04)*(observed<offset?.20:.035);
   }
  }
  if(frames.length&&Math.abs(state.elapsed-frames.at(-1).elapsed)<1e-6)frames.pop();
  frames.push(state);lastArrival=now;
  if(ARENA_MAPS.includes(state.map))for(const p of state.players){
   if(!p.active&&p.hp<=0)continue;
   const identity=state.map+':'+p.character;
   let entry=tracks.get(p.id);
   if(!entry||entry.identity!==identity){
    entry={identity,path:createConfirmedPath(p,state.elapsed,state.map)};tracks.set(p.id,entry);
   }else entry.path.push(p,state.elapsed);
  }
  if(frames.length>80)frames.splice(0,frames.length-80);
 }
 function pushLocalMotion(message,id){
  const state=frames.at(-1),p=message?.player,entry=tracks.get(id);
  if(!state||!entry||p?.id!==id||message.map!==state.map||p.character!==state.players.find(a=>a.id===id)?.character||!Number.isFinite(message.elapsed))return;
  // The ordered socket can deliver this before its corresponding full
  // snapshot. The waypoint key deduplicates both copies.
  entry.path.push(p,message.elapsed);
 }
 function sample(now,localId=null,early=null){
  if(!frames.length)return null;
  const latestState=frames.at(-1),latest=latestState.elapsed;
  const renderDt=clamp((now-lastFrame)/1000,0,.045);lastFrame=Math.max(lastFrame,now);
  let dt=renderDt;
  const buffer=delay+Math.min(.16,jitter*3);
  if(!started){started=(frames.length>1&&now-firstArrival>=delay*1000)||now-firstArrival>=220;dt=0;}
  const target=clamp(now/1000-offset-buffer,Math.min(clock,frames[0].elapsed),latest);
  // No active-match jump to a new timestamp. A burst of snapshots is
  // consumed at a gradual rate; paths additionally cap per-frame travel.
  const rate=clamp(1+(target-clock)*2.5,.88,1.22);
  clock=Math.min(latest,clock+dt*rate);
  while(frames.length>2&&frames[1].elapsed<=clock+1e-8)frames.shift();
  let base=frames[0],next=frames[1];
  if(next&&clock>=next.elapsed-1e-8){base=next;next=null;}
  const byId=new Map(next?.players.map(p=>[p.id,p]));
  const positions=new Map();
  for(const p of base.players){
   const entry=tracks.get(p.id);
   // Own character consumes newly confirmed moves immediately. Other actors
   // follow the shared delayed match clock. Neither can skip a waypoint.
   positions.set(p.id,entry?entry.path.sample((p.id===localId||early?.(p.id,now))?entry.path.horizon:clock,renderDt):sampleConfirmedMotion(p,byId.get(p.id),clock,base.elapsed,next?.elapsed??base.elapsed));
  }
  return {state:base,time:clock,positions,latestState,latestArrival:lastArrival};
 }
 // A background tab is not presenting a game. Reinitialize only when it is
 // explicitly made visible again, not during normal network jitter/loss.
 function resume(now){
  const latest=frames.at(-1),arrival=lastArrival;
  if(!latest)return;
  clear();push(latest,Math.min(now,arrival??now));lastFrame=now;
 }
 return {push,pushLocalMotion,sample,clear,resume};
}
