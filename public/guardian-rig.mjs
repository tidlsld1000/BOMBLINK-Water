// Normalized joints measured from the original 12 guardian illustrations.
// Each row: waist cut, left/right leg separation, left hip, right hip.
// Legs are animated from the original textured art, never recolored or replaced.
export const GUARDIAN_RIGS=Object.freeze([
 [.79,.51,.36,.67], // rat
 [.80,.55,.40,.68], // ox
 [.79,.50,.34,.66], // tiger
 [.82,.54,.40,.68], // rabbit
 [.79,.57,.42,.72], // dragon
 [.73,.53,.40,.67], // snake (coiled tail)
 [.78,.57,.39,.72], // horse
 [.80,.50,.34,.66], // sheep
 [.79,.53,.36,.68], // monkey
 [.79,.57,.39,.69], // rooster
 [.80,.56,.42,.72], // dog
 [.79,.52,.34,.67], // pig
]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
export function kickMotion(phase,charging=false){
 if(phase!==null&&phase!==undefined&&phase>=0&&phase<1){
  const t=phase*.7;
  // Contact is at release; a very short extension and a longer follow-through.
  const extension=t<.085?.72+.28*smooth(t/.085):1-smooth((t-.085)/.45);
  return {active:true,extension,windup:0,lean:-.095*extension};
 }
 return {active:charging,extension:0,windup:charging?.48:0,lean:charging?.04:0};
}
export function limbAngles(character,pose,kick){
 const stride=pose.state==='walk'||pose.state==='run' ? (pose.leg||0):0;
 const amplitude=character===6?.64:character===3?.48:character===9?.63:.56;
 const extension=kick?.extension??0,windup=kick?.windup??0;
 // Positive rotation moves a downward-pointing foot backwards in canvas space.
 const fore=-amplitude*stride*(1-extension)-1.22*extension+.48*windup;
 const hind=amplitude*stride*(1-extension)+.19*extension-.12*windup;
 return {fore,hind,extension,windup};
}
export function shotPresentation(s,extraTime=0){
 const progress=clamp(s.steps+(s.clock+Math.max(0,extraTime))/.065,0,s.distance);
 const f=clamp(progress/Math.max(1,s.distance),0,1);
 const toe=.38*(1-f);
 return {x:s.x+.5+s.dx*(progress-s.steps+toe),y:s.y+.5+.25*(1-f),arc:Math.sin(f*Math.PI),progress:f};
}
// Draw the lower body as independent textured limbs, each pivoting at a hip.
// The torso overlaps the joints to avoid a visible seam. Snake anatomy uses
// a coiled-tail wave and a tail sweep instead of drawing imaginary feet.
export function paintRiggedFrame(c,frame,character,h,pose,{nativeLeft=false,kick}={}){
 const [cut,split,leftHip,rightHip]=GUARDIAN_RIGS[character];
 const w=h*frame.sw/frame.sh;
 const angles=limbAngles(character,pose,kick);
 const moving=pose.state==='walk'||pose.state==='run';
 const active=moving||!!kick?.active;
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>c.drawImage(frame.sheet,frame.sx+sx*frame.sw,frame.sy+sy*frame.sh,sw*frame.sw,sh*frame.sh,x,y,dw,dh);
 if(!active){draw(0,0,1,1,-w/2,-h,w,h);return;}
 if(character===5){
  const wave=(moving?pose.leg*.12:0);
  const sweep=angles.extension*.25-angles.windup*.07;
  // Lower coil follows a smooth ripple, then sweeps in the shot direction.
  for(let i=7;i>=0;i--){
   const v=i/8,sy=cut+(1-cut)*v,sh=(1-cut)/8;
   const dx=w*(wave*Math.sin(v*Math.PI)*v+sweep*v*v);
   draw(0,sy,1,sh,-w/2+dx,-h+sy*h,w,sh*h+1);
  }
 }else{
  const frontIndex=nativeLeft?0:1,dir=nativeLeft?-1:1;
  const anglesBySide=frontIndex===0?[angles.fore,angles.hind]:[angles.hind,angles.fore];
  // Warp continuous raster rows instead of rotating rectangular cut-outs.
  // Both sides share one center seam; the hip line is fixed and the movement
  // increases toward the toes. This preserves the coat and textured limbs.
  const count=6;
  for(let i=count-1;i>=0;i--){
   const v0=i/count,v1=(i+1)/count,v=(v0+v1)/2;
   const shift=(angle,t)=>-Math.sin(angle)*dir*h*.225*t*t;
   const lift=(angle,t)=>-Math.abs(Math.sin(angle))*h*.044*t*t;
   const d0=shift(anglesBySide[0],v),d1=shift(anglesBySide[1],v),middle=(d0+d1)*.5;
   const sy=cut+(1-cut)*v0,sh=(1-cut)/count;
   const x0=-w/2+d0,xm=w*(split-.5)+middle,x1=w/2+d1;
   for(const k of [1-frontIndex,frontIndex]){
    const angle=anglesBySide[k];
    const y0=-h+sy*h+lift(angle,v0),y1=-h+(sy+sh)*h+lift(angle,v1);
    if(k===0)draw(0,sy,split,sh,x0,y0,Math.max(1,xm-x0+.7),Math.max(1,y1-y0+1.2));
    else draw(split,sy,1-split,sh,xm-.35,y0,Math.max(1,x1-xm+.35),Math.max(1,y1-y0+1.2));
   }
  }

 }
 // Subtly move the torso independently of the feet; no whole-sprite swapping
 // for the eight added animals, and no stretched arms or tongue attacks.
 draw(0,0,1,cut+.018,-w/2,-h,w,h*(cut+.018));
}
