// The current arena uses four-direction grid movement.
export function joystickVector(dx,dy,radius=50,previous){
 const distance=Math.hypot(dx,dy),r=Math.max(1,radius),scale=Math.min(1,r/(distance||1));
 const x=dx*scale,y=dy*scale;
 const held=Number.isInteger(previous)&&previous>=0&&previous<4;
 let direction;
 // Separate start/stop radii and keep the current axis across small
 // diagonal finger jitter. An opposite direction still switches immediately.
 if(distance>=r*(held?.12:.18)){
  const horizontal=Math.abs(dx),vertical=Math.abs(dy);
  const favor=held?(previous%2?horizontal*1.25>=vertical:horizontal>vertical*1.25):horizontal>=vertical;
  direction=favor?(dx>=0?1:3):(dy>=0?2:0);
 }
 return {x,y,direction};
}
export async function tryLandscape(doc,orientation){
 try{
  if(!doc.fullscreenElement&&doc.documentElement.requestFullscreen)await doc.documentElement.requestFullscreen();
  if(orientation?.lock)await orientation.lock('landscape');
  return true;
 }catch{return false;}
}
