// Character IDs follow characters.mjs. All effects are resolved by the game engine.
export const ABILITIES=Object.freeze([
 ['질풍','3초간 이동 속도 35% 증가'],['철벽','4초간 받는 피해 35% 감소'],
 ['맹호','다음 물풍선 범위 +2'],['도약','3초간 이동 속도 50% 증가'],
 ['용뢰','다음 발사에 번개 부여'],['해독','5초간 감전 피해 70% 감소'],
 ['질주','4초간 이동 속도 40% 증가'],['회복','체력 100 회복'],
 ['쌍풍선','보유 물풍선 최대 3개 충전'],['탐지','5초간 보급 위치 강조'],
 ['수호','주변 아군에게 4초간 피해 감소'],['불굴','2초간 피해 80% 감소']
].map(([name,description])=>Object.freeze({name,description,cooldown:25})));
export function abilityReady(p,time){return !!p&&p.hp>0&&time+1e-8>=(p.abilityReadyAt??5);}
export function activateAbility(game,id){
 const p=game.players[id],t=game.elapsed;
 if(game.state!=='running'||!abilityReady(p,t))return false;
 switch(p.character){
  case 0:p.abilitySpeedUntil=t+3;p.abilitySpeed=1.35;break;
  case 1:p.guardUntil=t+4;p.guardFactor=.65;break;
  case 2:p.empowerNext=true;break;
  case 3:p.abilitySpeedUntil=t+3;p.abilitySpeed=1.5;break;
  case 4:p.charged=true;break;
  case 5:p.electricGuardUntil=t+5;break;
  case 6:p.abilitySpeedUntil=t+4;p.abilitySpeed=1.4;break;
  case 7:p.hp=Math.min(700,p.hp+100);break;
  case 8:p.ammo=3;p.doubleUntil=Math.max(p.doubleUntil,t+10);break;
  case 9:p.scanUntil=t+5;break;
  case 10:
   for(const q of game.players)if(q.hp>0&&q.team===p.team&&Math.hypot(q.x-p.x,q.y-p.y)<=3){
    const existing=q.guardUntil>t?(q.guardFactor??1):1;
    q.guardUntil=Math.max(q.guardUntil??0,t+4);q.guardFactor=Math.min(existing,.70);
   }break;
  case 11:p.guardUntil=t+2;p.guardFactor=.20;break;
  default:return false;
 }
 p.abilityReadyAt=t+ABILITIES[p.character].cooldown;
 game.events.push({type:'ability',owner:id,x:p.x,y:p.y,at:t});
 return true;
}
export function abilityDamage(p,amount,time,electric=false){
 const guard=p.guardUntil>time?(p.guardFactor??1):1;
 return amount*guard*(electric&&p.electricGuardUntil>time?.3:1);
}
