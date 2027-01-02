import {roundedPath} from './compat69.mjs?v=0969';
import { CASTLE_FLIGHT, CASTLE_SIZE, WIDTH, HEIGHT } from './zodiac-engine.mjs?v=0969';

// Canvas artwork for the two arcade water fountains.
export function drawWaterCannon(c,x,y,s,team){
 c.save();c.translate(x,y);c.scale(s*(team?-1:1),s);
 const oval=(x,y,rx,ry,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();};
 oval(0,0,23,7,'#203c5670');
 c.fillStyle=team?'#248a62':'#267dc0';c.fillRect(-18,-12,36,12);
 oval(0,-12,18,6,team?'#73e6a8':'#83d5ff');
 c.save();c.translate(0,-18);c.rotate(-.24);
 const g=c.createLinearGradient(0,-9,0,9);g.addColorStop(0,'#e5faff');g.addColorStop(.5,team?'#4ccf9a':'#45b6ed');g.addColorStop(1,'#245778');
 c.fillStyle=g;c.beginPath();roundedPath(c,-20,-9,45,18,6);c.fill();
 oval(24,0,5,10,'#b7e6f7');oval(25,0,2.8,6,'#245375');c.restore();c.restore();
}
export function drawCastleWarnings(c,shots,tile,isWall){
 for(const shot of shots??[]){
  if(shot.landed)continue;
  const {x,y}=shot.target;
  for(let dy=0;dy<CASTLE_SIZE;dy++)for(let dx=0;dx<CASTLE_SIZE;dx++){
   const gx=x+dx,gy=y+dy;if(gx<0||gy<0||gx>=WIDTH||gy>=HEIGHT||isWall(gx,gy))continue;
   c.fillStyle='#ff343c85';c.fillRect(gx*tile+1,gy*tile+1,tile-2,tile-2);
   c.strokeStyle='#ffb2a9';c.lineWidth=1.5;c.strokeRect(gx*tile+1,gy*tile+1,tile-2,tile-2);
  }
 }
}
// A black iron cannonball, four times the old visual diameter. Its gameplay
// landing square, travel time and damage are deliberately unchanged.
export const CANNONBALL_SCALE=4;
export function drawIronBall(c,x,y,baseRadius=12){
 const r=baseRadius*CANNONBALL_SCALE;
 c.save();
 const g=c.createRadialGradient(x-r*.35,y-r*.40,r*.08,x,y,r);
 g.addColorStop(0,'#59616a');g.addColorStop(.38,'#262b32');g.addColorStop(.82,'#090b0f');g.addColorStop(1,'#020305');
 c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 c.strokeStyle='#080a0d';c.lineWidth=2;c.stroke();
 c.fillStyle='#70778099';c.beginPath();c.ellipse(x-r*.32,y-r*.43,r*.20,r*.085,-.55,0,Math.PI*2);c.fill();c.restore();
}
export function drawItemCannonProjectiles(c,events,time,project){
 for(const e of events){
  if(e.type!=='cannon')continue;
  const f=(time-e.at)/.8;if(f<0||f>=1)continue;
  const a=project(e.team?22:2,9),b=project(e.team?4:20,9);
  drawIronBall(c,a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f-Math.sin(Math.PI*f)*80,14);
 }
}
export function drawCastleProjectiles(c,shots,time,project){
 for(const shot of shots??[]){
  const f=Math.min(1,Math.max(0,(time-shot.start)/CASTLE_FLIGHT));
  const {x,y,size}=shot.target,tx=x+size/2,ty=y+size/2;
  if(!shot.landed){
   const a=project(shot.team?23:1,9),b=project(tx,ty);
   const px=a.x+(b.x-a.x)*f,py=a.y+(b.y-a.y)*f-Math.sin(Math.PI*f)*110-65*(1-f);
   drawIronBall(c,px,py,12);
  }else{
   const age=time-shot.start-CASTLE_FLIGHT;if(age<0||age>=.8)continue;
   const p=project(tx,ty);c.save();c.globalAlpha=1-age/.8;c.strokeStyle='#ff5454';c.lineWidth=5;
   c.beginPath();c.ellipse(p.x,p.y,18+age*130,9+age*60,0,0,Math.PI*2);c.stroke();c.restore();
  }
 }
}
