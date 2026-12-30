// The current arena uses four-direction grid movement.
export function joystickVector(dx,dy,radius=50){
 const distance=Math.hypot(dx,dy),r=Math.max(1,radius),scale=Math.min(1,r/(distance||1));
 const x=dx*scale,y=dy*scale;
 const direction=distance<r*.18?undefined:Math.abs(dx)>=Math.abs(dy)?(dx>=0?1:3):(dy>=0?2:0);
 return {x,y,direction};
}
export async function tryLandscape(doc,orientation){
 try{
  if(!doc.fullscreenElement&&doc.documentElement.requestFullscreen)await doc.documentElement.requestFullscreen();
  if(orientation?.lock)await orientation.lock('landscape');
  return true;
 }catch{return false;}
}
