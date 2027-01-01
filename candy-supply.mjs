// Fixed distant grove in the original candy village. All coordinates are
// reference-art pixels, not playable-grid tiles. The server sends this origin
// with each real item; rendering and pickup timing share the same contract.
export const CANDY_FOREST=Object.freeze({x:700,y:128,w:116,h:77});
export const CANDY_FOREST_ORIGIN=Object.freeze({
 carrier:'candy-forest',space:'reference',x:758,y:166.5,z:0
});
export const CANDY_ITEM_TRAVEL=1.24;
export const CANDY_LAUNCH_DELAY=2;
const clamp=v=>Math.max(0,Math.min(1,v));
export const itemTravelTime=item=>item.from?.carrier==='radiance'?1:item.from?.carrier==='meteor'?1.65:item.from?.carrier==='candy-forest'?CANDY_ITEM_TRAVEL:.8;
export const itemHasLanded=(item,elapsed)=>elapsed-item.at+1e-8>=itemTravelTime(item);
export function candySupplyPose(item,elapsed,target,origin=CANDY_FOREST_ORIGIN){
 const f=clamp((elapsed-item.at)/CANDY_ITEM_TRAVEL);
 // Arc forward from the tiny distant grove, with a pronounced increase
 // in apparent size. The center of the last frame is the exact pickup tile.
 const t=f*f*(3-2*f);
 return {
  x:origin.x+(target.x-origin.x)*t,
  y:origin.y+(target.y-origin.y)*f*f-Math.sin(Math.PI*f)*60,
  scale:.19+(.75-.19)*Math.pow(f,.85),f
 };
}
// A warm launch flash confined to the item source, never falling particles.
export function drawCandyLaunch(c,elapsed,flight){
 if(flight?.carrier!=='candy-forest')return;
 const age=elapsed-flight.start-CANDY_LAUNCH_DELAY;
 if(age<-.55||age>.45)return;
 const intensity=age<0?clamp((age+.55)/.55):clamp(1-age/.45);
 const {x,y}=CANDY_FOREST_ORIGIN,r=15+intensity*23;
 c.save();c.globalAlpha=intensity;
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,'#fff8dd');g.addColorStop(.28,'#ffdf8bbb');g.addColorStop(1,'#ffaf6900');
 c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.restore();
}
export function drawCandyForest(c,image){
 if(!image||image.complete===false||!(image.naturalWidth||image.width))return false;
 const {x,y,w,h}=CANDY_FOREST;
 c.drawImage(image,x,y,w,h);return true;
}
