import {unpackMotionTrail} from './motion-trail.mjs?v=089';
// Authoritative waypoint presentation, shared by local and remote actors.
// Every transmitted move is already accepted by the server. Never extrapolate
// a speculative tile, restart an in-flight stride, or snap to a late snapshot.
import {BASE_MOVE_SECONDS,DIRECTIONS,WIDTH,HEIGHT,visualPosition,canPlayerOccupy,canPlayerStep} from './zodiac-engine.mjs?v=0931';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const EPS=1e-6;
export const MAX_PRESENTED_STEP=.42;
function direction(m){return m.x1>m.x0+EPS?1:m.x1<m.x0-EPS?3:m.y1>m.y0+EPS?2:0;}
const teamOf=p=>p.team===0||p.team===1?p.team:(p.id>=6?1:0);
// Quantized motion timestamps can leave a sub-pixel arithmetic remainder.
// Normalize only endpoints already within tolerance of a legal grid point.
function checkedSegment(m,map,team){
 if(!m||![m.at,m.duration,m.x0,m.y0,m.x1,m.y1].every(Number.isFinite)||m.duration<=0)return null;
 const x0=Math.round(m.x0),y0=Math.round(m.y0),x1=Math.round(m.x1),y1=Math.round(m.y1);
 if(!same(m.x0,m.y0,x0,y0)||!same(m.x1,m.y1,x1,y1)||!canPlayerStep(map,team,x0,y0,x1,y1,m.at))return null;
 const result={...m,x0,y0,x1,y1,key:Math.round(m.at*1000)};
 return {...result,dir:direction(result)};
}
function segments(p,elapsed,map,team){
 const byKey=new Map();
 for(const row of unpackMotionTrail(p.motionTrail,elapsed)){
  if(!Array.isArray(row)||row.length!==4)continue;
  const [ms,duration,cell,dir]=row;
  if(!Number.isFinite(ms)||!Number.isFinite(duration)||duration<=0||!Number.isInteger(cell)||cell<0||cell>=WIDTH*HEIGHT||!Number.isInteger(dir)||dir<0||dir>3)continue;
  const x1=cell%WIDTH,y1=Math.floor(cell/WIDTH),[dx,dy]=DIRECTIONS[dir];
  const m=checkedSegment({at:ms/1000,duration:duration/1000,x0:x1-dx,y0:y1-dy,x1,y1},map,team);
  if(m)byKey.set(m.key,m);
 }
 const current=checkedSegment(p.motion,map,team);
 if(current)byKey.set(current.key,current);
 return [...byKey.values()].sort((a,b)=>a.key-b.key);
}
function same(x,y,a,b){return Math.abs(x-a)<.002&&Math.abs(y-b)<.002;}
// A connection can be stalled longer than the rolling server history. Only
// then, use a legal visual correction route between known endpoints. This
// route cannot alter server-authoritative collision/damage/player state.
function legalRoute(from,to,map,team,time){
 const sx=Math.round(from.x),sy=Math.round(from.y),tx=Math.round(to.x),ty=Math.round(to.y);
 if(!same(from.x,from.y,sx,sy)||!same(to.x,to.y,tx,ty)||!canPlayerOccupy(map,team,sx,sy,time)||!canPlayerOccupy(map,team,tx,ty,time))return null;
 const start=sy*WIDTH+sx,end=ty*WIDTH+tx,parents=new Map([[start,-1]]),queue=[start];
 for(let i=0;i<queue.length;i++){
  const cell=queue[i];if(cell===end)break;
  const x=cell%WIDTH,y=Math.floor(cell/WIDTH);
  for(let d=0;d<4;d++){
   const [dx,dy]=DIRECTIONS[d],nx=x+dx,ny=y+dy,k=ny*WIDTH+nx;
   if(!canPlayerOccupy(map,team,nx,ny,time)||parents.has(k))continue;
   parents.set(k,cell);queue.push(k);
  }
 }
 if(!parents.has(end))return null;
 const result=[];
 for(let k=end;k!==start;k=parents.get(k)){
  const prev=parents.get(k),x0=prev%WIDTH,y0=Math.floor(prev/WIDTH),x1=k%WIDTH,y1=Math.floor(k/WIDTH);
  result.push({x0,y0,x1,y1,duration:BASE_MOVE_SECONDS,dir:direction({x0,y0,x1,y1})});
 }
 result.reverse();
 for(let i=0;i<result.length;i++)result[i].at=time-(result.length-i)*BASE_MOVE_SECONDS;
 return result;
}
export function createConfirmedPath(p,elapsed,map){
 const team=teamOf(p),current=checkedSegment(p.motion,map,team);
 const initial=visualPosition({...p,motion:current},elapsed);
 let x=initial.x,y=initial.y,dir=p.dir,queue=[],head=0,progress=0,lastKey=-Infinity,horizon=elapsed;
 let segmentTime=elapsed;
 // On first connection the actor is placed once at its current authoritative
 // position; subsequent snapshots never reset this presentation origin.
 const initialMotion=segments(p,elapsed,map,team);
 for(const m of initialMotion){
  lastKey=Math.max(lastKey,m.key);
  horizon=Math.max(horizon,m.at+m.duration);
  if(m.at+m.duration>elapsed+EPS){
   if(!queue.length)progress=clamp((elapsed-m.at)/m.duration,0,1);
   queue.push(m);
  }
 }
 function push(player,time){
  horizon=Math.max(horizon,time);
  if(teamOf(player)!==team)return;
  for(const m of segments(player,time,map,team)){
   if(m.key<=lastKey)continue;
   lastKey=m.key;horizon=Math.max(horizon,m.at+m.duration);
   const tail=queue.length>head?queue.at(-1):null;
   const from=tail?{x:tail.x1,y:tail.y1}:{x,y};
   if(!same(from.x,from.y,m.x0,m.y0)){
    const correction=legalRoute(from,{x:m.x0,y:m.y0},map,team,m.at);
    if(!correction)continue;
    queue.push(...correction);
   }
   queue.push(m);
  }
  if(head>48){queue=queue.slice(head);head=0;}
 }
 function sample(targetTime,dt){
  let remaining=Math.min(.045,Math.max(0,dt)),distanceLimit=MAX_PRESENTED_STEP,moving=false;
  while(head<queue.length&&remaining>EPS&&distanceLimit>EPS){
   const m=queue[head],goal=clamp((targetTime-m.at)/m.duration,0,1);
   if(goal<=progress+EPS)break;
   const length=Math.hypot(m.x1-m.x0,m.y1-m.y0)||1;
   const lag=Math.max(0,targetTime-(m.at+progress*m.duration));
   const rate=1+clamp((lag-.035)*.9,0,.24);
   const advance=Math.min(goal-progress,remaining*rate/m.duration,distanceLimit/length);
   if(advance<=EPS)break;
   progress=Math.min(1,progress+advance);remaining-=advance*m.duration/rate;distanceLimit-=advance*length;
   x=m.x0+(m.x1-m.x0)*progress;y=m.y0+(m.y1-m.y0)*progress;
   dir=m.dir;segmentTime=m.at+progress*m.duration;moving=true;
   if(progress>=1-EPS){x=m.x1;y=m.y1;head++;progress=0;}
  }
  // No queued movement means no guessed step and no animation running in place.
  return {x,y,dir,moving,time:moving?segmentTime:Math.min(targetTime,horizon)};
 }
 return {push,sample,get horizon(){return horizon;}};
}
