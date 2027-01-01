import {itemTravelTime} from './candy-supply.mjs?v=0932';
export const PICKUP_LIFE=5, BALLOON_FLIGHT=.6, PICKUP_TRANSFER=.18;
const clamp=v=>Math.max(0,Math.min(1,v));
export const supplyLanding=s=>s.landAt??s.at+BALLOON_FLIGHT;
export const itemLanding=i=>i.landAt??i.at+itemTravelTime(i);
export const pickupAlive=(p,time)=>time<(p.expires??Infinity)-1e-8;
export const supplyReady=(s,time)=>time+1e-8>=supplyLanding(s)&&pickupAlive(s,time);
export const itemReady=(i,time)=>time+1e-8>=itemLanding(i)&&pickupAlive(i,time);
export function supplyProgress(s,time){
 const duration=supplyLanding(s)-s.at;
 return duration<=0?1:clamp((time-s.at)/duration);
}
export const pickupOpacity=(p,time)=>clamp(((p.expires??Infinity)-time)/.35);
export const addLifetime=(p,landAt)=>({...p,landAt,expires:landAt+PICKUP_LIFE});
// The original ground balloon travels continuously to the carried position.
export function carryBalloon(p,time,ground,held){
 const pickup=p.balloonPickup;
 if(!pickup||time>=pickup.at+PICKUP_TRANSFER)return held;
 const f=clamp((time-pickup.at)/PICKUP_TRANSFER),ease=f*f*(3-2*f);
 return {x:ground.x+(held.x-ground.x)*ease,y:ground.y+(held.y-ground.y)*ease-Math.sin(Math.PI*f)*held.r*.6,r:ground.r+(held.r-ground.r)*ease};
}
