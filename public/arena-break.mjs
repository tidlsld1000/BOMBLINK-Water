// Visual-only terrain breakup. No game state or collision data is modified.
const clamp=v=>Math.max(0,Math.min(1,v));
const rand=(i,k)=>{const a=Math.sin(i*127.1+k*311.7)*43758.5453;return a-Math.floor(a);};
const smooth=v=>v*v*(3-2*v);
export function breakStrength(phase,map){
 if(!phase||map!=='candy')return 0;
 if(phase.phase==='enter')return smooth(clamp(phase.f*1.65));
 if(phase.phase==='exit')return 1-smooth(phase.f);
 return 1;
}
// A jittered triangulated patch spans both sides of the divider. Each piece
// carries the matching pixels from the arena art as it lifts away.
export function breakMesh(row,project){
 const cols=6,rows=4,points=[];
 for(let j=0;j<=rows;j++){
  const line=[];
  for(let i=0;i<=cols;i++){
   const edge=i===0||j===0||i===cols||j===rows,n=j*(cols+1)+i;
   const x=11.5+(i-cols/2)*.77+(edge?0:(rand(n,1)-.5)*.31);
   const y=row+.5+(j-rows/2)*.78+(edge?0:(rand(n,2)-.5)*.28);
   line.push(project(x,y));
  }
  points.push(line);
 }
 const pieces=[];
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const a=points[j][i],b=points[j][i+1],d=points[j+1][i],e=points[j+1][i+1];
  const tris=(i+j)%2?[[a,b,d],[b,e,d]]:[[a,b,e],[a,e,d]];
  for(const tri of tris){
   const n=pieces.length,x=tri.reduce((s,p)=>s+p.x,0)/3,y=tri.reduce((s,p)=>s+p.y,0)/3;
   const distance=Math.hypot((i+.5-cols/2)/(cols/2),(j+.5-rows/2)/(rows/2));
   pieces.push({tri,x,y,distance,n});
  }
 }
 return pieces;
}
function path(c,pts){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();}
// Sample the original arena surface, including the painted candy blocks.
// The meshes and all offsets exist only on the render layer.
function textured(c,art,rect,pts){
 const x=Math.min(...pts.map(p=>p.x)),y=Math.min(...pts.map(p=>p.y));
 const w=Math.max(...pts.map(p=>p.x))-x,h=Math.max(...pts.map(p=>p.y))-y;
 if(w<.1||h<.1)return;
 c.save();path(c,pts);c.clip();
 c.drawImage(art,(x-rect.x)/rect.scale,(y-rect.y)/rect.scale,w/rect.scale,h/rect.scale,x,y,w,h);
 c.restore();
}
const opened=(p,amount)=>p.distance<.27+amount*.86;
function blockPieces(row,project){
 const blocks=[];
 // The icing-topped central line has its own raised, thick blocks.
 for(let j=-2;j<2;j++){
  const y=row+.5+j*.78;
  const a=project(11,y),b=project(12,y),d=project(11,y+.78),e=project(12,y+.78);
  const n=j+2,height=24+7*a.scale;
  const pts=[{x:a.x,y:a.y-height},{x:b.x,y:b.y-height},{x:e.x,y:e.y},{x:d.x,y:d.y}];
  blocks.push({tri:pts,x:(a.x+e.x)/2,y:(a.y+e.y)/2,distance:Math.abs(j+.5)/2,n});
 }
 return blocks;
}
function candyChip(c,p,center,strength,art,rect,block=false){
 const dx=p.x-center.x,dy=p.y-center.y,sign=dx<0?-1:1,
  weight=1-p.distance*.47;
 const ox=block?(p.n%2?1:-1)*(22+18*p.n)*strength:dx*strength*.34;
 const oy=block?-(30+rand(p.n,3)*63)*strength:dy*.24*strength-(12+rand(p.n,3)*35)*weight*strength;
 const angle=(block?sign*.4:(rand(p.n,4)-.5)*.55)*strength;
 c.save();c.translate(p.x+ox,p.y+oy);c.rotate(angle);c.translate(-p.x,-p.y);
 c.save();c.translate(0,block?17:9);path(c,p.tri);
 c.fillStyle=block?'#875035':'#b67d42';c.fill();c.restore();
 textured(c,art,rect,p.tri);
 c.restore();
}
export function drawArenaBreak(c,{map,row,phase,project,art,rect,reduced=false,front=false}){
 const amount=breakStrength(phase,map);
 if(!amount||!art||art.complete===false||!art.naturalWidth)return;
 const center=project(11.5,row+.5),pieces=breakMesh(row,project),blocks=blockPieces(row,project);
 if(!front){
  // Depth is painted under the original tile fragments; no alien decal.
  c.save();c.globalAlpha=Math.min(1,amount*3);
  const deep=c.createLinearGradient(0,center.y-85,0,center.y+95);
  deep.addColorStop(0,'#9f5e35');deep.addColorStop(.42,'#57301e');deep.addColorStop(1,'#361a12');
  c.fillStyle=deep;
  for(const p of pieces)if(opened(p,amount)){path(c,p.tri);c.fill();}
  // Cover the old raised central wall before moving the real wall pixels.
  c.fillStyle=deep;
  for(const b of blocks){path(c,b.tri);c.fill();}
  c.restore();
 }
 // Place back fragments behind the body and the near fragments in front.
 // This makes the body appear to pass through the dividing wall.
 const ordered=pieces.filter(p=>opened(p,amount)&&Math.abs(p.x-center.x)>21)
  .concat(blocks.map(b=>({...b,block:true}))).sort((a,b)=>a.y-b.y);
 for(const p of ordered){
  if((p.y>=center.y)!==front)continue;
  candyChip(c,p,center,amount,art,rect,p.block);
 }
 if(front&&phase.phase==='enter'){
  // Smaller chips tumble out from the opening with the emerging character.
  const f=phase.f,fade=Math.sin(f*Math.PI);
  for(let i=0;i<(reduced?12:30);i++){
   const a=i*2.399963,dx=Math.cos(a)*(65+rand(i,1)*155)*f;
   const lift=Math.sin(f*Math.PI)*(40+rand(i,2)*128);
   c.save();c.globalAlpha=fade;c.translate(center.x+dx,center.y+Math.sin(a)*63*f-lift);
   c.rotate(a+f*5);const r=4+rand(i,3)*9;
   const pts=[{x:-r,y:-r*.55},{x:r*.65,y:-r},{x:r,y:r*.55},{x:-r*.4,y:r}];
   path(c,pts);c.fillStyle=i%3===0?'#fff1d0':i%3===1?'#b77843':'#de9d63';c.fill();
   c.restore();
  }
 }
}

