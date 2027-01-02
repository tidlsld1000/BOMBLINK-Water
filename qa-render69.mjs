// Optional offline visual smoke test, using the actual map art / drawing code.
// npm install @napi-rs/canvas sharp (development only); no browser/runtime dependency.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {createCanvas,Image}=require('@napi-rs/canvas');
const asset=name=>new URL(name,import.meta.url);
class LocalImage extends Image{
 set src(source){const uri=new URL(source,import.meta.url);uri.search='';super.src=readFileSync(fileURLToPath(uri));}
}
globalThis.Image=LocalImage;
let fallback=false;
function canvas(w=300,h=150){
 const c=createCanvas(w,h);
 if(fallback)Object.defineProperty(c.getContext('2d'),'roundRect',{value:undefined,configurable:true});
 return c;
}
globalThis.document={createElement(tag){assert.equal(tag,'canvas');return canvas();}};
const loadedAssets=new Map();
const load=name=>{const image=loadedAssets.get(name);assert.ok(image?.width&&image?.height,name);return image;};
const [{ZodiacGame,ARENA_MAPS},{prepareWorld,worldReady,worldCrew,paintTerrain,paintWorld},{REF_WIDTH:W,REF_HEIGHT:H,VILLAGE_ART_RECTS,referencePoint,drawReferenceWater,teamBalloon,drawReferenceMonster},{prepareResort,drawResort,discharge,startled},{paintInferno},{drawVillageAccumulation},{drawReferenceSideSnow},{drawVillageAccumulation:themed},{drawCandySugarAccumulation,drawCandyBalloons,drawVillageDrift},{drawCandyForest},{drawCenterEvent,centerTiming},{prepareMotionArt,paintCharacter},{guardianMotion},{guardianHeight},{accumulationProgress,finaleDuration},{roundedPath}]=await Promise.all([
 import('./zodiac-engine.mjs?v=0969'),import('./arena-worlds.mjs?v=0969'),import('./reference-arena.mjs?v=0969'),import('./resort-finale.mjs?v=0969'),
 import('./realms.mjs?v=0969'),import('./winter.mjs?v=0969'),import('./arena-finish-v058.mjs'),import('./village-accumulation.mjs?v=088'),
 import('./village-arenas.mjs?v=0969'),import('./candy-supply.mjs?v=0932'),import('./center-suppliers.mjs?v=0969'),import('./character-art.mjs?v=0969'),
 import('./arena-motion-v057.mjs?v=0926'),import('./balloon-contact.mjs?v=0969'),import('./effect-timing.mjs?v=0969'),import('./compat69.mjs?v=0969')
]);
const manifest=JSON.parse(readFileSync(asset('release-manifest.json'),'utf8'));
const secondaryDecoder=[];
for(const name of manifest.images){
 const image=new LocalImage();image.onerror=()=>{};image.src=asset(name).href;
 if(!image.width){
  // A native decoder may reject an otherwise valid PNG. Verify with a second
  // decoder, without rewriting the game asset.
  const {data,info}=await require('sharp')(fileURLToPath(asset(name))).raw().toBuffer({resolveWithObject:true});
  assert.ok(info.width&&info.height&&data.length>0,name);secondaryDecoder.push(name);
 }else{await image.decode();loadedAssets.set(name,image);}
}
const images={glacier:'winter-reference-arena-v057.webp',blossom:'arena-blossom-original-v077.webp',candy:'arena-candy-original-v076.webp',beach:'arena-beach-original-v079.webp',
 space:'arena-space.webp',aqua:'arena-aqua.webp',desert:'arena-desert.webp',sky:'arena-sky.webp',volcano:'arena-volcano.webp'};
