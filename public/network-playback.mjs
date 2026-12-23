// Render the authoritative server stream on its own continuous clock. No local
// physics, prediction of hits, or extrapolation through walls.
import {visualPosition} from './zodiac-engine.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const PLAYBACK_DELAY=.10;
export function createSnapshotPlayback({delay=PLAYBACK_DELAY}={}){
 let frames=[],clock=null,lastFrame=null,lastArrival=null,firstArrival=null,started=false;
 function clear(){frames=[];clock=null;lastFrame=null;lastArrival=null;firstArrival=null;started=false;}
 function push(state,now){
  if(state.state!=='running'){clear();return;}
  if(frames.length&&state.elapsed<frames.at(-1).elapsed-1e-6)clear();
  if(!frames.length){clock=state.elapsed;lastFrame=now;firstArrival=now;}
  if(frames.length&&Math.abs(state.elapsed-frames.at(-1).elapsed)<1e-6)frames.pop();
  frames.push(state);lastArrival=now;
  // Limit memory during long background-tab pauses; catch up on return.
  if(frames.length>32)frames.splice(0,frames.length-32);
 }
 function sample(now){
  if(!frames.length)return null;
  const latest=frames.at(-1).elapsed;
  let dt=clamp((now-lastFrame)/1000,0,.10);lastFrame=now;
  if(!started){started=latest-frames[0].elapsed>=delay-1e-5||now-firstArrival>=200;dt=0;}
  const target=clamp(latest+clamp((now-lastArrival)/1000,0,delay)-delay,frames[0].elapsed,latest);
  if(clock<frames[0].elapsed||latest-clock>.55)clock=Math.max(frames[0].elapsed,target);
  // Gradual correction avoids periodic rewinds and catch-up teleports.
  const error=target-clock;
  const rate=error<-.035?.75:error>.04?1.18:1;
  clock=Math.min(latest,clock+dt*rate);
  // Keep one preceding sample and one successor for all actor interpolation.
  while(frames.length>2&&frames[1].elapsed<=clock+1e-8)frames.shift();
  let base=frames[0],next=frames[1];
  if(next&&clock>=next.elapsed-1e-8){base=next;next=null;}
  const f=next?clamp((clock-base.elapsed)/(next.elapsed-base.elapsed),0,1):0;
  const positions=new Map();
  for(const p of base.players){
   const a=visualPosition(p,base.elapsed),q=next?.players.find(x=>x.id===p.id);
   const b=q?visualPosition(q,next.elapsed):a;
   // Position samples remain within the server-confirmed path. Never blend
   // across a character replacement, death, or a major discontinuity.
   const blend=q&&q.character===p.character&&q.hp>0&&p.hp>0&&Math.hypot(b.x-a.x,b.y-a.y)<2;
   const moving=blend&&Math.hypot(b.x-a.x,b.y-a.y)>1e-6;
   const x=blend?a.x+(b.x-a.x)*f:a.x,y=blend?a.y+(b.y-a.y)*f:a.y;
   const motion=p.motion;
   positions.set(p.id,{x,y,moving:!!(moving||(motion&&clock-motion.at>=0&&clock-motion.at<motion.duration-1e-6)),
    dir:blend&&moving?(Math.abs(b.x-a.x)>Math.abs(b.y-a.y)?(b.x>a.x?1:3):(b.y>a.y?2:0)):p.dir});
  }
  return {state:base,time:clock,positions};
 }
 return {push,sample,clear};
}
