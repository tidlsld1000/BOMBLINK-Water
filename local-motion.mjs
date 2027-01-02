import {unpackMotionTrail} from './motion-trail.mjs?v=089';
// Authoritative waypoint presentation, shared by local and remote actors.
// Every waypoint is approved by the host. Only the local display can lean
// toward a legal neighbour while waiting. Never add that lean to the queue.
import {BASE_MOVE_SECONDS,DIRECTIONS,WIDTH,HEIGHT,visualPosition,canPlayerOccupy,canPlayerStep} from './zodiac-engine.mjs?v=0969';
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
function segments(p,elapsed,map,team,after=-Infinity){
 const byKey=new Map();
 for(const row of unpackMotionTrail(p.motionTrail,elapsed)){
  if(!Array.isArray(row)||row.length!==4)continue;
  const [ms,duration,cell,dir]=row;
  // Snapshots repeat up to 16 confirmed strides. Validate only new keys.
  if(ms<=after)continue;
  if(!Number.isFinite(ms)||!Number.isFinite(duration)||duration<=0||!Number.isInteger(cell)||cell<0||cell>=WIDTH*HEIGHT||!Number.isInteger(dir)||dir<0||dir>3)continue;
  const x1=cell%WIDTH,y1=Math.floor(cell/WIDTH),[dx,dy]=DIRECTIONS[dir];
  const m=checkedSegment({at:ms/1000,duration:duration/1000,x0:x1-dx,y0:y1-dy,x1,y1},map,team);
  if(m)byKey.set(m.key,m);
 }
 const current=p.motion&&Math.round(p.motion.at*1000)>after?checkedSegment(p.motion,map,team):null;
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
 let segmentTime=elapsed,lastEnd=elapsed,startAt=-Infinity;
 // On first connection the actor is placed once at its current authoritative
 // position; subsequent snapshots never reset this presentation origin.
 const initialMotion=segments(p,elapsed,map,team);
 for(const m of initialMotion){
  lastEnd=Math.max(lastEnd,m.at+m.duration);
  lastKey=Math.max(lastKey,m.key);
  horizon=Math.max(horizon,m.at+m.duration);
  if(m.at+m.duration>elapsed+EPS){
   if(!queue.length)progress=clamp((elapsed-m.at)/m.duration,0,1);
   queue.push(m);
  }
 }
 // One bounded response per new direction. x,y and segmentTime stay confirmed.
 let request=null,lean=null,credit=0;
 function intent(value,now){
  request=Number.isInteger(value)&&value>=0&&value<4?{value,now}:null;
  if(lean){
   if(request)lean.cancel=true;
   else lean.released=true;
  }
 }
 function resetIntent(){request=null;lean=null}
 function push(player,time){
  horizon=Math.max(horizon,time);
  if(teamOf(player)!==team)return;
  for(const m of segments(player,time,map,team,lastKey)){
   if(m.key<=lastKey)continue;
   lastKey=m.key;horizon=Math.max(horizon,m.at+m.duration);
   const tail=queue.length>head?queue.at(-1):null;
   const from=tail?{x:tail.x1,y:tail.y1}:{x,y};
   if(!same(from.x,from.y,m.x0,m.y0)){
    const correction=legalRoute(from,{x:m.x0,y:m.y0},map,team,m.at);
    if(!correction)continue;
    queue.push(...correction);
   }
   if(m.at-lastEnd>.08&&!tail)startAt=m.at;
   lastEnd=m.at+m.duration;
   queue.push(m);
  }
  if(head>48){queue=queue.slice(head);head=0;}
 }
 function sample(targetTime,dt,lead=0,local=null,starved=false){
  if(local){
   const {player,now,time}=local;
   if(!player||player.hp<=0||!player.active||player.character!==p.character||teamOf(player)!==team)resetIntent();
   if(request&&now-request.now>=150)request=null;
   const next=queue[head];
   if(lean&&next&&same(x,y,next.x0,next.y0)&&next.dir===lean.dir){
    // Hand off at the displayed fraction, without replaying the first pixels.
    progress=credit=lean.amount;lean=null;
   }
   if(request){
    const d=player.reverseUntil>time?(request.value+2)%4:request.value;
    if(next){
     if(queue.at(-1).dir===d)request=null;
    }else if(!lean){
     const [dx,dy]=DIRECTIONS[d];
     if(Number.isInteger(x)&&Number.isInteger(y)&&canPlayerStep(map,team,x,y,x+dx,y+dy,time))
      lean={dx,dy,dir:d,at:request.now,amount:0};
     request=null;
    }
   }
   if(lean){
    const prior=lean.amount;
    const seconds=clamp(dt,0,.045);
    if(next||lean.cancel||now-lean.at>=150)lean.amount=Math.max(0,prior-seconds*7);
    else if(!lean.released)lean.amount=Math.min(.25,prior+seconds*4);
    const display={x:x+lean.dx*lean.amount,y:y+lean.dy*lean.amount,dir:lean.dir,
     moving:Math.abs(prior-lean.amount)>EPS,time:Math.min(targetTime,horizon)};
    if(lean.amount<=EPS&&(next||lean.cancel||lean.released||now-lean.at>=150))lean=null;
    return display;
   }
  }else if(lean||request)resetIntent();
  // Ease back to the buffered timeline over 300 ms. A held direction
  // never spends the same buffer twice, even when a packet is lost.
  if(lead&&head<queue.length)targetTime+=lead*clamp(1-(targetTime-startAt)/.30,0,1);
  let remaining=Math.min(.045,Math.max(0,dt)),distanceLimit=MAX_PRESENTED_STEP,moving=false;
  while(head<queue.length&&remaining>EPS&&distanceLimit>EPS){
   const m=queue[head],goal=clamp((targetTime-m.at)/m.duration,0,1);
   if(goal<=progress+EPS)break;
   const length=Math.hypot(m.x1-m.x0,m.y1-m.y0)||1;
   const lag=Math.max(0,targetTime-(m.at+progress*m.duration));
   // Absorb the displayed fraction over this stride to avoid waiting at its end.
   // When the next snapshot is overdue, stretch only the remaining
   // confirmed travel. Never invent a waypoint or slow local controls.
   const coast=starved&&!local&&head+1===queue.length&&progress>.55;
   const catchup=.24+.44*clamp((lag-.32)/.35,0,1);
   const rate=(coast?Math.max(.32,1-progress):1)*(1+clamp((lag-.035)*.9,0,catchup))*(1-credit);
   const advance=Math.min(goal-progress,remaining*rate/m.duration,distanceLimit/length);
   if(advance<=EPS)break;
   progress=Math.min(1,progress+advance);remaining-=advance*m.duration/rate;distanceLimit-=advance*length;
   x=m.x0+(m.x1-m.x0)*progress;y=m.y0+(m.y1-m.y0)*progress;
   dir=m.dir;segmentTime=m.at+progress*m.duration;moving=true;
   if(progress>=1-EPS){x=m.x1;y=m.y1;head++;progress=0;credit=0;}
  }
  // No queued movement means no guessed step and no animation running in place.
  return {x,y,dir,moving,time:moving?segmentTime:Math.min(targetTime,horizon)};
 }
 return {push,sample,intent,resetIntent,get horizon(){return horizon;}};
}
