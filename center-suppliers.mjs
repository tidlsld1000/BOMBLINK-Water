import {roundedPath} from './compat69.mjs?v=0969';
import {drawArenaBreak} from "./arena-break.mjs";
import {SUPPLIER_SCALE,DANCE_FRAMES,danceFrame,clearSupplierFrame,releaseSupplierFrames,supplierFrameStats} from "./supplier-dance.mjs?v=0969";
// Shared timing for authoritative supply events and their presentation.
import {isNewArena} from "./arena-tiles.mjs";
export const CENTER_MAPS=['beach','candy','blossom','space','aqua','desert','sky','volcano'];
const fliesIn=map=>map==='blossom'||isNewArena(map);
export const hasCenterSupplier=map=>CENTER_MAPS.includes(map);
// A single candy or blossom supplier visits every ten seconds.
// Beach keeps the two established companions.
export function centerCompanions(map,kind,row){
 if(!hasCenterSupplier(map))return [];
 const r=Math.max(2.4,Math.min(13.6,row)),id=((kind%4)+4)%4;
 return map==='beach'?[{kind:id,row:r-2.1},{kind:(id+1)%4,row:r+2.1}]:[{kind:id,row:r}];
}
export function centerTiming(map){
 if(map==='sky')return {entry:1.5,hold:1.5,exit:1};
 if(map==='volcano')return {entry:0,hold:2,exit:.5};
 if(map==='desert')return {entry:3.8,hold:3.2,exit:1};
 return fliesIn(map)?{entry:4,hold:2,exit:1}:{entry:.8,hold:2,exit:1};
}
export function centerPhase(map,age){
 const {entry,hold,exit}=centerTiming(map);
 const clamp=n=>Math.max(0,Math.min(1,n));
 if(age< -1e-8||age>=entry+hold+exit)return null;
 age=Math.max(0,age);
 if(age<entry)return {phase:'enter',f:clamp(age/entry),visible:1,wall:1};
 if(age<entry+hold)return {phase:'hold',f:1,age:age-entry,visible:1,wall:1};
 const f=clamp((age-entry-hold)/exit);
 return {phase:'exit',f,visible:1-f,wall:1-f};
}
const sprites={beach:[],candy:[],blossom:[]};
function loadSprites(map){
 if(typeof Image==='undefined'||sprites[map].length)return;
 for(let i=0;i<4;i++){
 const im=new Image();const name='supply-'+map+'-'+i+(map==='beach'?'-v0912.png':'-v084.png');
 const original=globalThis.__bomblinkAsset?.(name)??new URL(name,import.meta.url).href;
 im.decoding='async';im.src=original;
 // Resolve from the module, rather than the current page / invite path.
 im.addEventListener?.('error',()=>{if(!globalThis.__bomblinkAsset)im.src=original+'?v=090';},{once:true});
 sprites[map].push(im);
 }
}
// Prepare the illustration at idle priority, never on a live paint path.
let warmGeneration=0,selectedMap=null,warmMap=null,pendingIdle=null,pendingTimer=null;
function cancelWarm(){
 warmGeneration++;
 if(pendingIdle!==null){globalThis.cancelIdleCallback?.(pendingIdle);pendingIdle=null;}
 if(pendingTimer!==null){clearTimeout(pendingTimer);pendingTimer=null;}
 warmMap=null;
}
export function supplierCacheStats(){
 const maps=Object.fromEntries(Object.entries(sprites).map(([map,images])=>[map,images.reduce((sum,im)=>{const stat=supplierFrameStats(im);return {frames:sum.frames+stat.frames,pixels:sum.pixels+stat.pixels};},{frames:0,pixels:0})]));
 return {selectedMap,warmMap,pending:Number(pendingIdle!==null)+Number(pendingTimer!==null),maps};
}
export function prepareSupplierMap(map,canWarm=()=>true){
 if(typeof document==='undefined'||selectedMap===map)return;
 cancelWarm();
 // Keep only the active map's derived frames. Re-entering a map warms them again.
 for(const [name,images] of Object.entries(sprites))if(name!==map)for(const im of images)releaseSupplierFrames(im);
 selectedMap=map;
 if(!hasCenterSupplier(map)||isNewArena(map))return;
 loadSprites(map);
 warmMap=map;const generation=warmGeneration;
 for(const im of sprites[map]){im.fetchPriority='low';im.decode?.().catch(()=>{});}
 const order=[0,4,8,12,2,6,10,14,1,3,5,7,9,11,13,15];
 let index=0,waiting=0;
 const schedule=()=>{
  if(generation!==warmGeneration)return;
  if(typeof requestIdleCallback==='function')pendingIdle=requestIdleCallback(deadline=>{if(generation!==warmGeneration)return;pendingIdle=null;work(deadline);},{timeout:1000});
  else pendingTimer=setTimeout(()=>{if(generation!==warmGeneration)return;pendingTimer=null;work({timeRemaining:()=>12});},20);
 };
 const retry=()=>{pendingTimer=setTimeout(()=>{if(generation!==warmGeneration)return;pendingTimer=null;schedule();},100);};
 function work(deadline){
  if(generation!==warmGeneration)return;
  if(!canWarm()||(!deadline.didTimeout&&deadline.timeRemaining()<8)){retry();return;}
  const im=sprites[map][index%4];
  if(!im?.complete&&waiting++<300){retry();return;}
  waiting=0;
  if(im?.naturalWidth){const clear=clearSupplierFrame(im);danceFrame(clear,(order[Math.floor(index/4)]+.01)/14);}
  if(++index<4*DANCE_FRAMES)schedule();else warmMap=null;
 }
 schedule();
}
const colors={space:['#82edff','#997dff','#ffc05c'],aqua:['#c7fffe','#61dffd','#ffbbe2'],beach:['#7ceaff','#19a9ea','#d1faff'],candy:['#d58b4c','#f1b763','#ffe3a3'],blossom:['#ffb8d4','#f27cae','#fff0f5']};
const smooth=f=>f*f*(3-2*f);
export const SUPPLIER_SPRITE_HEIGHT=190*SUPPLIER_SCALE;
export const SUPPLIER_MAX_HEIGHT=Object.freeze({beach:320,candy:410,blossom:410,space:410,aqua:410,desert:260});
export const SUPPLIER_IDLE_ALPHA=1;
// Airborne display targets keep the original breach origin on the water,
// but lift the pair into the clear band above the court. Near the back of
// the arena, fit the artwork to the remaining headroom instead of cropping it.
function beachAir(anchor,index=0){
 const y=anchor.airY??Math.min(345+10*index,anchor.y-70);
 return {y,shift:anchor.airShift??(index%2?48:-48)};
}
export function centerVisualPoint(map,buddy,index,project){
 const q=project(map==='beach'?(index%2?14.05:8.95):11.5,buddy.row+.5);
 if(map==='beach'){
  const air=beachAir({...q,airY:Math.min(310+index*8,q.y-70)},index);
  const headroom=(air.y-46)/(SUPPLIER_SPRITE_HEIGHT*1.065);
  return {...q,airY:air.y,airShift:air.shift,scale:Math.min(q.scale,headroom,SUPPLIER_MAX_HEIGHT.beach/SUPPLIER_SPRITE_HEIGHT)};
 }
 const y=320;
 return {...q,...(isNewArena(map)?{x:836}:{}),y,scale:Math.min(q.scale,(y-35)/(SUPPLIER_SPRITE_HEIGHT*1.06),SUPPLIER_MAX_HEIGHT[map]/SUPPLIER_SPRITE_HEIGHT)};
}
export function supplierEntryPose(map,phase,anchor,index=0){
 const {phase:stage,f}=phase,scale=anchor.scale??1;
 if(map==='beach'){
  const air=beachAir(anchor,index),lift=anchor.y-air.y;
  if(stage!=='enter'||f>=1)return {dx:air.shift/scale,dy:-lift/scale,k:1};
  // Spring out of the real water and overshoot the raised dance height,
  // then settle smoothly. No separate splash illustration is added.
  const rise=1-(1-f)**3;
  const extra=30*Math.sin(f*Math.PI);
  return {dx:air.shift*rise/scale,dy:(1-rise)*(SUPPLIER_SPRITE_HEIGHT+35)-(rise*lift+extra)/scale,k:1};
 }
 if(stage!=='enter'||f>=1)return {dx:0,dy:0,k:1};
 const t=smooth(f);
 if(fliesIn(map)){
  const startX=160+index*125,startY=235+index*48;
  const k=.25+.75*t,dy=(startY-anchor.y)*(1-t)/scale-Math.sin(f*Math.PI)*190;
  return {dx:(startX-anchor.x)*(1-t)/scale,dy:Math.max(dy,(SUPPLIER_SPRITE_HEIGHT*k*scale+25-anchor.y)/scale),k};
 }
 const rise=1-(1-f)**2.1;
 return {dx:0,dy:(1-rise)*(SUPPLIER_SPRITE_HEIGHT+35)-Math.sin(f*Math.PI)*36,k:1};
}
// Bounds and the real sprite use the same position during the entire visit.
export function supplierPresentationPose(map,phase,anchor,index=0,elapsed=0,reduced=false){
 const pose=supplierEntryPose(map,phase,anchor,index),scale=anchor.scale??1;
 if(map==='beach'){
  if(phase.phase==='hold'&&!reduced){
   const age=phase.age??0,fade=Math.max(0,Math.min(1,age/.16,(centerTiming(map).hold-age)/.16));
   pose.dy-=12*Math.abs(Math.sin(age*Math.PI*3+index*.65))*fade/scale;
  }else if(phase.phase==='exit')pose.dy-=phase.f*12/scale;
 }else if(phase.phase==='hold')pose.dy=reduced?0:-Math.abs(Math.sin(elapsed*10.4))*18;
 else if(phase.phase==='exit')pose.dy=-phase.f*12;
 return pose;
}
function shard(c,x,y,r,angle,color,kind){
 c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.beginPath();
 if(kind==='beach'){c.ellipse(0,0,r*.55,r,0,0,Math.PI*2);}
 else if(kind==='blossom'){c.ellipse(0,0,r*.45,r,0,0,Math.PI*2);}
 else{c.moveTo(-r,-r*.4);c.lineTo(r*.5,-r);c.lineTo(r,r*.5);c.lineTo(-r*.4,r);c.closePath();}
 c.fill();c.restore();
}
export function drawCenterSupplier(c,map,anchor,monster,elapsed,reduced=false,options={}){
 const phase=centerPhase(map,elapsed-monster.start);if(!phase)return false;
 const {x,y,scale=1}=anchor,{phase:stage,f,visible}=phase,colorset=colors[map];
 const idx=monster.kind%4,im=options.image??sprites[map]?.[idx];
 c.save();c.translate(x,y);c.scale(scale,scale);
 const {dx,dy,k}=supplierPresentationPose(map,phase,anchor,options.index??0,elapsed,reduced);
 // No wall or ground shock on blossom. Petals follow the moving fairy.
 if(stage==='enter'&&fliesIn(map)){
  const n=reduced?10:24;
  c.save();c.globalAlpha=.8*Math.sin(f*Math.PI);
  for(let i=0;i<n;i++){
   const a=i*2.399963,trail=35+(i%8)*15;
   shard(c,dx-trail*k,dy-120*k+Math.sin(a+f*8)*75*k,4+i%6,a+f*3,colorset[i%3],map);
  }
  c.restore();
 }
 if(stage==='exit'&&fliesIn(map)){
  const burst=Math.sin(f*Math.PI);c.save();c.globalAlpha=1-f;
  for(let i=0;i<(reduced?12:42);i++){
   const a=i*2.399963,r=22+(i*37%110);
   shard(c,Math.cos(a)*r*burst,Math.sin(a)*r*.52*burst-22*burst,3+i%5,a+f*3,colorset[i%3],map);
  }
  c.restore();
 }
 c.save();
 if(stage==='enter'&&!fliesIn(map)){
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
  c.rotate(Math.sin(elapsed*5.2)*(map==='beach'?.13:.19));
 }
 if(stage==='exit'){
  // Fragmentation replaces the intact sprite over one second.
  c.globalAlpha=1-f;
 }
 // Either the decoded original or the prepared bitmap can be displayed.
 // Do not hide a ready worker frame just because its HTMLImage is loading.
 const clear=im?clearSupplierFrame(im,false):null;
 const source=clear&&clear.complete!==false&&(clear.naturalWidth||clear.width)?clear:null;
 const sw0=source?.naturalWidth||source?.width,sh0=source?.naturalHeight||source?.height;
 if(source&&sw0&&sh0){
  const h=190,w=h*sw0/sh0;
  if(stage==='exit'){
   // Break the actual sprite into pieces so its colors travel with the burst.
   const cols=7,rows=7,sw=sw0/cols,sh=sh0/rows;
   c.globalAlpha=1-f;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=(j*cols+i)*2.399963,dist=f*f*(14+(i*17+j*31)%39);
    c.save();c.translate(Math.cos(a)*dist,Math.sin(a)*dist*.65+f*f*14);
    c.drawImage(source,i*sw,j*sh,sw,sh,-w/2+i*w/cols,-h+3+j*h/rows,w/cols+.25,h/rows+.25);c.restore();
   }
  }else {
   c.drawImage(stage==='hold'&&!reduced?danceFrame(source,elapsed*1.55,false):source,-w/2,-h+3,w,h);
  }
 }
 c.restore();c.restore();
 return !!(source&&sw0&&sh0);
}

