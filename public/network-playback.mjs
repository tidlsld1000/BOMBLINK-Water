// Smooth authoritative remote actors without predicting their physics.
import {visualPosition} from './zodiac-engine.mjs?v=088';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const PLAYBACK_DELAY=.10;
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
 let frames=[],clock=null,lastFrame=null,lastArrival=null,firstArrival=null,offset=null,jitter=0,started=false;
 function clear(){frames=[];clock=null;lastFrame=null;lastArrival=null;firstArrival=null;offset=null;jitter=0;started=false;}
 function push(state,now){
  if(state.state!=='running'){clear();return;}
  const old=frames.at(-1);
  if(old&&state.elapsed<old.elapsed-1e-6)clear();
  const observed=now/1000-state.elapsed;
  if(!frames.length){clock=state.elapsed;lastFrame=now;firstArrival=now;offset=observed;}
  else {
   const gap=state.elapsed-frames.at(-1).elapsed;
   if(gap>1e-6){
    // Ignore whole missing packets when estimating jitter; compare elapsed
    // server time with elapsed arrival time, not a nominal frame count.
    jitter=.9*jitter+.1*Math.min(.15,Math.abs((now-lastArrival)/1000-gap));
    offset+=clamp(observed-offset,-.04,.04)*(observed<offset?.20:.035);
   }
  }
  if(frames.length&&Math.abs(state.elapsed-frames.at(-1).elapsed)<1e-6)frames.pop();
  frames.push(state);lastArrival=now;
  if(frames.length>32)frames.splice(0,frames.length-32);
 }
 function sample(now){
  if(!frames.length)return null;
  const latestState=frames.at(-1),latest=latestState.elapsed;
  let dt=clamp((now-lastFrame)/1000,0,.15);lastFrame=now;
  const buffer=delay+Math.min(.055,jitter*1.7);
  if(!started){started=latest-frames[0].elapsed>=delay-1e-5||now-firstArrival>=200;dt=0;}
  const target=clamp(now/1000-offset-buffer,frames[0].elapsed,latest);
  // Rebase only after a substantial suspension; small jitter is absorbed by
  // a continuous, bounded clock correction rather than abrupt speed changes.
  if(clock<frames[0].elapsed||latest-clock>.6)clock=Math.max(clock,frames[0].elapsed,target);
  const rate=clamp(1+(target-clock)*2.5,.94,1.06);
  clock=Math.min(latest,clock+dt*rate);
  while(frames.length>2&&frames[1].elapsed<=clock+1e-8)frames.shift();
  let base=frames[0],next=frames[1];
  if(next&&clock>=next.elapsed-1e-8){base=next;next=null;}
  const byId=new Map(next?.players.map(p=>[p.id,p]));
  const positions=new Map();
  for(const p of base.players)positions.set(p.id,sampleConfirmedMotion(p,byId.get(p.id),clock,base.elapsed,next?.elapsed??base.elapsed));
  return {state:base,time:clock,positions,latestState,latestArrival:lastArrival};
 }
 return {push,sample,clear};
}
