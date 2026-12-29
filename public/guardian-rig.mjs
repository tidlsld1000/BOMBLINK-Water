import {gaitProfile} from './arena-motion-v057.mjs?v=0926';
// Normalized joints measured from the original 12 guardian illustrations.
// Each row: waist cut, left/right leg separation, left hip, right hip.
// Legs are animated from the original textured art, never recolored or replaced.
export const GUARDIAN_RIGS=Object.freeze([
 [.79,.51,.36,.67], // rat
 [.77,.55,.40,.68], // ox
 [.78,.50,.34,.66], // tiger
 [.80,.54,.40,.68], // rabbit
 [.79,.57,.42,.72], // dragon
 [.73,.53,.40,.67], // snake (coiled tail)
 [.76,.57,.39,.72], // horse
 [.79,.50,.34,.66], // sheep
 [.78,.53,.36,.68], // monkey
 [.79,.57,.39,.69], // rooster
 [.80,.56,.42,.72], // dog
 [.78,.52,.34,.67], // pig
]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
export function kickMotion(phase,charging=false,reduced=false){
 if(reduced)return {active:false,extension:0,windup:0,lean:0};
 if(phase!==null&&phase!==undefined&&phase>=0&&phase<1){
  const t=phase*.7;
  // Contact is at release; a very short extension and a longer follow-through.
  const extension=t<.085?.72+.28*smooth(t/.085):1-smooth((t-.085)/.45);
  if(extension>0)return {active:true,extension,windup:0,lean:-.095*extension};
 }
 return {active:charging,extension:0,windup:charging?.48:0,lean:charging?.04:0};
}
export function limbAngles(character,pose,kick){
 const stride=pose.state==='walk'||pose.state==='run' ? (pose.leg||0):0;
 const [,amplitude]=gaitProfile(character);
 const extension=kick?.extension??0,windup=kick?.windup??0;
 // Positive rotation moves a downward-pointing foot backwards in canvas space.
 const fore=-amplitude*stride*(1-extension)-1.22*extension+.48*windup;
 const hind=amplitude*stride*(1-extension)+.19*extension-.12*windup;
 return {fore,hind,extension,windup,foreLift:Math.max(0,stride)*(1-extension),hindLift:Math.max(0,-stride)*(1-extension)};
}
export function shotPresentation(s,extraTime=0){
 const progress=clamp(s.steps+(s.clock+Math.max(0,extraTime))/.065,0,s.distance);
 const f=clamp(progress/Math.max(1,s.distance),0,1);
 const toe=.38*(1-f),blend=1-smooth(progress/2);
 const startX=s.launch?s.targetX-s.dx*s.distance:s.x,startY=s.targetY??s.y;
 const dx=s.launch?(s.launch.x-startX)*blend:0,dy=s.launch?(s.launch.y-startY)*blend:0;
 return {x:s.x+.5+s.dx*(progress-s.steps+toe)+dx,y:s.y+.5+.25*(1-f)+dy,arc:Math.sin(f*Math.PI),progress:f};
}
// Draw alternating textured legs with a continuous lower-body deformation.
// The torso overlaps the joints to avoid a visible seam. Snake anatomy uses
// a coiled-tail wave and a tail sweep instead of drawing imaginary feet.
export function paintRiggedFrame(c,frame,character,h,pose,{nativeLeft=false,kick}={}){
 const [cut,split]=GUARDIAN_RIGS[character];
 const w=h*frame.sw/frame.sh;
 const angles=limbAngles(character,pose,kick);
 const moving=pose.state==='walk'||pose.state==='run';
 const active=moving||!!kick?.active;
 const draw=(sx,sy,sw,sh,x,y,dw,dh)=>c.drawImage(frame.sheet,frame.sx+sx*frame.sw,frame.sy+sy*frame.sh,sw*frame.sw,sh*frame.sh,x,y,dw,dh);
 if(!active){draw(0,0,1,1,-w/2,-h,w,h);return;}
 if(character===5){
  const wave=(moving?pose.leg*.17*(1-angles.extension):0);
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
  const lifts=frontIndex===0?[angles.foreLift,angles.hindLift]:[angles.hindLift,angles.foreLift];
  // A continuous textured mesh gives each leg a different swing and lift,
  // but blends through the hips, coat and tail so no cut-out edges appear.
  // The mesh is cached by character-art; it is not rebuilt every frame.
  const cols=6,rows=10,shoulder=.46;
  const [,,footLift,,armSwing]=gaitProfile(character);
  const armStride=(pose.leg??0)*(1-angles.extension);
  function point(u,v){
   const blend=smooth((u-(split-.34))/.68);
   // Separate the shoulder/arm band from the lower rig and keep the same
   // source pixels at their shared seam. Neutral torso and face stay intact.
   const y=v<=.5?shoulder+(cut-shoulder)*v*2:cut+(1-cut)*(v-.5)*2;
   const limb=Math.max(0,(v-.5)*2),t=limb*limb;
   const angle=anglesBySide[0]*(1-blend)+anglesBySide[1]*blend;
   const lift=lifts[0]*(1-blend)+lifts[1]*blend;
   const ox=-w/2+u*w,oy=-h+y*h;
   const band=v<.5?Math.sin(v*2*Math.PI)**2:0;
   const edge=Math.abs(2*u-1),side=2*blend-1;
   const arm=armStride*armSwing*band*edge;
   return {ox,oy,x:ox-Math.sin(angle)*dir*Math.min(h*.19,w*.19)*t-dir*w*arm*side,
    y:oy-h*(lift*footLift+Math.abs(Math.sin(angle))*.012)*t+h*arm*side*.4};
  }
  function triangle(a,b,d){
   const u=b.ox-a.ox,v=b.oy-a.oy,r=d.ox-a.ox,s=d.oy-a.oy,det=u*s-v*r;
   if(!det)return;
   const ax=((b.x-a.x)*s-(d.x-a.x)*v)/det,bx=((b.y-a.y)*s-(d.y-a.y)*v)/det;
   const cx=((d.x-a.x)*u-(b.x-a.x)*r)/det,dx=((d.y-a.y)*u-(b.y-a.y)*r)/det;
   const ex=a.x-ax*a.ox-cx*a.oy,ey=a.y-bx*a.ox-dx*a.oy;
   c.save();c.beginPath();
   const mx=(a.x+b.x+d.x)/3,my=(a.y+b.y+d.y)/3;
   for(const [i,q] of [a,b,d].entries()){
    // A subpixel overlap avoids antialias gaps between neighboring triangles.
    const k=.55/Math.max(1,Math.hypot(q.x-mx,q.y-my)),x=q.x+(q.x-mx)*k,y=q.y+(q.y-my)*k;
    if(i)c.lineTo(x,y);else c.moveTo(x,y);
   }
   c.closePath();c.clip();c.transform(ax,bx,cx,dx,ex,ey);
   draw(0,shoulder,1,1-shoulder,-w/2,-h+shoulder*h,w,(1-shoulder)*h);
   c.restore();
  }
  if(typeof c.transform==='function'&&typeof c.clip==='function'){
   const mesh=Array.from({length:rows+1},(_,j)=>Array.from({length:cols+1},(_,i)=>point(i/cols,j/rows)));
   const triangles=[];
   for(let j=rows-1;j>=0;j--)for(let i=0;i<cols;i++){
    const a=mesh[j][i],b=mesh[j][i+1],d=mesh[j+1][i],e=mesh[j+1][i+1];
    triangles.push([a,b,d],[b,e,d]);
   }
   const area=(a,b,d,original=false)=>{
    const x=original?'ox':'x',y=original?'oy':'y';
    return (b[x]-a[x])*(d[y]-a[y])-(d[x]-a[x])*(b[y]-a[y]);
   };
   // Guard very narrow sprites and the most extreme lifts. Soften the entire
   // deformation together, not individual triangles, to preserve shared seams.
   // This runs on cache misses only and ensures a positive Jacobian.
   let retries=0;
   while(triangles.some(([a,b,d])=>area(a,b,d)<area(a,b,d,true)*.16)){
    const k=++retries>=8?0:.80;
    for(const row of mesh)for(const q of row){q.x=q.ox+(q.x-q.ox)*k;q.y=q.oy+(q.y-q.oy)*k;}
   }
   for(const t of triangles)triangle(...t);
  }else{
   // Minimal mock contexts used by unit tests; real Canvas uses the mesh.
   for(const k of [0,1]){
    const sx=k?split:0,sw=k?1-split:split,q=point(k?1:0,1);
    draw(sx,cut,sw,1-cut,-w/2+sx*w+(q.x-q.ox)*.5,-h+cut*h,sw*w,(1-cut)*h);
   }
  }
 }
 // Preserve the face and top of the torso; no whole-sprite swapping
 // for the eight added animals, and no stretched arms or tongue attacks.
 const top=character===5||typeof c.transform!=='function'||typeof c.clip!=='function'?cut+.034:.46+.008;
 draw(0,0,1,top,-w/2,-h,w,h*top);
}
