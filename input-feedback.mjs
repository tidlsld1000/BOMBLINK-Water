import {lastMatching} from './compat69.mjs?v=0969';
import {canPlayerStep,DIRECTIONS} from './zodiac-engine.mjs?v=0969';
import {actionPhase} from './zodiac-animation.mjs?v=0969';

// Visual response only. The network playback still owns every position.
export function createInputFeedback(clock=()=>performance.now()){
 let step=null,kick=null;
 function clear(){step=null;kick=null}
 function direction(p,dir,map,time){
  step=null;
  if(!p||p.hp<=0||!Number.isInteger(dir)||dir<0||dir>3)return;
  if(p.reverseUntil>time)dir=(dir+2)%4;
  const [dx,dy]=DIRECTIONS[dir];
  if(canPlayerStep(map,p.team,p.x,p.y,p.x+dx,p.y+dy,time))
   step={id:p.id,dir,start:clock()};
 }
 function gait(p,visual){
  if(!step||step.id!==p.id)return visual;
  const age=clock()-step.start;
  if(p.hp<=0||age>=160||visual?.moving){step=null;return visual}
  const weight=.48*Math.min(1,(160-age)/65);
  return {...visual,moving:true,dir:step.dir,
   facingDir:step.dir%2?step.dir:visual?.facingDir??p.dir,
   gaitWeight:weight,gaitPhase:.08+.16*age/160};
 }
 function release(p,elapsed){
  if(!p||p.hp<=0||p.throwCd>0||(!p.ammo&&!p.charged))return;
  kick={id:p.id,start:clock(),elapsed,seen:null};
 }
 function phase(actions,p,elapsed){
  if(!kick||kick.id!==p.id)return actionPhase(actions,p.id,elapsed);
  if(p.hp<=0){kick=null;return null}
  const action=lastMatching(actions,a=>a.owner===p.id&&a.at>=kick.elapsed&&a.at<=elapsed);
  if(action&&kick.seen===null)kick.seen=action.at;
  if(action&&action.at!==kick.seen){kick=null;return actionPhase(actions,p.id,elapsed)}
  const age=clock()-kick.start;
  if(age<700)return Math.max(0,age/700);
  if(kick.seen!==null?elapsed-kick.seen>=.7:elapsed-kick.elapsed>1.4)kick=null;
  // A late confirmation must not replay the same kick.
  return null;
 }
 return {direction,gait,release,phase,clear};
}