const newMaps=['space','aqua','desert','sky','volcano'];
for(const map of newMaps)prepareWorld(map);
prepareResort();prepareMotionArt();
for(let i=0;i<100&&!newMaps.every(worldReady);i++)await sleep(20);
assert.ok(newMaps.every(worldReady),'all new world assets decoded');
const crew=Object.fromEntries(['blossom','candy','beach'].map(map=>[map,Array.from({length:4},(_,i)=>load('supply-'+map+'-'+i+(map==='beach'?'-v0912.png':'-v084.png')))]));
const atlas=load('winter-monsters-v050.webp'),extraAtlas=load('winter-monsters-extra-v057.webp'),crater=load('winter-reference-crater.webp'),forest=load('candy-forest-v079.png');
const sheet=canvas(3*420,9*256),sc=sheet.getContext('2d');
const reports=[];
const hash=c=>createHash('sha256').update(c.getContext('2d').getImageData(0,0,c.width,c.height).data).digest('hex');
for(let n=0;n<ARENA_MAPS.length;n++){
 const map=ARENA_MAPS[n],g=new ZodiacGame({map,teamSize:6});g.start();
 const art=load(images[map]),r=VILLAGE_ART_RECTS[map],base=canvas(W,H),bg=base.getContext('2d');
 bg.fillStyle='#17263e';bg.fillRect(0,0,W,H);
 if(r){bg.drawImage(art,r.x,r.y,r.w,r.h);if(newMaps.includes(map))paintTerrain(bg,map,art);}
 else bg.drawImage(art,0,0,W,H);
 // Catch dimension-only/asynchronous decode failures, not just exceptions.
 const pixels=bg.getImageData(0,0,W,H).data,colors=new Set();
 for(let y=30;y<H;y+=60)for(let x=30;x<W;x+=60){const i=(y*W+x)*4;colors.add(pixels[i]+','+pixels[i+1]+','+pixels[i+2]);}
 assert.ok(colors.size>50,map+' background did not paint');
 const records=[];
 // Three representative frames plus a low/reduced-motion fallback frame.
 for(const [label,fraction,mode] of [['start',0,'normal'],['middle',.5,'normal'],['final',1,'normal'],['mobile',.55,'fallback']]){
  fallback=mode==='fallback';
  const out=canvas(fallback?844:W,fallback?390:H),c=out.getContext('2d');
  c.scale(out.width/W,out.height/H);c.drawImage(base,0,0,W,H);
  g.elapsed=g.duration*fraction;g.state=label==='final'?'ended':'running';
  const progress=accumulationProgress(map,g.elapsed,g.duration),reduced=fallback;
  const finale=label==='final'?finaleDuration(map,g.elapsed,g.duration,reduced):0,age=finale?finale*.65:-1;
  g.monster=label==='middle'||label==='mobile'?{kind:1,row:9,start:g.elapsed-(map==='glacier'?2.1:map==='sky'?1.9:map==='volcano'?1:centerTiming(map).entry+.7)}:null;
  if(map==='glacier'){
   drawVillageAccumulation(c,progress,W,310,-15,true);drawReferenceSideSnow(c,progress,W,H);
   if(g.monster)drawReferenceMonster(c,{monster:g.monster,elapsed:g.elapsed,atlas,extraAtlas,crater,totals:g.totals(),reduced,row:9});
  }else if(map==='beach')drawResort(c,r,art,progress,age,g.elapsed+Math.max(0,age),reduced);
  else if(newMaps.includes(map))paintWorld(c,map,g,age,reduced,fallback);
  else if(map==='candy'){drawCandyForest(c,forest);drawCandySugarAccumulation(c,progress);drawCandyBalloons(c,g.elapsed,reduced,fallback);}
  else{themed(c,map,progress,g.elapsed,reduced);drawVillageDrift(c,map,g.elapsed,reduced);}
  // Center supplier, water, electric tiles and all 12 player artworks.
  if(g.monster&&['beach','blossom','candy','space','aqua'].includes(map)){
   const result=drawCenterEvent(c,{layer:canvas(out.width,out.height),map,monster:g.monster,elapsed:g.elapsed,row:9,
    project:(x,y)=>referencePoint(x,y,map),art,rect:r,reduced,images:crew[map]??worldCrew(map)});
   assert.ok(result?.drawn===result?.count&&result?.drawn>0,map+' supplier');
  }
  const water=new Map();
  for(let y=7;y<11;y++)for(let x=3;x<9;x++)if(!g.isWall(x,y))water.set(x+','+y,{x,y,electric:x%2===0,expires:g.elapsed+15,electricUntil:g.elapsed+5});
  drawReferenceWater(c,water,g.elapsed,reduced,fallback,map,!!g.monster);
  if(map==='beach'&&age>=0)discharge(c,r,age,reduced);
  for(const p of g.players.filter(p=>p.active)){
   const q=referencePoint(p.x+.5,p.y+.75,map),h=guardianHeight(g.teamSize,q);
   if(map==='beach'&&age>=0&&startled(c,p,q.x,q.y,h,age,reduced))continue;
   assert.ok(paintCharacter(c,p,q.x,q.y,h,guardianMotion(p,g.elapsed,false,reduced)),map+' player '+p.character);
   c.beginPath();roundedPath(c,q.x-18,q.y-h-10,36,5,2);c.fillStyle=p.team?'#37c86b':'#35a6ec';c.fill();
   if(p.id%2===0)teamBalloon(c,q.x+20,q.y-10,12,p.team);
  }
  if(map==='blossom')drawVillageDrift(c,map,g.elapsed,reduced,'foreground');
  if(map==='volcano'&&age>=0)paintInferno(c,age,reduced);
  const digest=hash(out);assert.ok(!records.some(x=>x.digest===digest),map+' duplicate frame '+label);
  records.push({label,width:out.width,height:out.height,digest});
  if(label!=='mobile'){const x=records.length-1;sc.drawImage(out,x*420,n*256,420,236);sc.fillStyle='#152235';sc.fillRect(x*420,n*256+236,420,20);sc.fillStyle='#fff';sc.font='13px sans-serif';sc.fillText(map+' • '+label,8+x*420,n*256+251);}
 }
 reports.push({map,frames:records});
 fallback=false;
}
if(process.argv[2])writeFileSync(process.argv[2],sheet.toBuffer('image/png'));
console.log(JSON.stringify({nativeCanvas:true,decodedImages:manifest.images.length,secondaryDecoder,maps:reports.length,frames:reports.reduce((n,r)=>n+r.frames.length,0),reports},null,2));
