import {accumulationProgress} from './effect-timing.mjs?v=0969';
import {paintRealm} from './realms.mjs?v=0969';
import {setDesertArt,paintDesert} from './desert-world.mjs?v=0969';
// Decorations and terrain share the engine's projected locations. All animated
// events use match time, except for the brief epilogue after simulation stops.
import {FIELD_OBJECTS,isNewArena} from './arena-tiles.mjs?v=0932';
import {referencePoint,softShadow} from './reference-arena.mjs?v=0969';
import {danceFrame} from './supplier-dance.mjs?v=0969';
const W=1672,TAU=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const rand=i=>{const a=Math.sin(8.341*i+356)*92743;return a-Math.floor(a)};
const sprites={},crew={},loaded=new Set();
function slice(sheet,x,y,w,h,height=h){
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(w*height/h);canvas.height=height;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
 ctx.drawImage(sheet,x,y,w,h,0,0,canvas.width,height);return canvas;
}
function fetchSheet(name,init){
 if(loaded.has(name))return;
 loaded.add(name);const img=new Image();img.decoding='async';
 img.onload=()=>init(img);img.onerror=()=>loaded.delete(name);
 img.src=new URL(name,import.meta.url).href;
}
export function prepareWorld(map){
 if(!isNewArena(map))return;
 if(map==='volcano')fetchSheet('dragon-turn.webp',img=>{sprites.angles=img});
 if(map==='volcano')fetchSheet('dragon.webp',img=>{sprites.dragon=img});
 if(map==='sky'||map==='volcano'){fetchSheet(map+'-crew.webp',img=>{crew[map]=img});return}
 if(map==='desert'){
  fetchSheet('desert-crew.webp',img=>{crew.desert=img});
  return;
 }
 if(map==='space')fetchSheet('space-clean.webp',img=>{sprites.clean=img});
 fetchSheet('arena-atlas.webp',img=>{
  sprites.planet=slice(img,5,13,407,402);
  sprites.ufo=slice(img,415,37,414,341);
  sprites.jet=slice(img,833,86,418,250);

  sprites.dancer=slice(img,428,424,394,394,150);
  sprites.shell=slice(img,834,437,416,354,148);
  sprites.pillar=slice(img,88,826,256,398,146);
  sprites.chest=slice(img,422,874,379,323,144);
  sprites.reef=slice(img,838,847,410,371,160);
  crew.space=Array(4).fill(sprites.ufo);
 });
 if(map==='aqua')fetchSheet('abyss-whale.webp',prepareWhale);
 if(map==='aqua')fetchSheet('aqua-crew.webp',img=>{
  crew.aqua=[[75,42,514,511],[660,2,530,572],[141,585,434,658],[696,575,498,678]]
   .map(rect=>slice(img,...rect,340));
 });
}
export const worldReady=map=>map==='sky'||map==='volcano'?!!crew[map]&&(map!=='volcano'||!!sprites.dragon&&!!sprites.angles):map==='desert'?!!crew.desert:!isNewArena(map)||!!crew[map]&&!!sprites.planet&&(map==='space'?!!sprites.clean:!!sprites.whale);
export const worldCrew=map=>crew[map];
function poly(c,points,fill){
 c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();c.fillStyle=fill;c.fill();
}
function glow(c,x,y,r,color,amount=1,ratio=1){
 c.save();c.globalAlpha*=clamp(amount);c.translate(x,y);c.scale(1,ratio);
 const g=c.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,color);g.addColorStop(1,color+'00');
 c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore();
}
function oval(c,x,y,w,h,color){
 c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fill();
}
function coral(c,q,w){
 const art=sprites.reef;
 if(art)c.drawImage(art,q.x-w/2,q.y-w*.64,w,w*.77);
 else oval(c,q.x,q.y,w/2,w*.24,'#a63539');
}
// Baked into the static canvas once per selection.
export function paintTerrain(c,map,source){
 if(map==='sky'||map==='volcano'){sprites[map]=source;return}
 if(map==='desert'){setDesertArt(source);return}
 if(map==='space'){
  // The supplied texture includes sample gameplay markers. Reveal the
  // aligned clean plate only under those markers, retaining the photo.
  if(!sprites.clean)return;
  c.save();c.scale(W/772,941/579);
  for(const [x,y,r] of [[192,236,24],[486,261,24],[101,364,24],[160,362,16],
   [605,362,16],[664,364,24],[158,443,24],[577,443,24],[578,494,24]]){
   c.save();c.beginPath();c.ellipse(x,y+2,r,r,0,0,TAU);c.clip();
   c.drawImage(sprites.clean,0,0,772,579);c.restore();
  }
  c.restore();
  sprites.core=slice(source,286,9,198,144,252);
  return;
 }
 deepLight(c);
 const point=(x,y)=>referencePoint(x,y,map);
 for(let i=0;i<43;i++){
  const p=point(11.5,i/42*16);
  softShadow(c,p.x,p.y,60*p.scale,20*p.scale,.68);
  coral(c,p,64*p.scale);
  coral(c,{x:p.x+Math.sin(i*3)*18,y:p.y+4},30*p.scale);
 }
 for(const {x,y,type} of FIELD_OBJECTS[map]){
  const p=point(x+.5,y+.73),s=p.scale;
  const art=sprites[type],w=({shell:87,reef:82,pillar:49,chest:68})[type]*s;
  softShadow(c,p.x,p.y+1,w*.92,w*.29,.95);
  if(art){const h=w*art.height/art.width;c.drawImage(art,p.x-w/2,p.y-h*.9,w,h)}
  else oval(c,p.x,p.y-12,w*.43,18,'#984727');
 }
}
function line(c,x,y,u,v,color,width){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function fighter(c,i,time,progress,radius,active,reduced){
 const side=i%2?1:-1,phase=i*1.92+time*.82;
 const x=836+side*(260+i%3*118+Math.cos(phase)*68);
 const y=95+i%3*43+Math.sin(phase*1.7)*32;
 const w=53+i%3*14,gun=x-side*w*.43;
 const cycle=(time*.91+i*.286)%1;
 const a=i*2.4+Math.floor(time*.91+i*.286)*1.2;
 const tx=836+side*radius*(.29+.57*Math.abs(Math.cos(a))),ty=150+Math.sin(a)*radius*.58;
 if(active&&!reduced){
  const t=clamp(cycle/.6),tail=clamp(t-.32);
  const endX=gun+(tx-gun)*t,endY=y+(ty-y)*t;
  const color=i%2?'#ff7347':'#6ddfff';
  if(cycle<.6){
   line(c,gun+(tx-gun)*tail,y+(ty-y)*tail,endX,endY,color+'65',8);
   line(c,gun+(tx-gun)*tail,y+(ty-y)*tail,endX,endY,color,3);
   line(c,gun+(tx-gun)*tail,y+(ty-y)*tail,endX,endY,'#fffbd4',1.3);
   glow(c,endX,endY,17,color);
   c.save();c.translate(endX,endY);c.rotate(Math.atan2(ty-y,tx-gun));
   poly(c,[[10,0],[-6,-3],[-10,-5],[-9,5],[-6,3]],'#ebf9ff');
   line(c,-8,1,6,0,'#6a859c',1.7);c.restore();
  }else{
   const k=(cycle-.6)/.4;glow(c,tx,ty,(24+29*progress)*(1+k),'#ff9c19',1-k);
   glow(c,tx,ty,24,'#fffde2',1-k);
   for(let n=0;n<7;n++){
    const dx=Math.cos(a+n)*k*43,dy=Math.sin(a+n)*k*32;
    line(c,tx+dx*.62,ty+dy*.62,tx+dx,ty+dy,'#ffdd83',1.4);
   }
  }
 }
 c.save();c.translate(x,y);c.scale(-side,1);c.rotate(.12*Math.cos(phase));
 glow(c,-w*.46,3,w*.54,'#149aff',.83,.25);
 if(sprites.jet)c.drawImage(sprites.jet,-w/2,-w*.24,w,w*.48);
 c.restore();
}
// A continuous disk splits into individually spinning, textured, ballistic
// sectors. Nested rings share their cut points before the explosion.
function detonate(c,age,r,reduced,low){
 if(age>=1.65)return;
 const fade=clamp((1.65-age)/.65);
 c.save();c.translate(836,150);c.globalAlpha=fade;
 glow(c,0,0,330+age*460,'#ff7129',.93,.62);
 if(!reduced){
  c.strokeStyle='#ffe4a1';c.lineWidth=6*(1-age/1.65);
  c.beginPath();c.ellipse(0,0,r+age*540,64+age*135,0,0,TAU);c.stroke();
 }
 const angle=TAU/32;
 for(let i=0;i<32;i++)for(let ring=0;ring<4;ring++){
  const j=i*4+ring,a=i*angle,b=a+angle,mid=(a+b)/2;
  const speed=(110+rand(j)*390)*(reduced?.15:1);
  const px=Math.cos(mid)*speed*age,py=Math.sin(mid)*speed*.8*age+age*age*230-age*98;
  const edge=(k,t)=>{
   const dist=r*(k/4+(k>0&&k<4?.11*(rand(k+Math.round(t/angle)%32)-.5):0));
   return [Math.cos(t)*dist,Math.sin(t)*dist*.78];
  };
  const u=edge(ring,a),v=edge(ring+1,a),w=edge(ring+1,b),z=edge(ring,b);
  const [cx,cy]=edge(ring+.5,mid);
  c.save();c.translate(px+cx,py+cy);c.rotate((rand(j+17)-.5)*age*9);c.scale(1-age*.38,.35+.65*Math.abs(Math.cos(age*(j%6+1))));c.translate(-cx,-cy);
  poly(c,[u,v,w,z],'#ff801a');c.clip();
  if(sprites.core)c.drawImage(sprites.core,-r,-r,r*2,r*2);
  line(c,...u,...v,'#ffa544',2);c.restore();
  if(!reduced&&(!low||j%2===0)){
   const dx=px*1.4+cx,dy=py*1.1+cy;
   glow(c,dx,dy,6+j%16,'#ff6807',.83);
   line(c,dx,dy,dx-px*.042,dy-py*.04,'#ffdc86',1.8);
  }
 }
 glow(c,0,0,400,'#fff6c9',reduced?.3:clamp(1-age*1.8));
 c.restore();
}
// The photo's burning core is visible from the first frame. Successive
// luminous shells, lava arcs and ejecta move outwards as the hits accumulate.
export const planetRadius=p=>188+72*clamp(p)+46*clamp(p)**4;
function orbit(c,time,p,active,after,reduced,low){
 const r=planetRadius(p);
 if(after>=0){
  c.save();c.beginPath();c.rect(0,0,W,258);c.clip();
  const hole=c.createRadialGradient(836,122,218,836,122,400);
  hole.addColorStop(0,'#080f22');hole.addColorStop(.35,'#191326');hole.addColorStop(1,'#140d2600');
  c.fillStyle=hole;c.fillRect(420,0,832,258);
  for(let i=0;i<100;i++)oval(c,556+rand(i)*550,rand(i+300)*235,1.1,1,'#adbfff88');
  c.restore();detonate(c,after,r,reduced,low);return;
 }
 c.save();c.beginPath();c.rect(0,0,W,255);c.clip();
 c.globalCompositeOperation='screen';
 glow(c,836,155,r*1.55,'#ff5b12',p*.65,.89);
 if(sprites.planet&&p>0){
  c.save();c.translate(836,165);c.scale(1,.76);c.rotate(time*.034);
  c.globalAlpha=p*.86;
  c.drawImage(sprites.planet,-r*1.25,-r*1.25,r*2.5,r*2.5);c.restore();
 }
 c.globalAlpha=.22+.78*p;
 for(let j=0;j<(low?3:6);j++){
  c.beginPath();c.strokeStyle=j%2?'#ff6b1f':'#ffdc85';c.lineWidth=1.6+j*.25;
  const a=3.05+(time*.38+j*1.33)%3.2;
  c.ellipse(836,168,r+j*1.5,(r+j*1.5)*.76,0,a,a+.42);c.stroke();
 }
 c.restore();
 for(let i=0;i<4;i++)fighter(c,i,time,p,r,active,reduced);
 for(let i=0;i<(low?32:100);i++){
  const f=(rand(i)+time*.32)%1,x=836+(rand(i+132)-.5)*1020;
  oval(c,x+Math.sin(i+time)*18,242-f*184,1+rand(i)*1.8,1.4,i%3?'#ffac53bb':'#fff1c7');
 }
}
// Trace the temple, distant terraces, statue and arch in the 1672px plate.
// Restore only this foreground over the moving animal, once per frame.
function lagoonForeground(canvas){
 const layer=document.createElement('canvas');layer.width=W;layer.height=244;
 const b=layer.getContext('2d');
 const skyline=[[0,116],[33,58],[72,25],[132,2],[151,10],[158,55],[181,91],[191,70],[181,25],[195,3],[213,27],[201,56],[198,93],[237,107],[282,117],[286,92],[291,119],[306,125],[314,175],[395,168],[412,121],[424,164],[490,155],[514,118],[553,106],[566,73],[575,109],[633,105],[663,55],[684,100],[696,96],[699,65],[709,44],[723,67],[724,98],[736,89],[735,55],[742,32],[750,51],[766,46],[773,9],[779,26],[795,13],[803,0],[870,0],[890,19],[897,1],[906,51],[917,27],[923,53],[931,28],[937,57],[933,94],[948,99],[951,66],[964,42],[978,69],[978,103],[990,87],[998,121],[1015,104],[1029,152],[1066,166],[1151,155],[1242,126],[1256,89],[1271,119],[1300,125],[1311,86],[1334,83],[1347,24],[1366,65],[1390,73],[1423,38],[1465,16],[1519,8],[1571,16],[1618,41],[1672,85]];
 b.beginPath();for(const pt of skyline)b.lineTo(...pt);
 b.lineTo(W,244);b.lineTo(0,244);b.closePath();
 // The whale is visible through the opening of the right arch.
 b.moveTo(1430,135);b.bezierCurveTo(1442,65,1545,43,1580,111);
 b.lineTo(1578,141);b.lineTo(1520,130);b.lineTo(1508,93);b.lineTo(1495,135);b.closePath();
 b.clip('evenodd');b.drawImage(canvas,0,0,W,941);
 // Farther rooftops fade into the blue, unlike the solid middle temple.
 const mist=b.createLinearGradient(0,65,0,196);
 mist.addColorStop(0,'#000');mist.addColorStop(.55,'#000a');mist.addColorStop(1,'#0000');
 b.globalCompositeOperation='destination-out';b.fillStyle=mist;
 b.fillRect(310,0,328,220);b.fillRect(1030,0,272,220);
 return layer;
}
function deepLight(c){
 c.save();
 const wash=c.createLinearGradient(0,0,0,941);
 for(const [at,color] of [[0,'#01102970'],[.22,'#001b3540'],[.36,'#00264349'],[.68,'#00233b30'],[1,'#00133361']])wash.addColorStop(at,color);
 c.fillStyle=wash;c.fillRect(0,0,W,941);
 const shade=c.createRadialGradient(836,420,290,836,420,920);
 shade.addColorStop(0,'#00143100');shade.addColorStop(1,'#00092978');
 c.fillStyle=shade;c.fillRect(0,0,W,941);
 c.globalCompositeOperation='screen';
 glow(c,836,151,200,'#ffbb51',.24,.8);c.restore();
 sprites.foreground=lagoonForeground(c.canvas);
}
const whaleWidth=672,passTime=26;
// One long, gentle crossing. The cosine term adds a little forward speed
// on a power stroke without changing the total distance or handoff time.
export function whalePose(time){
 const cycle=Math.floor(time/passTime),t=time-cycle*passTime,dir=cycle%2?-1:1;
 const phase=t*TAU/5.2,stroke=.14+.86*(.5+.5*Math.cos(phase/2-.6))**.65;
 const offset=(t/passTime-.5)*(W+whaleWidth+44)+stroke*8*Math.sin(phase);
 return {dir,x:836+dir*offset,y:103+Math.sin(t*.47)*5+stroke*2*Math.sin(phase-.6),
  pitch:.021*Math.sin(t*.47-1.3)+stroke*.015*Math.sin(phase+.8),
  fin:.069*Math.sin(t*.83-1.4),roll:.13*Math.sin(t*.37),width:whaleWidth,phase,stroke};
}
// Joint angles follow the stroke towards the flukes. Projection shortens
// each bone as it lifts, so the tail keeps its length through the turn.
export function spine(p,n=36){
 const joints=[{x:540,y:161}],length=540/n;
 for(let i=1;i<=n;i++){
  const s=(i-.5)/n,prev=joints[i-1];
  const angle=p.stroke*(.27*Math.sin(p.phase-2.1*s)*Math.sin(Math.PI*s)
    +.37*Math.sin(p.phase-2.65)*clamp((s-.61)*5));
  joints.push({x:prev.x-length*Math.cos(angle),y:prev.y+length*Math.sin(angle)});
 }
 return joints;
}
function prepareWhale(img){
 const body=slice(img,0,0,img.width,img.height,400);
 const fin=slice(body,0,0,1200,400);
 const arm=b=>{
  b.beginPath();b.moveTo(374,374);b.lineTo(535,267);
  b.bezierCurveTo(629,188,728,161,804,156);b.quadraticCurveTo(849,172,775,214);
  b.lineTo(723,261);b.lineTo(643,287);b.lineTo(585,354);b.lineTo(390,400);b.closePath();
 };
 const a=fin.getContext('2d');a.globalCompositeOperation='destination-in';arm(a);a.fill();
 const b=body.getContext('2d');b.globalCompositeOperation='destination-out';arm(b);b.fill();
 b.globalCompositeOperation='destination-over';b.beginPath();b.moveTo(488,199);
 b.lineTo(828,122);b.lineTo(807,270);b.quadraticCurveTo(703,309,488,256);
 b.fillStyle='#102c41';b.fill();
 const pose=document.createElement('canvas');pose.width=1;pose.height=1;
 sprites.whale={body,fin,pose};
}
function swim(c,p,low){
 const {pose,body,fin}=sprites.whale;
 const b=pose.getContext('2d'),n=low?18:36,step=540/n,j=spine(p,n);
 const scale=low?.5:1;
 if(pose.width!==1200*scale){pose.width=1200*scale;pose.height=640*scale}
 b.setTransform(scale,0,0,scale,0,0);b.clearRect(0,0,1200,640);b.save();b.translate(0,120);
 b.drawImage(body,540,0,660,400,540,0,660,400);
 for(let i=1;i<=n;i++){
  const a=j[i],v=j[i-1],s=i/n;
  const scale=1-clamp((s-.56)*4)*(.21+.17*Math.sin(p.phase-2.7)+p.roll*.45);
  const dx=v.x-a.x;
  b.save();b.transform(1,(v.y-a.y)/dx,0,scale,a.x,a.y);
  b.drawImage(body,540-i*step,0,step+1,400,0,-161,dx+1,400);b.restore();
 }
 b.translate(778,183);b.rotate(p.fin);b.scale(1,Math.cos(.39+p.roll));b.drawImage(fin,-778,-183);b.restore();
 c.save();c.translate(p.x,p.y);c.scale(p.dir,1);c.rotate(p.pitch);
 c.globalAlpha=.87;c.drawImage(pose,-p.width/2,-153.6,p.width,307.2);c.restore();
}
function lagoon(c,time,p,reduced,low){
 const pose=whalePose(time);
 if(sprites.whale&&sprites.foreground){
  swim(c,pose,low);
  c.drawImage(sprites.foreground,0,0);
 }
 c.save();c.globalCompositeOperation='screen';
 for(const side of [-1,1]){
  c.globalAlpha=.4;
  const light=c.createLinearGradient(0,0,0,224);
  light.addColorStop(0,'#72eeff40');light.addColorStop(1,'#4baeff00');
  for(let j=0;j<6;j++){
   const a=836+side*(182+42*j+7*Math.sin(time*.42+j));
   const b=a+side*(130+31*j+18*Math.sin(time*.54+j));
   poly(c,[[a,0],[a+8+j,0],[b+40+j*2,224],[b,224]],light);
  }
  c.globalAlpha=1;
  glow(c,836+side*288,0,278,'#2ebaff',.31,.57);
 }
 c.restore();
 for(let i=0;i<(low?24:72);i++){
  const bx=rand(i)*W+Math.sin(time+i)*14,by=252-(rand(i+31)*252+time*(19+i%22))%266;
  const r=1+rand(i+10)*5;c.beginPath();c.arc(bx,by,r,0,TAU);
  c.strokeStyle='#99ffff78';c.lineWidth=1;c.stroke();oval(c,bx-r*.35,by-r*.47,r*.32,r*.18,'#edffff');
 }
 // Restrict the washout to the castle, never to a player's lane.
 const g=c.createLinearGradient(0,0,0,280);
 g.addColorStop(0,'#ccfaff');g.addColorStop(.64,'#fffde3');g.addColorStop(.85,'#fffeed');g.addColorStop(1,'#e9ffff00');
 c.save();c.globalAlpha=p**1.7;c.fillStyle=g;c.fillRect(0,0,W,280);c.restore();
 const halo=c.createRadialGradient(836,98,8,836,98,147);
 c.save();c.translate(836,98);c.scale(1+5.6*p,1);c.translate(-836,-98);
 halo.addColorStop(0,'#ffffdf');halo.addColorStop(1,'#ffffdf00');
 c.globalAlpha=p;c.fillStyle=halo;c.fillRect(680,-55,310,310);c.restore();
 if(sprites.dancer){
  c.save();c.translate(836+Math.sin(time*3)*12,232-12*Math.abs(Math.sin(time*4)));
  c.rotate(Math.sin(time*4)*.21);
  softShadow(c,0,3,63,12,.7);
  c.drawImage(reduced?sprites.dancer:danceFrame(sprites.dancer,time),-49,-93,98,98);c.restore();
 }
}
export function paintWorld(c,map,game,after,reduced,low){
 if(map==='sky'||map==='volcano'){paintRealm(c,game,sprites[map],crew[map],reduced,low,sprites.dragon,after,sprites.angles);return}
 if(map==='desert'){paintDesert(c,game,crew.desert,reduced,low);return}
 const p=accumulationProgress(map,game.elapsed,game.duration);
 const time=reduced?0:game.elapsed;
 c.save();
 c.beginPath();c.rect(0,0,W,after>=0&&map==='space'?941:275);c.clip();
 if(map==='space')orbit(c,time,p,game.state==='running',after,reduced,low);
 else lagoon(c,time,p,reduced,low);
 c.restore();
}