// Bounds are presentation-only. Gameplay objects are painted after this layer.
export function supplierBounds(map,anchor,phase,index=0,elapsed=0,reduced=false){
 const {dx,dy,k}=map==='beach'?supplierPresentationPose(map,phase,anchor,index,elapsed,reduced):supplierEntryPose(map,phase,anchor,index),scale=anchor.scale??1;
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
  for(const r of rects)roundedPath(ctx,r.left-pad,r.top-pad,Math.max(1,r.right-r.left+2*pad),Math.max(1,r.bottom-r.top+2*pad),8+pad);
  ctx.fill();
 }
 ctx.restore();
}
// On the beach, a giant rectangle around every player could erase most of
// both creatures. Only erase the actual flooded tiles; the game then paints
// water/charge outlines, projectiles, player sprites and labels in front.
export function cutBeachWater(ctx,rects){
 const wet=rects.filter(r=>r.kind==='water'&&r.corners?.length===4);
 if(!wet.length)return 0;
 ctx.save();ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=1;ctx.fillStyle='#000';
 ctx.beginPath();
 for(const r of wet){r.corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();}
 ctx.fill();ctx.restore();return wet.length;
}
// Gameplay is drawn above this separate transparent layer.
export function drawCenterEvent(c,{layer,map,monster,elapsed,row,project,art,rect,reduced=false,combatRects=[],images}){
 if(!monster||!hasCenterSupplier(map))return null;
 const phase=centerPhase(map,elapsed-monster.start);if(!phase)return null;
 const entries=centerCompanions(map,monster.kind,monster.row??row??9)
  .map((buddy,index)=>({buddy,index,anchor:centerVisualPoint(map,buddy,index,project)}));
 const bounds=entries.map(e=>supplierBounds(map,e.anchor,phase,e.index,elapsed,reduced));
 const cutouts=map==='beach'?combatRects.filter(r=>r.kind==='water'&&bounds.some(b=>combatIntersects(b,r))):supplierCutouts(bounds,combatRects);
 const ctx=layer.getContext('2d');
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,layer.width,layer.height);
 ctx.setTransform(layer.width/1672,0,0,layer.height/941,0,0);
 let drawn=0;
 for(const {buddy,index,anchor} of entries){
  const args={map,row:buddy.row,phase,project,art,rect,reduced};

  if(drawCenterSupplier(ctx,map,anchor,{...monster,kind:buddy.kind},elapsed,reduced,{index,image:images?.[buddy.kind]}))drawn++;

 }
 if(map==='beach')cutBeachWater(ctx,cutouts);else cutSupplierForCombat(ctx,cutouts);
 c.save();c.globalAlpha=SUPPLIER_IDLE_ALPHA;c.drawImage(layer,0,0,1672,941);c.restore();
 return {count:entries.length,drawn,alpha:SUPPLIER_IDLE_ALPHA,cutouts:cutouts.length};
}
