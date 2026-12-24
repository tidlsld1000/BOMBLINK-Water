// Visual-only local response. The server still owns movement, pickups, damage,
// collision, and all other game state. Never speculate more than one cell
// past the newest authoritative position.
import {BASE_MOVE_SECONDS,DIRECTIONS,visualPosition,wall} from './zodiac-engine.mjs?v=088';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const step=(a,b,n)=>a+clamp(b-a,-n,n);
export function predictLocalPosition(state,id,now,arrival,dir,changedAt,rtt=0){
 const p=state?.players.find(p=>p.id===id);if(!p)return null;
 const age=clamp((now-arrival)/1000,0,.3),oneWay=clamp(rtt/2000,0,.10);
 const time=state.elapsed+Math.min(.30,age+oneWay);
 const confirmed=visualPosition(p,time);
 const m=p.motion;
 const moving=p.hp>0&&!!m&&time<m.at+m.duration-1e-6;
 const face=moving?(m.x1>m.x0?1:m.x1<m.x0?3:m.y1>m.y0?2:0):p.dir;
 const result={...confirmed,moving,dir:face,predicted:false,time};
 if(p.hp<=0||!DIRECTIONS[dir]||age>.25||moving)return result;
 const inputTime=state.elapsed+(changedAt-arrival)/1000+oneWay;
 const start=Math.max(state.elapsed+Math.max(0,p.moveCd??0),m?m.at+m.duration:0,inputTime);
 if(time<start)return result;
 const actual=p.reverseUntil>start?(dir+2)%4:dir,[dx,dy]=DIRECTIONS[actual];
 const x=p.x+dx,y=p.y+dy;
 if(wall(x,y,start,state.map))return {...result,dir:actual};
 const duration=BASE_MOVE_SECONDS/(p.speedUntil>start?1.3:1)/(p.slowUntil>start?.6:1);
 const f=clamp((time-start)/duration,0,1);
 return {x:p.x+dx*f,y:p.y+dy*f,moving:f<1,dir:actual,predicted:true,time};
}
export function createLocalMotion(){
 let dir=null,changedAt=0,last=null,lastNow=null,identity=null;
 return {
  clear(){dir=null;changedAt=0;last=null;lastNow=null;identity=null;},
  input(value,now){value=Number.isInteger(value)?value:null;if(dir!==value){dir=value;changedAt=now;}},
  sample(state,id,now,arrival,rtt){
   const target=predictLocalPosition(state,id,now,arrival,dir,changedAt,rtt);
   if(!target)return null;
   const p=state.players.find(p=>p.id===id),key=state.map+':'+id+':'+p.character;
   const dt=lastNow===null?0:clamp((now-lastNow)/1000,0,.10);lastNow=now;
   if(!last||identity!==key||p.hp<=0||Math.hypot(target.x-last.x,target.y-last.y)>1.5){
    identity=key;last=target;return target;
   }
   // Limit correction/reconciliation speed and keep axis-aligned turns.
   // Actual movement is normal speed; only correction can run slightly faster.
   const speed=BASE_MOVE_SECONDS/(p.speedUntil>target.time?1.3:1)/(p.slowUntil>target.time?.6:1);
   let allowance=dt*1.45/speed,x=last.x,y=last.y;
   // Follow the confirmed/predicted path without blending diagonally.
   const horizontal=target.dir===1||target.dir===3;
   for(const axis of horizontal?['y','x']:['x','y']){
    if(axis==='x'){const nx=step(x,target.x,allowance);allowance-=Math.abs(nx-x);x=nx;}
    else{const ny=step(y,target.y,allowance);allowance-=Math.abs(ny-y);y=ny;}
   }
   if(wall(Math.round(x),Math.round(y),target.time,state.map)){x=target.x;y=target.y;}
   const moving=Math.hypot(x-last.x,y-last.y)>1e-5;
   last={...target,x,y,moving:moving||target.moving};return last;
  }
 };
}
