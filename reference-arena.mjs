import {roundedPath} from './compat69.mjs?v=0969';
import {danceMotion,paintDanceFrame,spriteFrame} from './arena-motion-v057.mjs?v=0926';
import {EXTRA_MONSTER_BOUNDS} from './arena-assets-v057.mjs';
import {electricPulse} from './water-visual-style.mjs?v=056';
import {VILLAGE_LAYOUTS,villageSourcePoint} from './village-layout.mjs?v=0932';
// Camera-aligned reference art. Actors, hit locations and effects all share this mapping.
export const REF_WIDTH=1672,REF_HEIGHT=941;
// Use the supplied artwork as-is. Each board has slightly different corners,
// so fit the image and calibrate its playable surface independently.
const villageGeometry=VILLAGE_LAYOUTS;
export const VILLAGE_ART_RECTS=Object.freeze(Object.fromEntries(Object.entries(villageGeometry).map(([map,g])=>{
 const scale=Math.min(REF_WIDTH/g.width,REF_HEIGHT/g.height),w=g.width*scale,h=g.height*scale;
 return [map,Object.freeze({x:(REF_WIDTH-w)/2,y:(REF_HEIGHT-h)/2,w,h,scale})];
})));
export const CANDY_ART_RECT=VILLAGE_ART_RECTS.candy;
export const MONSTER_ANCHOR_X=11.5;
export const REF_PLAYER_BOUNDS=[[111,142,481,584],[91,91,468,584],[89,150,446,584],[87,175,439,584]];
export const REF_MONSTER_BOUNDS=[[17,125,431,562],[17,188,434,571],[35,136,413,562],[1,194,434,564],[1,142,424,574]];
export function referencePoint(x,y,map='glacier'){
 if(villageGeometry[map]){
  const rect=VILLAGE_ART_RECTS[map],p=villageSourcePoint(map,x,y);
  // The physical floor needs a stronger perspective taper than sprite
  // size; keep the distant guardians readable without shifting their feet.
  return {x:rect.x+p.x*rect.scale,y:rect.y+p.y*rect.scale,...(map==='space'||map==='aqua'||map==='desert'||map==='sky'||map==='volcano'?{supplyRadius:31.8}:{}),scale:.72+.28*(p.scale-1/villageGeometry[map].perspective)/(1-1/villageGeometry[map].perspective)};
 }
 const v=Math.max(0,Math.min(1,y/16)),scale=1/(1.20-.20*v),d=v*scale;
 // The winter artwork has no painted checkerboard, but its visible ice
 // boundary and the widening central blocks still calibrate the axes.
 const left=180-145*d,right=1491+145*d,wallL=810-25*d,wallR=860+13*d;
 const px=x<=11?left+(wallL-left)*x/11:x>=12?wallR+(right-wallR)*(x-12)/12:wallL+(wallR-wallL)*(x-11);
 return {x:px,y:338+505*d,scale};
}
export function villageCastleLaunch(map,team){
 const g=villageGeometry[map],r=VILLAGE_ART_RECTS[map];
 if(!g||!r)return referencePoint(team?23:1,9,map);
 const [x,y]=g.launch[team];return {x:r.x+x*r.scale,y:r.y+y*r.scale,scale:.9};
}
export function referenceFit(width,height){
 const scale=Math.min(width/REF_WIDTH,height/REF_HEIGHT);
 return {scale,x:(width-REF_WIDTH*scale)/2,y:(height-REF_HEIGHT*scale)/2};
}
// Render surface effects as perspective-correct strips, including the asymmetric 11-column/12-column territories.
export function projectReferenceSurface(c,source,tile=48,step=4,map='glacier'){
 const h=source.height;
  // Each painted half and the stone divider have different widths.
  // Project their strips independently so warnings match the exact cells.
  for(let y=0;y<h;y+=step){
   const yn=Math.min(h,y+step),a=referencePoint(11,y/tile,map),b=referencePoint(11,yn/tile,map),mid=(y+yn)/2/tile;
   for(const [x0,x1] of [[0,11],[11,12],[12,24]]){
    const l=referencePoint(x0,mid,map),r=referencePoint(x1,mid,map);
    c.drawImage(source,x0*tile,y,(x1-x0)*tile,yn-y,l.x,a.y,r.x-l.x,Math.max(.3,b.y-a.y+.55));
   }
  }
}
export function drawReferenceSprite(c,sheet,bounds,n,id,x,y,h,angle=0){
 if(!sheet?.complete||!sheet.naturalWidth||h<=0)return;
 const [a,b,d,e]=bounds[id],sw=d-a,sh=e-b,w=h*sw/sh,sx=Math.round(id*sheet.naturalWidth/n)+a;
 c.save();c.translate(x,y);c.rotate(angle);c.drawImage(sheet,sx,b,sw,sh,-w/2,-h,w,h);c.restore();
}
export function softShadow(c,x,y,rx,ry,alpha=.42){
 if(rx<=0||ry<=0)return;
 c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,'rgba(17,46,105,'+alpha+')');g.addColorStop(1,'rgba(17,46,105,0)');
 c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,Math.PI*2);c.fill();c.restore();
}
// Highlights and the reflection on the lower rim follow the balloon at any
// size. Only a landed supply casts the thin white contact ring.
const tint=[
 ['#67ceff','#2186f0','#1535a1','#62dfff'],
 ['#68edba','#12bb74','#006942','#85ffd2'],
 ['#fff992','#ffb028','#b44f06','#fff099'],
 ['#ff8c8d','#ea3643','#9a0b33','#ff9283']
];
export function teamBalloon(c,x,y,size,team=0,charged=false,ground=false,color=team){
 const [light,mid,shade,rim]=tint[charged?2:color];
 c.save();c.translate(x,y);
 const matrix=c.getTransform?.();
 const ratio=matrix?.a&&matrix?.d?Math.abs(matrix.d/matrix.a):1;
 c.scale(size*Math.sqrt(ratio),size/Math.sqrt(ratio));
 if(ground){
  c.beginPath();c.ellipse(0,.83,1.08,.26,0,0,Math.PI*2);
  c.fillStyle='#0a183c77';c.fill();c.strokeStyle='#ecffff';c.lineWidth=.068;c.stroke();
 }
 const g=c.createRadialGradient(-.28,-.42,.06,.05,.03,1.03);
 for(const [f,t] of [[0,light],[.48,mid],[.84,shade],[1,rim]])g.addColorStop(f,t);
 c.fillStyle=g;c.beginPath();c.ellipse(0,0,1,.955,0,0,Math.PI*2);c.fill();
 c.beginPath();c.ellipse(-.32,-.46,.23,.19,-.4,0,Math.PI*2);
 c.fillStyle='#fffffff3';c.fill();
 c.beginPath();c.arc(.43,.46,.105,0,Math.PI*2);c.fillStyle='#dcfaffb0';c.fill();
 c.beginPath();c.ellipse(.08,.12,.78,.69,-.32,.8,1.9);c.strokeStyle=rim+'99';c.lineWidth=.05;c.stroke();
 c.restore();
}
export function monsterVisualPhase(age){
 if(age<0||age>=4.7)return null;
 const grow=Math.min(1,Math.max(0,age/2));
 return {grow:grow*grow*(3-2*grow),ring:Math.min(1,Math.max(0,(age-.05)/.60)),burst:age>=4,fade:age>=4?Math.max(0,1-(age-4)/.7):1};
}
const vertices=[[0,1.4,0],[0,-1.2,0],[.8,0,0],[0,0,.62],[-.8,0,0],[0,0,-.62]];
const faces=[[0,2,3],[0,3,4],[0,4,5],[0,5,2],[1,3,2],[1,4,3],[1,5,4],[1,2,5]];
const colors=['#d7f9ff','#4ea8ed','#81d4ff','#b7f0ff','#367ac7','#6bc9f7','#4289de','#8de1ff'];
const shards=Array.from({length:38},(_,i)=>({a:i*2.399963,vel:65+(i*41)%132,up:160+(i*19)%160,size:5+(i*19)%13,phase:i*.61}));
function rotate(p,ax,ay,az){
 let [x,y,z]=p;[y,z]=[y*Math.cos(ax)-z*Math.sin(ax),y*Math.sin(ax)+z*Math.cos(ax)];
 [x,z]=[x*Math.cos(ay)+z*Math.sin(ay),-x*Math.sin(ay)+z*Math.cos(ay)];
 [x,y]=[x*Math.cos(az)-y*Math.sin(az),x*Math.sin(az)+y*Math.cos(az)];return [x,y,z];
}
// Software projection of spinning 3D crystal meshes. No physics/collision state is touched.
export function debrisTriangles(age,x,y,scale=1){
 const t=age<2?age-.22:age>=4?age-4:-1;
 if(t<0||t>1.45)return [];
 const triangles=[];
 for(const s of shards){
  const z=Math.sin(s.a)*(100+s.vel*t),px=Math.cos(s.a)*(80+s.vel*t),height=Math.max(0,s.up*t-148*t*t),size=s.size*(1-t*.37);
  const opacity=Math.min(1,(1.45-t)*2.8);
  const pts=vertices.map(v=>{const [vx,vy,vz]=rotate(v.map(q=>q*size),s.phase+t*2,s.phase+t*3,t*4);const zz=z+vz,k=scale/(1+zz/1500);
   return [x+(px+vx)*k,y+(zz*.47-height-vy)*k,zz];});
  faces.forEach((f,j)=>{const p=f.map(k=>pts[k]);triangles.push({p,depth:p.reduce((a,v)=>a+v[2],0)/3,color:colors[j],opacity});});
 }
 return triangles.sort((a,b)=>a.depth-b.depth);
}
export function drawDebris(c,age,x,y,scale){
 c.save();
 for(const tri of debrisTriangles(age,x,y,scale)){
  c.globalAlpha=tri.opacity;c.fillStyle=tri.color;c.beginPath();
  tri.p.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fill();
 }
 c.restore();
}
function drawCrater(c,im,x,y,w,h,alpha,front){
 if(!im?.complete||!im.naturalWidth)return;
 const cutoff=Math.round(im.naturalHeight*.6),top=y-h*.77+37;
 c.save();c.globalAlpha=alpha;
 if(!front)c.drawImage(im,0,0,im.naturalWidth,cutoff,x-w/2,top,w,h*.60);
 else c.drawImage(im,0,cutoff,im.naturalWidth,im.naturalHeight-cutoff,x-w/2,top+h*.60,w,h*.40);
 c.restore();
}
export function drawReferenceMonster(c,{monster,elapsed,atlas,extraAtlas,crater,totals,reduced=false,row=9}){
 if(!monster)return;
 const age=elapsed-monster.start,phase=monsterVisualPhase(age);if(!phase)return;
 const floor=referencePoint(MONSTER_ANCHOR_X,row+.5),p={...floor,y:320},upper=row<6;
 const hmax=260,cw=upper?485:575,ch=upper?274:322;
 if(!phase.burst){
  const kind=monster.kind;
  let frame=null;
  if(kind>=5)frame=spriteFrame(extraAtlas,EXTRA_MONSTER_BOUNDS,4,1,kind-5,0);
  if(!frame&&atlas?.complete&&atlas.naturalWidth){
   const id=kind%5,[a,b,d,e]=REF_MONSTER_BOUNDS[id];
   frame={sheet:atlas,sx:Math.round(id*atlas.naturalWidth/5)+a,sy:b,sw:d-a,sh:e-b};
  }
  const pose=danceMotion(age,'zero-two',false);
  paintDanceFrame(c,frame,p.x,p.y-5,hmax*phase.grow,pose);
  // Short, subtle musical beat accents during the two-second dance.
  if(pose.active){
   c.save();c.globalAlpha=.55;c.fillStyle='#fff0a9';c.font='bold 28px system-ui';c.textAlign='center';
   c.fillText('♪',p.x-cw*.33,p.y-hmax*.66-pose.bob);
   c.fillText('♫',p.x+cw*.33,p.y-hmax*.63-pose.bob);c.restore();
  }
 }


 if(phase.burst){
  c.save();c.globalAlpha=phase.fade;
  const by=p.y-180;c.beginPath();roundedPath(c,p.x-105,by-53,210,86,26);c.fillStyle='#fffdf4';c.fill();c.strokeStyle='#f6a22b';c.lineWidth=5;c.stroke();
  c.beginPath();c.moveTo(p.x-14,by+30);c.lineTo(p.x+2,by+53);c.lineTo(p.x+17,by+30);c.closePath();c.fill();
  c.font='900 60px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ef721d';c.fillText('펑!',p.x,by-8);c.restore();
 }
 if(totals){
  const top=Math.max(24,p.y-hmax*phase.grow-15);
  c.save();c.fillStyle='#122d4ad9';c.beginPath();roundedPath(c,p.x-118,top-24,236,28,10);c.fill();
  c.fillStyle='#e8f7ff';c.font='bold 18px system-ui';c.textAlign='center';c.textBaseline='middle';
  c.fillText('중간 체력  '+Math.ceil(totals[0])+' : '+Math.ceil(totals[1]),p.x,top-10);c.restore();
 }
}

