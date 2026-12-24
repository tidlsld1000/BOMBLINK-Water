import {drawArenaBreak} from './arena-break.mjs?v=085';
import {SUPPLIER_SCALE,DANCE_FRAMES,danceFrame,clearSupplierFrame,installSupplierClear,installSupplierDance} from './supplier-dance.mjs?v=088';
// Shared timing for authoritative supply events and their presentation.
export const CENTER_MAPS=['beach','candy','blossom'];
export const hasCenterSupplier=map=>CENTER_MAPS.includes(map);
// A single candy or blossom supplier visits every ten seconds.
// Beach keeps the two established companions.
export function centerCompanions(map,kind,row){
 if(!hasCenterSupplier(map))return [];
 const r=Math.max(2.4,Math.min(13.6,row)),id=((kind%4)+4)%4;
 return map==='beach'?[{kind:id,row:r-2.1},{kind:(id+1)%4,row:r+2.1}]:[{kind:id,row:r}];
}
export function centerTiming(map){
 return map==='blossom'?{entry:4,hold:2,exit:1}:{entry:.8,hold:2,exit:1};
}
export function centerPhase(map,age){
 const {entry,hold,exit}=centerTiming(map);
 const clamp=n=>Math.max(0,Math.min(1,n));
 if(age<0||age>=entry+hold+exit)return null;
 if(age<entry)return {phase:'enter',f:clamp(age/entry),visible:1,wall:1};
 if(age<entry+hold)return {phase:'hold',f:1,visible:1,wall:1};
 const f=clamp((age-entry-hold)/exit);
 return {phase:'exit',f,visible:1-f,wall:1-f};
}
const sprites={beach:[],candy:[],blossom:[]};
if(typeof Image!=='undefined')for(const map of CENTER_MAPS)for(let i=0;i<4;i++){
 const im=new Image();const name='supply-'+map+'-'+i+'-v084.png';im.src=globalThis.__bomblinkAsset?.(name)??name;sprites[map].push(im);
}
// Prepare the illustration at idle priority, never on a live paint path.
let warmGeneration=0,prepared=new Set(),warmMap=null,warmWorker=null;
export function prepareSupplierMap(map,canWarm=()=>true){
 if(typeof document==='undefined'||warmMap===map)return;
 warmWorker?.terminate();warmWorker=null;
 if(!hasCenterSupplier(map)||prepared.has(map)){warmGeneration++;warmMap=null;return;}
 warmMap=map;const generation=++warmGeneration;
 const order=[0,4,8,12,2,6,10,14,1,3,5,7,9,11,13,15];
 function fallback(){
  if(generation!==warmGeneration)return;
  let index=0;
  const schedule=fn=>{if(typeof requestIdleCallback==='function')requestIdleCallback(fn,{timeout:1000});else setTimeout(()=>fn({timeRemaining:()=>12}),20);};
  function work(deadline){
   if(generation!==warmGeneration)return;
   if(!canWarm()||deadline.timeRemaining()<8){setTimeout(()=>schedule(work),100);return;}
   const im=sprites[map][index%4];
   if(!im?.complete){setTimeout(()=>schedule(work),100);return;}
   if(im.naturalWidth){const clear=clearSupplierFrame(im);danceFrame(clear,(order[Math.floor(index/4)]+.01)/14);}
   if(++index<4*DANCE_FRAMES)schedule(work);else{prepared.add(map);warmMap=null;}
  }
  schedule(work);
 }
 if(typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&typeof createImageBitmap==='function'){
  try{
   const worker=new Worker(new URL('./supplier-dance-worker.mjs?v=088',import.meta.url),{type:'module'});warmWorker=worker;
   const failed=()=>{if(generation!==warmGeneration||warmWorker!==worker)return;worker.terminate();warmWorker=null;fallback();};
   worker.onerror=failed;
   worker.onmessage=({data})=>{
    if(generation!==warmGeneration)return;
    if(data.type==='error'){failed();return;}
    if(data.type==='done'){worker.terminate();warmWorker=null;prepared.add(map);warmMap=null;return;}
    const im=sprites[map][data.id];
    if(data.type==='clear')installSupplierClear(im,data.bitmap);
    if(data.type==='frame')installSupplierDance(im,data.index,data.bitmap);
   };
   worker.postMessage({urls:sprites[map].map(im=>im.src),order});return;
  }catch{}
 }
 fallback();
}
const colors={beach:['#7ceaff','#19a9ea','#d1faff'],candy:['#d58b4c','#f1b763','#ffe3a3'],blossom:['#ffb8d4','#f27cae','#fff0f5']};
const smooth=f=>f*f*(3-2*f);
export const SUPPLIER_SPRITE_HEIGHT=190*SUPPLIER_SCALE;
export const SUPPLIER_MAX_HEIGHT=Object.freeze({beach:320,candy:410,blossom:410});
export const SUPPLIER_IDLE_ALPHA=1;
// Presentation coordinates only: beach creatures surface in the real water,
// immediately alongside the divider, while the authoritative drop cells stay put.
export function centerVisualPoint(map,buddy,index,project){
 const q=project(map==='beach'?(index%2?14.05:8.95):11.5,buddy.row+.5);
 // Perspective-fit the enormous figures so their heads stay in the scene.
 return {...q,scale:Math.min(q.scale,(q.y-35)/(SUPPLIER_SPRITE_HEIGHT*1.06),SUPPLIER_MAX_HEIGHT[map]/SUPPLIER_SPRITE_HEIGHT)};
}
export function supplierEntryPose(map,phase,anchor,index=0){
 const {phase:stage,f}=phase;
 if(stage!=='enter'||f>=1)return {dx:0,dy:0,k:1};
 const t=smooth(f),scale=anchor.scale??1;
 if(map==='blossom'){
  // Fly in from the left sky. The scale grows continuously from 1/4 to 1.
  const startX=160+index*125,startY=235+index*48;
  const k=.25+.75*t,dy=(startY-anchor.y)*(1-t)/scale-Math.sin(f*Math.PI)*190;
  return {dx:(startX-anchor.x)*(1-t)/scale,dy:Math.max(dy,(SUPPLIER_SPRITE_HEIGHT*k*scale+25-anchor.y)/scale),k};
 }
 // Begin completely below the floor; the rising body is revealed by its
 // surface clip. Fast breach, then deceleration into the dance.
 const rise=1-(1-f)**2.1;
 return {dx:0,dy:(1-rise)*(SUPPLIER_SPRITE_HEIGHT+35)-Math.sin(f*Math.PI)*36,k:1};
}
function shard(c,x,y,r,angle,color,kind){
 c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.beginPath();
 if(kind==='beach'){c.ellipse(0,0,r*.55,r,0,0,Math.PI*2);}
 else if(kind==='blossom'){c.ellipse(0,0,r*.45,r,0,0,Math.PI*2);}
 else{c.moveTo(-r,-r*.4);c.lineTo(r*.5,-r);c.lineTo(r,r*.5);c.lineTo(-r*.4,r);c.closePath();}
 c.fill();c.restore();
}
export function drawCenterSupplier(c,map,anchor,monster,elapsed,reduced=false,options={}){
 const phase=centerPhase(map,elapsed-monster.start);if(!phase)return;
 const {x,y,scale=1}=anchor,{phase:stage,f,visible}=phase,colorset=colors[map];
 const idx=monster.kind%4,im=options.image??sprites[map]?.[idx];
 c.save();c.translate(x,y);c.scale(scale,scale);
 let {dx,dy,k}=supplierEntryPose(map,phase,anchor,options.index??0);
 if(stage==='hold')dy=reduced?0:-Math.abs(Math.sin(elapsed*10.4))*18;
 else if(stage==='exit')dy=-f*12;
 // No wall or ground shock on blossom. Petals follow the moving fairy.
 if(stage==='enter'&&map==='blossom'){
  const n=reduced?10:24;
  c.save();c.globalAlpha=.8*Math.sin(f*Math.PI);
  for(let i=0;i<n;i++){
   const a=i*2.399963,trail=35+(i%8)*15;
   shard(c,dx-trail*k,dy-120*k+Math.sin(a+f*8)*75*k,4+i%6,a+f*3,colorset[i%3],map);
  }
  c.restore();
 }
 if(stage==='exit'&&map!=='beach'){
  const burst=Math.sin(f*Math.PI);c.save();c.globalAlpha=1-f;
  for(let i=0;i<(reduced?12:42);i++){
   const a=i*2.399963,r=22+(i*37%110);
   shard(c,Math.cos(a)*r*burst,Math.sin(a)*r*.52*burst-22*burst,3+i%5,a+f*3,colorset[i%3],map);
  }
  c.restore();
 }
 c.save();
 if(stage==='enter'&&map!=='blossom'){
  // The actual ground lip is the lower edge of the opening. The
  // character is never pasted over the surface before it emerges.
  c.beginPath();c.moveTo(-1000,-1400);c.lineTo(1000,-1400);
  c.lineTo(1000,-4);c.lineTo(180,-4);
  c.quadraticCurveTo(0,map==='beach'?40:20,-180,-4);
  c.lineTo(-1000,-4);c.closePath();c.clip();
 }
 c.translate(dx,dy);
 c.scale(k*SUPPLIER_SCALE,k*SUPPLIER_SCALE);
 if(stage==='hold'&&!reduced){
  // Rotate about the feet and shift the body to the beat.
  c.translate(Math.sin(elapsed*5.2)*12,0);
  c.rotate(Math.sin(elapsed*5.2)*.19);
 }
 if(stage==='exit'){
  // Fragmentation replaces the intact sprite over one second.
  c.globalAlpha=1-f;
 }
 if(im&&im.complete!==false&&im.naturalWidth){
  const h=190,w=h*im.naturalWidth/im.naturalHeight;
  if(stage==='exit'){
   // Break the actual sprite into pieces so its colors travel with the burst.
   const cols=7,rows=7,sw=im.naturalWidth/cols,sh=im.naturalHeight/rows;
   c.globalAlpha=1-f;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=(j*cols+i)*2.399963,dist=f*f*(14+(i*17+j*31)%39);
    c.save();c.translate(Math.cos(a)*dist,Math.sin(a)*dist*.65+f*f*14);
    c.drawImage(im,i*sw,j*sh,sw,sh,-w/2+i*w/cols,-h+3+j*h/rows,w/cols+.25,h/rows+.25);c.restore();
   }
  }else {
   const clear=clearSupplierFrame(im,false);
   c.drawImage(stage==='hold'&&!reduced?danceFrame(clear,elapsed*1.55,false):clear,-w/2,-h+3,w,h);
  }
 }
 c.restore();c.restore();
}

