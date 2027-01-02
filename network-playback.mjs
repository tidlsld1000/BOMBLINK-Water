import {lastMatching} from './compat69.mjs?v=0969';
// Smooth authoritative remote actors without predicting their physics.
import {visualPosition,ARENA_MAPS,targetForPower} from './zodiac-engine.mjs?v=0969';
import {createConfirmedPath} from './local-motion.mjs?v=0969';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// One 33 ms snapshot plus a small margin on stable links. The jitter
// estimator adds headroom for irregular arrivals independently of RTT.
export const PLAYBACK_DELAY=.045;
// When no frames can be presented for half a second or more, replaying
// seconds of old artwork at the normal per-frame cap never catches up.
// A confirmed snapshot is the only allowed rebase; ordinary network loss
// at normal render cadence keeps the existing waypoint-preserving path.
export const RENDER_STALL_MS=500, RENDER_STALL_LAG_SECONDS=.75;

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
 const launches=new Map();
 let pending=null;
 // Only the toe-off is speculative. A temporary non-numeric id keeps it
 // out of hit records and the diagnostics ledger.
 function previewKick(player,targets,power,probe,now,origin){
  const state=frames.at(-1);
  if(!state||!player?.active||player.hp<=0||player.throwCd>0||(!player.ammo&&!player.charged)
    ||pending)return;
  const target=targetForPower(targets,power);
  if(!target||target.distance<1)return;
  // The 220 ms preview window is shorter than a kick cooldown. Ignore
  // balloons already in flight, without broadcasting a new per-shot tag.
  const previous=new Set((state.shots??[]).map(s=>s.id));
  for(const id of launches.keys())previous.add(id);
  const {id,team,x,y}=player;
  pending={at:now,previous,map:state.map,shot:{id:'preview-'+now,requested:now,probe,preview:true,owner:id,team,x,y,
   launch:{x:origin?.x??x,y:origin?.y??y},dx:team?-1:1,dy:0,steps:0,clock:0,
   targetX:target.x,targetY:target.y,distance:target.distance,charge:player.charged,
   lightningOnly:player.charged&&!player.ammo}};
 }
 function matches(shot){
  return pending&&shot.owner===pending.shot.owner&&!pending.previous.has(shot.id)&&shot.probe===pending.shot.probe;
 }
 function cancelKick(){pending=null}
 const toeAge=ms=>Math.min(.03,Math.max(0,ms)*.00036);

 let motionClock=0,readyAt=Infinity;
 let frames=[],tracks=new Map(),clock=null,lastFrame=null,lastArrival=null,firstArrival=null,offset=null,jitter=0,started=false;
 function clear(){pending=null;motionClock=0;launches.clear();frames=[];tracks.clear();clock=null;lastFrame=null;lastArrival=null;firstArrival=null;offset=null;jitter=0;started=false;}
 function push(state,now){
  if(state.state!=='running'){clear();return;}
  const old=frames.at(-1);
  if(old&&state.elapsed<old.elapsed-1e-6)return;
  const observed=now/1000-state.elapsed;
  if(!frames.length){readyAt=state.elapsed+.22;clock=state.elapsed;lastFrame=now;firstArrival=now;offset=observed;}
  else {
   const gap=state.elapsed-frames.at(-1).elapsed;
   if(gap>1e-6){
    jitter=.9*jitter+.1*Math.min(.25,Math.abs((now-lastArrival)/1000-gap));
    offset+=clamp(observed-offset,-.04,.04)*(observed<offset?.20:.035);
   }
  }
  const duplicate=old&&Math.abs(state.elapsed-old.elapsed)<1e-6;
  if(duplicate)frames.pop();
  frames.push(state);
  // Repeated same-tick snapshots can update inventory/actions, but do not
  // disguise starvation or skew the arrival-jitter estimate.
  if(!duplicate)lastArrival=now;
  if(ARENA_MAPS.includes(state.map))for(const p of state.players){
   if(!p.active&&p.hp<=0)continue;
   const identity=state.map+':'+p.character;
   let entry=tracks.get(p.id);
   if(!entry||entry.identity!==identity){
    entry={identity,path:createConfirmedPath(p,state.elapsed,state.map)};tracks.set(p.id,entry);
   }else entry.path.push(p,state.elapsed);
  }
  if(pending){
   const shot=state.shots?.find(matches);
   // A full frame can arrive without the private confirmation under load.
   if(shot){
    const age=shot.steps*.065+shot.clock;
    confirm({map:state.map,elapsed:state.elapsed-age,shot:{...shot,x:shot.x-shot.steps*shot.dx,
     y:shot.y-shot.steps*shot.dy,steps:0,clock:0}},now);
   }else if(pending.shot.probe&&state.events?.some(matches))pending=null;
  }
  if(frames.length>80)frames.splice(0,frames.length-80);
 }
 function direction(id,dir,now){
  if(id!=null)tracks.get(id)?.path.intent(dir,now);
 }
 function resetInput(){pending=null;for(const entry of tracks.values())entry.path.resetIntent()}
 function pushLocalMotion(message,id){
  const state=frames.at(-1),p=message?.player,entry=tracks.get(id);
  if(!state||!entry||p?.id!==id||message.map!==state.map||p.character!==state.players.find(a=>a.id===id)?.character||!Number.isFinite(message.elapsed))return;
  // The ordered socket can deliver this before its corresponding full
  // snapshot. The waypoint key deduplicates both copies.
  entry.path.push(p,message.elapsed);
 }
 // A launch arrives before the next full snapshot. Move it from the toe
 // immediately, then let the delayed simulation clock catch up smoothly.
 function pushLaunch(m,id,now){
  const s=frames.at(-1),shot=m.shot;
  if(!s||!shot||id==null||shot.owner!==id||m.map!==s.map||!Number.isFinite(m.elapsed)
   ||m.elapsed<s.elapsed-1e-6||launches.has(shot.id))return;
  confirm(m,now);
 }
 function confirm(m,now){
  const preview=matches(m.shot)?pending:null;
  if(preview)pending=null;
  const credit=preview?toeAge(now-preview.at):0;
  launches.set(m.shot.id,{...m,received:now,credit,origin:preview?.shot.launch});
 }
 function sample(now,localId=null,early=null){
  if(!frames.length)return null;
  const latestState=frames.at(-1),latest=latestState.elapsed;
  const renderGap=now-lastFrame;
  const renderDt=clamp(renderGap/1000,0,.045);lastFrame=Math.max(lastFrame,now);
  let rebased=false;
  if(renderGap>=RENDER_STALL_MS&&latest-clock>=RENDER_STALL_LAG_SECONDS&&
     now-lastArrival<=RENDER_STALL_MS){
   // A frame stall is distinct from missing network packets. Do not
   // extrapolate through uncertainty: use the newest accepted snapshot.
   frames=[latestState];tracks.clear();
   if(ARENA_MAPS.includes(latestState.map))for(const p of latestState.players){
    if(!p.active&&p.hp<=0)continue;
    tracks.set(p.id,{identity:latestState.map+':'+p.character,
     path:createConfirmedPath(p,latest,latestState.map)});
   }
   clock=motionClock=latest;offset=lastArrival/1000-latest;
   started=true;rebased=true;
  }
  let dt=rebased?0:renderDt;
  const buffer=delay+Math.min(.16,jitter*3);
  if(!started){started=(frames.length>1&&now-firstArrival>=delay*1000)||now-firstArrival>=220;dt=0;}
  const target=clamp(now/1000-offset-buffer,Math.min(clock,frames[0].elapsed),latest);
  // No active-match jump to a new timestamp. A burst of snapshots is
  // consumed at a gradual rate; paths additionally cap per-frame travel.
  const lag=target-clock;
  // Normal traffic keeps its original rate. Only after a large backlog
  // accelerate the confirmed timeline, easing back as it catches up.
  const maxRate=1.22+.58*clamp((lag-.22)/.30,0,1);
  const rate=clamp(1+lag*2.5,.88,maxRate);
  clock=Math.min(latest,clock+dt*rate);
  while(frames.length>2&&frames[1].elapsed<=clock+1e-8)frames.shift();
  let base=frames[0],next=frames[1];
  if(next&&clock>=next.elapsed-1e-8){base=next;next=null;}
  const byId=new Map(next?.players.map(p=>[p.id,p]));
  // Finish only confirmed strides while waiting for the next snapshot.
  // Never advance the match clock, hits or pickups beyond the last packet.
  if(clock>=latest-1e-8)motionClock=Math.max(clock,Math.min(latest+.045,motionClock+dt*.6));
  else motionClock=motionClock>clock?motionClock+dt*.45:clock;
  // Give newly confirmed starts a head start without changing the clock
  // used for impacts, supplies and other gameplay events.
  const lead=Math.min(.105,buffer+.018);
  const starved=now-lastArrival>110;
  let localPlayer=latestState.players.find(p=>p.id===localId)??null;
  const positions=new Map();
  for(const p of base.players){
   const entry=tracks.get(p.id);
   // Own character consumes newly confirmed moves immediately. Other actors
   // follow the shared delayed match clock. Neither can skip a waypoint.
   if(entry){
    const immediate=p.id===localId||early?.(p.id,now);
    positions.set(p.id,entry.path.sample(immediate?entry.path.horizon:motionClock,renderDt,immediate?0:lead,
     p.id===localId?{player:localPlayer,now,time:latest}:null,!immediate&&starved));
   }else positions.set(p.id,sampleConfirmedMotion(p,byId.get(p.id),clock,base.elapsed,next?.elapsed??base.elapsed));
  }
  let shots=base.shots??[];
  if(pending){
   const age=now-pending.at;
   if(age>=220||pending.map!==base.map||pending.shot.owner!==localId||!localPlayer?.active||localPlayer.hp<=0)pending=null;
   else shots=[...shots,{...pending.shot,renderAge:toeAge(age)}];
  }
  for(const [id,m] of launches){
   if(m.shot.owner!==localId||now-m.received>2000){
    launches.delete(id);continue;
   }
   if(localPlayer&&m.ammo!==undefined&&latest<=m.elapsed+1e-6)localPlayer={...localPlayer,ammo:m.ammo,
    charged:m.charged,throwCd:m.throwCd,balloonPickup:m.ammo?localPlayer.balloonPickup:null};
   const age=Math.max(0,(now-m.received)/1000);
   // Show the initial kick at reduced speed while the world clock catches up.
   // The visible age never decreases when a snapshot repeats this shot.
   const visibleAge=Math.min(m.shot.distance*.065,age*.58+m.credit);
   if(base.elapsed>m.elapsed+1e-6&&!shots.some(s=>s.id===id)||
      clock-m.elapsed>=visibleAge&&shots.some(s=>s.id===id)){
    launches.delete(id);continue;
   }
   const renderAge=Math.max(visibleAge,clock-m.elapsed);
   const flight={...m.shot,renderAge};
   if(m.origin&&flight.launch){
    // Keep the visible toe continuous during a turn. The rig fades this
    // launch offset to zero within the first two tiles of the approved arc.
    const blend=clamp(age/.09,0,1);
    flight.launch={x:m.origin.x+(flight.launch.x-m.origin.x)*blend,
     y:m.origin.y+(flight.launch.y-m.origin.y)*blend};
   }
   shots=[...shots.filter(s=>s.id!==id),flight];
  }
  // Present only host-confirmed remote kicks. Ease out the same visual
  // head start on both the foot and the ball before the final approach.
  // Use an absolute kick timestamp so re-sampling a frame cannot stack it.
  let actions=base.actions??[];
  function present(shot,frame,index){
   if(shot.owner===localId||!shot.launch)return;
   const at=frame.elapsed-shot.steps*.065-shot.clock;
   const kick=lastMatching(frame.actions,a=>a.owner===shot.owner&&Math.abs(a.at-at)<.002);
   if(!kick)return;
   const age=clock-kick.at;
   const window=Math.min(.22,shot.distance*.065*.65);
   const lead=kick.at>=readyAt?Math.min(.052,window*.45):0;
   if(age < -lead-1e-8)return;
   const offset=lead*clamp((window-age)/(window+lead),0,1);
   if(index>=0&&offset<=0)return;
   const visible=Math.max(0,age+offset);
   if(shots===base.shots)shots=shots.slice();
   const shown={...shot,x:shot.x-shot.steps*shot.dx,y:shot.y-shot.steps*shot.dy,
    steps:0,clock:0,renderAge:visible};
   if(index<0)shots.push(shown);else shots[index]=shown;
   if(actions===base.actions)actions=actions.slice();
   const i=actions.indexOf(kick);
   const pose={...kick,at:clock-visible};
   if(i<0)actions.push(pose);else actions[i]=pose;
  }
  for(let i=0;i<shots.length;i++)present(shots[i],base,i);
  if(next?.shots?.length){
   const ids=new Set(shots.map(s=>s.id));
   for(const shot of next.shots){
    if(ids.has(shot.id)||shot.steps*.065+shot.clock>=next.elapsed-base.elapsed+1e-6)continue;
    present(shot,next,-1);
   }
  }
  return {state:base,time:clock,positions,shots,actions,localPlayer,latestState,latestArrival:lastArrival};
 }
 // A background tab is not presenting a game. Reinitialize only when it is
 // explicitly made visible again, not during normal network jitter/loss.
 function resume(now){
  const latest=frames.at(-1),arrival=lastArrival;
  if(!latest)return;
  clear();push(latest,Math.min(now,arrival??now));lastFrame=now;
 }
 return {previewKick,cancelKick,direction,resetInput,push,pushLocalMotion,pushLaunch,sample,clear,resume,get latestElapsed(){return frames.at(-1)?.elapsed??null;}};
}
