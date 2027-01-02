// Contact is evaluated on the shared reference canvas before it is resized
// for a particular device. The room host and solo game use the same shape.
import {referencePoint} from './reference-arena.mjs?v=0969';
import {PLAYER_ART_SCALE,PICKUP_ART_SCALE} from './water-visual-style.mjs?v=058';
import {supplyReady} from './pickup-lifetime.mjs?v=091';

export const guardianHeight=(size,point)=>(size>=5?140:size>=3?153:182)*point.scale*PLAYER_ART_SCALE;
export const balloonRadius=point=>(point.supplyRadius??19*PICKUP_ART_SCALE)*point.scale;

// A rounded body from head to feet. Ignore the name, shadow, health bar
// and decorative motion so the result is independent of animation frames.
function overlaps(foot,h,ball){
 const radius=balloonRadius(ball);
 const dx=ball.x-foot.x;
 const dy=Math.max(0,foot.y-h*.68-ball.y,ball.y-(foot.y-h*.28));
 const rx=h*.36+radius,ry=h*.30+radius*.955;
 return dx*dx/(rx*rx)+dy*dy/(ry*ry)<=1;
}

export function touchingSupply(supplies,team,pos,map,teamSize,time){
 let nearest=-1,best=Infinity,foot,h;
 for(let i=0;i<supplies.length;i++){
  const s=supplies[i];
  if(s.team!==team||!supplyReady(s,time))continue;
  // Skip distant drops before doing perspective math, especially in 6 vs 6.
  const dx=s.x-pos.x,dy=s.y-pos.y;
  if(Math.abs(dx)>2||dy>2||dy< -6)continue;
  const distance=dx*dx+dy*dy;
  if(distance>=best)continue;
  if(!foot){
   foot=referencePoint(pos.x+.5,pos.y+.75,map);
   h=guardianHeight(teamSize,foot);
  }
  const ball=referencePoint(s.x+.5,s.y+.5,map);
  if(overlaps(foot,h,ball)){nearest=i;best=distance;}
 }
 return nearest;
}
