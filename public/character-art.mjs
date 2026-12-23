import { REF_PLAYER_BOUNDS } from './reference-arena.mjs?v=057';
import { PLAYER_MOTION_BOUNDS } from './arena-assets-v057.mjs';
import { spriteFrame, paintMotionFrame } from './arena-motion-v057.mjs';

// Keep the original four winter sprites and their original motion atlas.
export const ORIGINAL_COLUMNS=Object.freeze({1:0,3:1,2:2,7:3});
const EXTRA_IDS=[0,4,5,6,8,9,10,11];
const EXTRA_BOUNDS=[
 [49,20,403,439],[470,6,865,435],[931,19,1260,435],[1337,21,1733,447],
 [37,459,408,881],[457,450,856,876],[895,453,1297,881],[1391,462,1730,881]
];
const image=src=>{const i=new Image();i.src=new URL(src,import.meta.url).href;return i;};
const original=image('./winter-characters.png');
const extra=image('./winter-zodiac-extra-v063.png');
const motion=image('./winter-player-motion-v057.png');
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
export function paintCharacter(c,p,x,y,h,pose,throwAngle=0){
 const col=ORIGINAL_COLUMNS[p.character];
 // The original ox and rabbit face right; tiger and sheep face left.
 const nativeLeft=col!==undefined&&col>=2;
 const flip=Boolean(pose.flip)!==(nativeLeft!==Boolean(p.team));
 if(col!==undefined&&pose.row>=0){
  const frame=spriteFrame(motion,PLAYER_MOTION_BOUNDS,4,3,col,pose.row);
  if(paintMotionFrame(c,frame,x,y,h,{...pose,flip,angle:pose.angle+throwAngle}))return true;
 }
 const frame=baseFrame(p.character);
 if(!frame)return false;
 const w=h*frame.sw/frame.sh;
 c.save();c.translate(x+pose.shake,y-pose.bob);c.rotate(pose.angle+throwAngle);
 c.scale((flip?-1:1)*pose.sx,pose.sy);
 c.drawImage(frame.sheet,frame.sx,frame.sy,frame.sw,frame.sh,-w/2,-h,w,h);c.restore();
 return true;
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