// Bounds are presentation-only. Gameplay objects are painted after this layer.
export function supplierBounds(map,anchor,phase,index=0){
 const {dx,dy,k}=supplierEntryPose(map,phase,anchor,index),scale=anchor.scale??1;
 const x=anchor.x+dx*scale,y=anchor.y+dy*scale,h=SUPPLIER_SPRITE_HEIGHT*scale*k;
 const half=h*.64+25;
 const body={left:x-half,right:x+half,top:y-h-30,bottom:Math.min(y+25,anchor.y+35)};
 if(map==='candy')return {left:Math.min(body.left,anchor.x-215),right:Math.max(body.right,anchor.x+215),
  top:Math.min(body.top,anchor.y-130),bottom:Math.max(body.bottom,anchor.y+95)};
 return body;
}
export function combatIntersects(a,b){return a.left<=b.right&&a.right>=b.left&&a.top<=b.bottom&&a.bottom>=b.top;}
// Cut only around interactive objects. The rest of the illustration stays
// fully opaque, including during combat elsewhere on the court.
export function supplierCutouts(bounds,combatRects=[],padding=8){
 return combatRects.map(r=>({left:r.left-padding,right:r.right+padding,top:r.top-padding,bottom:r.bottom+padding}))
  .filter(r=>bounds.some(b=>combatIntersects(b,{left:r.left-16,right:r.right+16,top:r.top-16,bottom:r.bottom+16})));
}
export function cutSupplierForCombat(ctx,rects){
 ctx.save();ctx.globalCompositeOperation='destination-out';
 // The solid center preserves a completely readable player or water tile.
 // A soft edge prevents a hard rectangular hole in the decoration.
 // Multiple soft contours approximate the feather without costly blur
 // passes over the whole supplier layer. Overlapping tiles use one path.
 ctx.fillStyle='#000';ctx.shadowBlur=0;
 if(rects.length)for(const [pad,alpha] of [[10,.16],[6,.26],[3,.46],[0,1]]){
  ctx.globalAlpha=alpha;ctx.beginPath();
  for(const r of rects)ctx.roundRect(r.left-pad,r.top-pad,Math.max(1,r.right-r.left+2*pad),Math.max(1,r.bottom-r.top+2*pad),8+pad);
  ctx.fill();
 }
 ctx.restore();
}
// Gameplay is drawn above this separate transparent layer.
export function drawCenterEvent(c,{layer,map,monster,elapsed,row,project,art,rect,reduced=false,combatRects=[],images}){
 if(!monster||!hasCenterSupplier(map))return null;
 const phase=centerPhase(map,elapsed-monster.start);if(!phase)return null;
 const entries=centerCompanions(map,monster.kind,monster.row??row??9)
  .map((buddy,index)=>({buddy,index,anchor:centerVisualPoint(map,buddy,index,project)}));
 const cutouts=supplierCutouts(entries.map(e=>supplierBounds(map,e.anchor,phase,e.index)),combatRects);
 const ctx=layer.getContext('2d');
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,layer.width,layer.height);
 ctx.setTransform(layer.width/1672,0,0,layer.height/941,0,0);
 for(const {buddy,index,anchor} of entries){
  const args={map,row:buddy.row,phase,project,art,rect,reduced};
  if(map==='candy')drawArenaBreak(ctx,args);
  drawCenterSupplier(ctx,map,anchor,{...monster,kind:buddy.kind},elapsed,reduced,{index,image:images?.[buddy.kind]});
  if(map==='candy')drawArenaBreak(ctx,{...args,front:true});
 }
 cutSupplierForCombat(ctx,cutouts);
 c.save();c.globalAlpha=SUPPLIER_IDLE_ALPHA;c.drawImage(layer,0,0,1672,941);c.restore();
 return {count:entries.length,alpha:SUPPLIER_IDLE_ALPHA,cutouts:cutouts.length};
}
