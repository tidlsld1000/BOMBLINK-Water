// Deform the illustrated limbs in a small textured mesh. Cache a short
// sequence per image so the game loop only draws a single bitmap per frame.
const cache=new WeakMap();
const canCanvas=()=>typeof document!=='undefined'||typeof OffscreenCanvas!=='undefined';
function makeCanvas(w,h){
 const canvas=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(w,h);
 canvas.width=w;canvas.height=h;return canvas;
}
export const SUPPLIER_SCALE=4;
export const DANCE_FRAMES=16;
export const SUPPLIER_FRAME_MAX=512;
const clamp=v=>Math.max(0,Math.min(1,v));
export function danceVertex(u,v,phase){
 const side=Math.sign(u-.5),arm=clamp((Math.abs(u-.5)-.19)/.28)*Math.sin(Math.PI*clamp((v-.12)/.72));
 const leg=clamp((v-.67)/.29),beat=phase*Math.PI*2;
 // Opposite arms and feet alternate. The outer wings flutter faster.
 return [
  u+side*arm*.075*Math.sin(beat*2+side*.8)+leg*side*.065*Math.sin(beat),
  v-arm*.22*Math.sin(beat+side*.95)+leg*.14*Math.sin(beat+side*1.8)
 ];
}
function triangle(c,im,s,d){
 const [p,q,r]=s,[a,b,e]=d,den=(q[0]-p[0])*(r[1]-p[1])-(r[0]-p[0])*(q[1]-p[1]);
 if(!den)return;
 const m11=((b[0]-a[0])*(r[1]-p[1])-(e[0]-a[0])*(q[1]-p[1]))/den;
 const m21=((e[0]-a[0])*(q[0]-p[0])-(b[0]-a[0])*(r[0]-p[0]))/den;
 const m12=((b[1]-a[1])*(r[1]-p[1])-(e[1]-a[1])*(q[1]-p[1]))/den;
 const m22=((e[1]-a[1])*(q[0]-p[0])-(b[1]-a[1])*(r[0]-p[0]))/den;
 const tx=a[0]-m11*p[0]-m21*p[1],ty=a[1]-m12*p[0]-m22*p[1];
 const cx=(a[0]+b[0]+e[0])/3,cy=(a[1]+b[1]+e[1])/3;
 c.save();c.beginPath();
 for(const [i,z] of d.entries()){
  const dx=z[0]-cx,dy=z[1]-cy,len=Math.hypot(dx,dy)||1;
  const x=z[0]+dx/len*.45,y=z[1]+dy/len*.45;i?c.lineTo(x,y):c.moveTo(x,y);
 }
 c.closePath();c.clip();c.transform(m11,m12,m21,m22,tx,ty);c.drawImage(im,0,0);c.restore();
}
// Enhance the supplied transparent artwork once, keeping the alpha channel.
const clarityCache=new WeakMap();
export function clearSupplierFrame(im,generate=true){
 if(!im)return im;
 if(clarityCache.has(im))return clarityCache.get(im);
 if(!canCanvas()||!(im.naturalWidth||im.width)||im.complete===false)return im;
 if(!generate)return im;
 const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height,scale=Math.min(1,SUPPLIER_FRAME_MAX/Math.max(w,h));
 const canvas=makeCanvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
 const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(im,0,0,canvas.width,canvas.height);
 try{
  const pixels=c.getImageData(0,0,canvas.width,canvas.height),d=pixels.data;
  for(let i=0;i<d.length;i+=4){
   if(!d[i+3])continue;
   const l=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];
   for(let k=0;k<3;k++)d[i+k]=Math.max(0,Math.min(255,128+(l+(d[i+k]-l)*1.09-128)*1.12));
  }
  c.putImageData(pixels,0,0);
 }catch{clarityCache.set(im,im);return im;}
 clarityCache.set(im,canvas);return canvas;
}
export function danceFrame(im,time,generate=true){
 if(!im||im.complete===false||!(im.naturalWidth||im.width)||!canCanvas())return im;
 let frames=cache.get(im);if(!frames){frames=[];cache.set(im,frames);}
 const index=Math.floor(Math.max(0,time)*14)%DANCE_FRAMES;
 if(frames[index])return frames[index];
 if(!generate){
  for(let d=1;d<DANCE_FRAMES;d++){
   const near=frames[(index+d)%DANCE_FRAMES]??frames[(index-d+DANCE_FRAMES)%DANCE_FRAMES];
   if(near)return near;
  }
  return im;
 }
 const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height,canvas=makeCanvas(w,h);
 const c=canvas.getContext('2d'),cols=8,rows=10;
 // Leave the source dimensions unchanged for stable placement.
 const point=(i,j)=>[i*w/cols,j*h/rows];
 const dest=(i,j)=>{const [u,v]=danceVertex(i/cols,j/rows,index/DANCE_FRAMES);return [u*w,v*h];};
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  triangle(c,im,[point(i,j),point(i+1,j),point(i,j+1)],[dest(i,j),dest(i+1,j),dest(i,j+1)]);
  triangle(c,im,[point(i+1,j),point(i+1,j+1),point(i,j+1)],[dest(i+1,j),dest(i+1,j+1),dest(i,j+1)]);
 }
 frames[index]=canvas;return canvas;
}

// Install frames produced off the main thread. The existing local cache and
// low-cost fallback remain available when OffscreenCanvas is unsupported.
export function installSupplierClear(im,bitmap){clarityCache.set(im,bitmap);}
export function installSupplierDance(im,index,bitmap){
 const clear=clarityCache.get(im)??im;
 let frames=cache.get(clear);if(!frames){frames=[];cache.set(clear,frames);}
 frames[index]=bitmap;
}

// Drop only derived artwork, never the original sprite. A map change releases
// both the enhanced image and all of its animated frames immediately.
export function releaseSupplierFrames(im){
 const clear=clarityCache.get(im);
 const release=source=>{
  const frames=cache.get(source);
  if(frames){for(const frame of frames){if(!frame)continue;if(typeof frame.close==='function')frame.close();else{frame.width=1;frame.height=1;}}cache.delete(source);}
 };
 release(im);
 if(clear&&clear!==im){release(clear);if(typeof clear.close==='function')clear.close();else{clear.width=1;clear.height=1;}}
 clarityCache.delete(im);
}
export function supplierFrameStats(im){
 const clear=clarityCache.get(im),frames=[...(cache.get(im)??[]),...(clear&&clear!==im?cache.get(clear)??[]:[])].filter(Boolean);
 const surfaces=clear&&clear!==im?[clear,...frames]:frames;
 return {frames:frames.length,pixels:surfaces.reduce((n,c)=>n+c.width*c.height,0)};
}
