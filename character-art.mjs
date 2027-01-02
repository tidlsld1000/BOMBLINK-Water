import { REF_PLAYER_BOUNDS } from './reference-arena.mjs?v=0963';
import { PLAYER_MOTION_BOUNDS } from './arena-assets-v057.mjs';
import { spriteFrame } from './arena-motion-v057.mjs?v=0926';
import { paintRiggedFrame } from './guardian-rig.mjs?v=0926';

// Keep the original four winter sprites and their original motion atlas.
export const ORIGINAL_COLUMNS=Object.freeze({1:0,3:1,2:2,7:3});
const EXTRA_IDS=[0,4,5,6,8,9,10,11];
const EXTRA_BOUNDS=[
 [49,20,403,439],[470,6,865,435],[931,19,1260,435],[1337,21,1733,447],
 [37,459,408,881],[457,450,856,876],[895,453,1297,881],[1391,462,1730,881]
];
const image=src=>{const i=new Image();i.src=new URL(src,import.meta.url).href;return i;};
const original=image('./winter-characters.webp');
const extra=image('./winter-zodiac-extra-v063.webp');
let motion;
export function prepareMotionArt(){
 if(motion)return;
 motion=new Image();motion.fetchPriority='low';
 motion.src=new URL('./winter-player-motion-v057.webp',import.meta.url).href;
}
function crop(sheet,b){
 if(!sheet.complete||!sheet.naturalWidth||!b)return null;
 return {sheet,sx:b[0],sy:b[1],sw:b[2]-b[0],sh:b[3]-b[1]};
}
function baseFrame(character){
 const col=ORIGINAL_COLUMNS[character];
 if(col!==undefined){
  const offset=Math.round(col*original.naturalWidth/4);
  const [x0,y0,x1,y1]=REF_PLAYER_BOUNDS[col];
  return crop(original,[offset+x0,y0,offset+x1,y1]);
 }
 return crop(extra,EXTRA_BOUNDS[EXTRA_IDS.indexOf(character)]);
}
// Cache the few textured gait / kick phases so a 6v6 frame does not have to
// redraw hundreds of raster strips. Smooth position, lean and bob remain per-frame.
// Reserve the full 17-phase x 12 gait set; kicks cannot evict it.
const gaitCache=new Map(),kickCache=new Map(),GAIT_LIMIT=204,KICK_LIMIT=84,CACHE_HEIGHT=192;
export function guardianRigCacheStats(){
 return {gait:gaitCache.size,kick:kickCache.size,gaitLimit:GAIT_LIMIT,kickLimit:KICK_LIMIT};
}
function paintCachedRig(c,frame,character,h,pose,nativeLeft,kick){
 const moving=pose.state==='walk'||pose.state==='run';
 const extension=Math.round((kick?.extension??0)*8)/8,windup=kick?.windup??0;
 const kicking=!!kick?.active&&(extension>0||windup>0);
 if((!moving&&!kicking)||typeof document==='undefined'){
  paintRiggedFrame(c,frame,character,h,pose,{nativeLeft,kick});return;
 }
 const cache=kicking?kickCache:gaitCache,limit=kicking?KICK_LIMIT:GAIT_LIMIT;
 // Keep a coarse background stride during the kick's recovery. Ordinary
 // running phases remain more finely sampled, and body sway stays continuous.
 const bins=kicking?4:8;
 const leg=moving?Math.round((pose.leg??0)*bins)/bins:0;
 const cacheKey=[character,leg,extension,windup].join(':');
 let entry=cache.get(cacheKey);
 if(!entry){
  const height=CACHE_HEIGHT,width=height*frame.sw/frame.sh,pad=height*.30,bottom=height*.10;
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(width+2*pad);canvas.height=Math.ceil(height+bottom+3);
  const ctx=canvas.getContext('2d'),cx=canvas.width/2,cy=height+2;
  if(!ctx){paintRiggedFrame(c,frame,character,h,pose,{nativeLeft,kick});return;}
  ctx.translate(cx,cy);
  paintRiggedFrame(ctx,frame,character,height,{...pose,state:moving?'run':'idle',leg},{nativeLeft,kick:kicking?{...kick,extension,windup}:null});
  entry={canvas,cx,cy};cache.set(cacheKey,entry);
  if(cache.size>limit)cache.delete(cache.keys().next().value);
 }else{cache.delete(cacheKey);cache.set(cacheKey,entry);}
 const k=h/CACHE_HEIGHT;c.drawImage(entry.canvas,-entry.cx*k,-entry.cy*k,entry.canvas.width*k,entry.canvas.height*k);
}
let warmStarted=false;
export function prepareGuardianRigs(canWork=()=>true){
 if(warmStarted||typeof document==='undefined')return;
 warmStarted=true;
 const target=document.createElement('canvas');target.width=target.height=1;
 const ctx=target.getContext('2d'),jobs=[];if(!ctx)return;
 // Pre-cache the complete gait cycle of every guardian while in menus,
 // avoiding first-movement spikes in a 12-person online match.
 for(let character=0;character<12;character++)for(let i=-8;i<=8;i++)jobs.push({character,leg:i/8});
 const schedule=()=>typeof requestIdleCallback==='function'?requestIdleCallback(work,{timeout:150}):setTimeout(work,25);
 function work(deadline){
  if(!jobs.length)return;
  if(!canWork()){setTimeout(schedule,200);return;}
  for(let i=0;i<3&&jobs.length&&(i===0||!deadline||deadline.timeRemaining()>3);i++){
   const job=jobs.shift(),frame=baseFrame(job.character);
   if(!frame){
    const source=ORIGINAL_COLUMNS[job.character]!==undefined?original:extra;
    if(!source.complete)jobs.push(job);
    break;
   }
   const col=ORIGINAL_COLUMNS[job.character],nativeLeft=col!==undefined&&col>=2;
   paintCachedRig(ctx,frame,job.character,1,{state:'run',leg:job.leg},nativeLeft,null);
  }
  if(jobs.length)schedule();
 }
 schedule();
}
export function paintCharacter(c,p,x,y,h,pose,kick=null){
 const col=ORIGINAL_COLUMNS[p.character];
 // Native left-facing artworks are mirrored to whichever direction is needed.
 const nativeLeft=col!==undefined&&col>=2;
 const attacking=kick?.active&&pose.state!=='shock';
 const facingLeft=attacking?Boolean(p.team):Boolean(p.team)!==Boolean(pose.flip);
 const flip=nativeLeft!==facingLeft;
 // Use the original motion atlas for shock, but the rigged original artwork
 // for all twelve runs and kicks, avoiding abrupt changes of sprite silhouette.
 const shock=col!==undefined&&pose.state==='shock';
 const frame=(shock?spriteFrame(motion,PLAYER_MOTION_BOUNDS,4,3,col,2):null)||baseFrame(p.character);
 if(!frame)return false;
 c.save();c.translate(x+pose.shake+(attacking?(p.team?-1:1)*h*.035*kick.extension:0),y-pose.bob);
 c.rotate(pose.angle+(attacking?(p.team?-1:1)*kick.lean:0));
 c.scale((flip?-1:1)*pose.sx,pose.sy);
 paintCachedRig(c,frame,p.character,h,pose,nativeLeft,attacking?kick:null);
 c.restore();return true;
}
export function portrait(canvas,character){
 if(canvas.dataset.character===String(character))return;
 canvas.dataset.character=String(character);
 const render=()=>{
  if(canvas.dataset.character!==String(character))return;
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height; c.clearRect(0,0,w,h);
  const frame=baseFrame(character);if(!frame)return;
  const scale=Math.min((w-4)/frame.sw,(h-4)/frame.sh);
  c.drawImage(frame.sheet,frame.sx,frame.sy,frame.sw,frame.sh,(w-frame.sw*scale)/2,(h-frame.sh*scale)/2,frame.sw*scale,frame.sh*scale);
 };
 const source=ORIGINAL_COLUMNS[character]!==undefined?original:extra;
 if(source.complete)render();else source.addEventListener('load',render,{once:true});
}