const cellCorners=new Map();
export function referenceCorners(x,y,map){
 const key=map+':'+x+','+y;
 let q=cellCorners.get(key);
 if(!q){q=[referencePoint(x,y,map),referencePoint(x+1,y,map),referencePoint(x+1,y+1,map),referencePoint(x,y+1,map)];cellCorners.set(key,q);}
 return q;
}
function traceReferenceCell(c,q){
 c.moveTo(q[0].x,q[0].y);for(let i=1;i<4;i++)c.lineTo(q[i].x,q[i].y);c.closePath();
}
// Impact ring, droplets and the wet surface use a single floor projection.
// Clip the ground effect to the true, possibly nonrectangular splash cells.
export function drawVillageImpacts(c,events,time,map,isWall,low=false){
 for(const e of events){
  const age=time-e.at;
  if(!['splash','shock'].includes(e.type)||age<0||age>=.75)continue;
  const cells=(e.cells??[[e.x,e.y]]).filter(([x,y])=>!isWall(x,y));
  if(!cells.length)continue;
  const f=age/.75,alpha=1-f,electric=e.type==='shock',cx=e.x+.5,cy=e.y+.5;
  c.save();c.beginPath();
  for(const [x,y] of cells)traceReferenceCell(c,referenceCorners(x,y,map));
  c.clip();c.globalAlpha=alpha;
  // Trace the outside of the exact wet cell union, not an estimated rectangle.
  const hit=new Set(cells.map(([x,y])=>x+','+y));
  c.beginPath();
  for(const [x,y] of cells){
   const q=referenceCorners(x,y,map);
   [[0,-1],[1,0],[0,1],[-1,0]].forEach(([dx,dy],i)=>{
    if(!hit.has((x+dx)+','+(y+dy))){c.moveTo(q[i].x,q[i].y);c.lineTo(q[(i+1)%4].x,q[(i+1)%4].y);}
   });
  }
  c.strokeStyle=electric?'#fff09a':'#e0fbff';c.lineWidth=3*(1-f)+1;c.stroke();
  // A circular wave in grid space becomes a shallow, perspective-correct
  // ellipse on the floor, centered precisely at the balloon's impact tile.
  for(let ring=0;ring<2;ring++){
   const r=.14+f*(.7+ring*.55);
   c.beginPath();
   for(let i=0;i<=40;i++){
    const a=i*Math.PI/20,q=referencePoint(cx+Math.cos(a)*r,cy+Math.sin(a)*r,map);
    if(i)c.lineTo(q.x,q.y);else c.moveTo(q.x,q.y);
   }
   c.strokeStyle=electric?'#fff9bc':'#eaffff';c.lineWidth=ring?1.4:3;c.stroke();
  }
  c.restore();
  // A brief rising crown follows the projected impact footprint. Its
  // height collapses as the expanding ripple settles back onto the floor.
  const center=referencePoint(cx,cy,map),power=Math.sin(Math.PI*Math.min(1,f*2.4));
  if(power>0){
   c.save();c.globalAlpha=Math.min(1,power*1.5);
   const rim=[];
   for(let i=0;i<=48;i++){
    const a=i/48*Math.PI*2,r=.12+f*.72;
    const q=referencePoint(cx+Math.cos(a)*r,cy+Math.sin(a)*r,map);
    const height=(12+20*Math.pow(Math.sin(a*6+.4),2))*power*center.scale;
    rim.push([q.x,q.y-height,q.x,q.y]);
   }
   c.beginPath();rim.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
   for(let i=rim.length-1;i>=0;i--)c.lineTo(rim[i][2],rim[i][3]);
   c.closePath();c.fillStyle=electric?'#ffd96b99':'#59caff99';c.fill();
   c.beginPath();rim.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
   c.lineWidth=2.3*center.scale;c.strokeStyle=electric?'#fff7be':'#e6fcff';c.stroke();
   c.restore();
  }
  // Droplets may rise above the floor, but their feet start at and return
  // to the same projected impact coordinates.
  c.save();c.globalAlpha=alpha;
  for(let i=0;i<(low?8:14);i++){
   const a=i*2.399963,r=f*(.38+(i%4)*.16),q=referencePoint(cx+Math.cos(a)*r,cy+Math.sin(a)*r,map);
   const h=Math.sin(f*Math.PI)*(12+i%4*7)*q.scale;
   c.fillStyle=electric?(i%2?'#ffd147':'#fff9ba'):(i%2?'#65d3fb':'#e8feff');
   c.beginPath();c.ellipse(q.x,q.y-h,(3*(1-f)+1)*q.scale,(4*(1-f)+1)*q.scale,0,0,Math.PI*2);c.fill();
  }
  c.restore();
 }
}
// The water map still occupies exact engine tiles. Draw connected surfaces without interior grid edges.
export function drawReferenceWater(c,water,time,reduced=false,low=false,map='glacier',priority=false){
 const cells=[...water.values()];if(!cells.length)return;
 const corners=w=>referenceCorners(w.x,w.y,map);
 const trace=q=>traceReferenceCell(c,q);
 c.save();c.beginPath();for(const w of cells)trace(corners(w));
 c.clip();
 const g=c.createLinearGradient(0,340,0,840);
 if(priority){g.addColorStop(0,'#48bdf4c0');g.addColorStop(.6,'#1679c9b8');g.addColorStop(1,'#135da6c6');}
 else if(map==='beach'){g.addColorStop(0,'#3ea6f177');g.addColorStop(.6,'#0960c27e');g.addColorStop(1,'#0b63c18c');}
 else{g.addColorStop(0,'#75e0f14f');g.addColorStop(.6,'#168edb6b');g.addColorStop(1,'#1c80bf80');}
 c.fillStyle=g;c.fill();
 const electrified=cells.filter(w=>w.electric);
 if(electrified.length){
  const pulse=electricPulse(time,reduced);c.beginPath();for(const w of electrified)trace(corners(w));
  c.fillStyle='rgba(255,213,25,'+pulse+')';c.shadowColor='#ffe12c';c.shadowBlur=low?0:9+8*pulse;c.fill();c.shadowBlur=0;
 }
 for(const electric of [false,true]){
  c.beginPath();
  for(const w of cells){
   if(!!w.electric!==electric)continue;
   const q=corners(w),adj=[[0,-1],[1,0],[0,1],[-1,0]];
   for(let i=0;i<4;i++){
    const [dx,dy]=adj[i];const near=water.get((w.x+dx)+','+(w.y+dy));
    if(near&&(!electric||near.electric))continue;
    const a=q[i],b=q[(i+1)%4];c.moveTo(a.x,a.y);
    c.quadraticCurveTo((a.x+b.x)/2+(i===1?1.8:i===3?-1.8:0),(a.y+b.y)/2+(i===0?-1.5:i===2?1.5:0),b.x,b.y);
   }
  }
  c.strokeStyle=electric?'#fff39b':'#c7f2ff80';c.lineWidth=electric?2.5:1.3;c.stroke();
 }
 // Batch paths inside the water clip. Low detail uses eight opacity
 // levels for ripples. The electrical pulse and the tile edges stay exact.
 const rings=low?Array.from({length:8},()=>[]):null;
 for(const w of cells){
  if((w.x+w.y)%(low?4:2)!==0)continue;
  const p=referencePoint(w.x+.5,w.y+.5,map),f=reduced?.35:(time*.22+(w.x*19+w.y*31)*.017)%1;
  if(low)rings[Math.floor(f*8)].push([p,3+f*13]);
  else{c.beginPath();c.ellipse(p.x,p.y,3+f*13,(3+f*13)*.30,0,0,Math.PI*2);c.strokeStyle='rgba(220,250,255,'+(1-f)*.38+')';c.lineWidth=1.1;c.stroke();}
 }
 if(low)for(let i=0;i<rings.length;i++){
  if(!rings[i].length)continue;
  c.beginPath();
  for(const [p,r] of rings[i]){c.moveTo(p.x+r,p.y);c.ellipse(p.x,p.y,r,r*.30,0,0,Math.PI*2);}
  c.strokeStyle='rgba(220,250,255,'+(1-(i+.5)/8)*.38+')';c.lineWidth=1.1;c.stroke();
 }
 if(electrified.length){
  c.beginPath();
  for(const w of electrified){
   const p=referencePoint(w.x+.5,w.y+.5,map),flick=reduced?0:Math.sin(time*13+w.x+w.y)*4;
   c.moveTo(p.x-15,p.y+5);c.lineTo(p.x-5,p.y-4+flick);c.lineTo(p.x+2,p.y+4);c.lineTo(p.x+15,p.y-7);
  }
  c.strokeStyle='#fffce0';c.shadowColor='#ffd018';c.shadowBlur=low||electrified.length>48?0:9;c.lineWidth=2.7;c.stroke();c.shadowBlur=0;
 }
 c.restore();
 if(priority)drawPriorityWaterOutline(c,water,map);
}
export function priorityWaterEdges(water,map){
 const groups=[[],[]],neighbors=[[0,-1],[1,0],[0,1],[-1,0]];
 for(const w of water.values()){
  const q=referenceCorners(w.x,w.y,map);
  for(let i=0;i<4;i++){
   const [dx,dy]=neighbors[i],other=water.get((w.x+dx)+','+(w.y+dy));
   if(!other)groups[0].push([q[i],q[(i+1)%4]]);
   if(w.electric&&!other?.electric)groups[1].push([q[i],q[(i+1)%4]]);
  }
 }
 return groups;
}
export function drawPriorityWaterOutline(c,water,map){
 const groups=priorityWaterEdges(water,map);
 c.save();c.lineJoin='round';c.lineCap='round';
 for(let i=0;i<groups.length;i++){
  if(!groups[i].length)continue;
  c.beginPath();for(const [a,b] of groups[i]){c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);}
  c.strokeStyle=i?'#785008':'#063967';c.lineWidth=i?5.4:4.6;c.stroke();
  c.strokeStyle=i?'#fff37c':'#d8faff';c.lineWidth=i?2.7:2.1;c.stroke();
 }
 c.restore();
}
