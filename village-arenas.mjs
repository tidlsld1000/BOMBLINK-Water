import {roundedPath} from './compat69.mjs?v=0969';
import {CANDY_FOREST} from './candy-supply.mjs?v=0932';
// Decorations for the illustrated village arenas. Positions use the same
// projection as players, water, supplies and collision tiles.
const TAU=Math.PI*2;
function shape(c,pts,fill,stroke){
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
 c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();}
}
function oval(c,x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=color;c.fill();}
function flower(c,x,y,r,color){
 for(let i=0;i<5;i++){const a=i*TAU/5-Math.PI/2;oval(c,x+Math.cos(a)*r*.53,y+Math.sin(a)*r*.53,r*.47,r*.47,color);}
 oval(c,x,y,r*.24,r*.24,'#ffe18a');
}
function star(c,x,y,r,color){
 shape(c,Array.from({length:10},(_,i)=>{const a=i*Math.PI/5-Math.PI/2,s=i%2?r*.45:r;return [x+Math.cos(a)*s,y+Math.sin(a)*s];}),color,'#d48a54');
}
export function drawVillageDivider(c,p,map,strength){
 if(strength<=0)return;
 c.save();c.globalAlpha=Math.min(1,strength*5);c.translate(p.x,p.y);c.scale(p.scale,p.scale);
 oval(c,0,3,24,8,'#49334855');
 const colors=map==='blossom'?['#ffc4dc','#df709f','#ffe0ee']:map==='candy'?['#ffc39a','#c66c46','#fff0c6']:['#f6d797','#b77f4b','#fff3cb'];
 shape(c,[[-20,-9],[0,-16],[20,-9],[20,0],[0,8],[-20,0]],colors[1],colors[1]);
 shape(c,[[-20,-9],[0,-17],[20,-9],[0,-1]],colors[0],colors[1]);
 if(map==='blossom')flower(c,0,-12,17,colors[2]);
 else if(map==='candy'){
  oval(c,0,-14,15,12,colors[2]);c.strokeStyle='#ef718d';c.lineWidth=3;
  c.beginPath();for(let i=0;i<=32;i++){const a=i*.28,r=1+i*.34,x=Math.cos(a)*r,y=-14+Math.sin(a)*r*.7;i?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();
 }else{
  oval(c,0,-12,16,11,colors[2]);c.strokeStyle='#c3955e';c.lineWidth=1.7;
  for(let i=-2;i<=2;i++){c.beginPath();c.moveTo(0,-5);c.lineTo(i*5,-19+Math.abs(i)*2);c.stroke();}
 }
 c.restore();
}
export function drawVillageCastle(c,p,team,map){
 const main=team?'#48b976':'#398df0',light=team?'#a9f0ad':'#9bd7ff',dark=team?'#166c48':'#18569e';
 const trim=map==='blossom'?'#ffdfeb':map==='candy'?'#ffe3a7':'#ffe3a1';
 c.save();c.translate(p.x,p.y);c.scale(p.scale,p.scale);
 oval(c,0,3,70,16,'#283b5555');
 shape(c,[[-53,-45],[42,-45],[57,-35],[57,-2],[-38,8],[-53,-2]],trim,'#8b725c');
 shape(c,[[-38,-33],[57,-43],[57,-2],[-38,8]],'#e9c99f','#947752');
 function tower(x,y,r,h){
  const g=c.createLinearGradient(x-r,0,x+r,0);g.addColorStop(0,light);g.addColorStop(.6,main);g.addColorStop(1,dark);
  c.fillStyle=g;c.fillRect(x-r,y-h,r*2,h);oval(c,x,y,r,5,dark);oval(c,x,y-h,r,5,light);
  shape(c,[[x-r-4,y-h],[x,y-h-r*1.8],[x+r+4,y-h]],main,dark);
  shape(c,[[x-r-4,y-h],[x,y-h-r*1.8],[x-2,y-h]],light);
  c.fillStyle='#644b39';c.beginPath();roundedPath(c,x-4,y-h*.65,8,13,4);c.fill();
  c.strokeStyle='#86613a';c.lineWidth=2;c.beginPath();c.moveTo(x,y-h-r*1.8);c.lineTo(x,y-h-r*1.8-13);c.stroke();
  shape(c,[[x,y-h-r*1.8-13],[x+15,y-h-r*1.8-9],[x,y-h-r*1.8-5]],main);
 }
 tower(-40,0,19,62);tower(42,-5,19,68);tower(1,-5,22,83);
 c.restore();
}
export function drawVillageMonster(c,p,map,age,reduced=false){
 const grow=Math.min(1,Math.max(0,age/2)),burst=age>=4,fade=burst?Math.max(0,1-(age-4)/.7):1;
 c.save();c.translate(p.x,p.y);c.globalAlpha=fade;

 if(!burst){
  const bob=reduced?0:Math.sin(age*12)*5;c.translate(0,-55*grow+bob*grow);c.scale(grow,grow);
  if(map==='blossom')flower(c,0,0,59,'#ff93bc');
  else if(map==='candy'){oval(c,0,0,49,49,'#ffb76b');c.strokeStyle='#fff1c4';c.lineWidth=8;c.beginPath();for(let i=0;i<65;i++){const a=i*.15,r=i*.65;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?c.lineTo(x,y):c.moveTo(x,y);}c.stroke();}
  else star(c,0,0,57,'#ffb169');
  oval(c,-13,-1,4,6,'#573b3a');oval(c,13,-1,4,6,'#573b3a');
 }else{
  for(let i=0;i<12;i++){const a=i*TAU/12,r=25+(age-4)*140;oval(c,Math.cos(a)*r,Math.sin(a)*r*.5-25,5,5,map==='blossom'?'#ff91bf':map==='candy'?'#ffbf66':'#71e7ed');}
 }
 c.restore();
}
// The balloons rise from different parts of the village, independently of
// the water balloons and any match or collision state.
const candyBalloons=[
 [123,224,0,10,22],[225,257,4,8,24],[392,193,7,9,20],
 [514,248,2,11,25],[672,208,5,10,23],[806,261,1,8,22],
 [958,198,8,10,22],[1115,254,3,11,25],[1260,190,5,8,21],
 [1398,249,0,10,24],[1548,211,6,9,22],[1630,260,9,8,23]
];
const balloonColors=[['#fff0f7','#ed85bb','#b6477e'],['#fff6dc','#ffd080','#d48c37'],['#e2fcff','#77c8f5','#4077b0'],['#f7e8ff','#c9a1ef','#8154af'],['#f0ffe0','#a9e397','#51965e']];
export function drawCandyBalloons(c,time,reduced=false,low=false){
 if(reduced)return;
 c.save();c.beginPath();c.rect(0,0,1672,289);c.clip();
 for(let i=0;i<candyBalloons.length;i++){
  if(low&&i%2)continue;
  const [originX,originY,phase,r,speed]=candyBalloons[i],life=(originY+34)/speed;
  const t=(time+phase)%(life+1.8);if(t>=life)continue;
  const x=originX+Math.sin(t*.9+i)*9+Math.sin(t*.3+i*2)*5,y=originY-t*speed;
  const alpha=Math.min(1,t*1.6,(life-t)*1.2)*.91;
  c.save();c.translate(x,y);c.rotate(Math.sin(t*1.1+i)*.12);c.globalAlpha=alpha;
  c.beginPath();c.moveTo(0,r*.88);c.bezierCurveTo(3,r*1.3,-4,r*2,2,r*3.2);
  c.strokeStyle='#aa817c';c.lineWidth=.9;c.stroke();
  const [highlight,body,dark]=balloonColors[i%balloonColors.length];
  const g=c.createRadialGradient(-r*.36,-r*.38,1,0,0,r*1.23);
  g.addColorStop(0,highlight);g.addColorStop(.5,body);g.addColorStop(1,dark);
  c.beginPath();c.ellipse(0,0,r,r*1.18,0,0,TAU);c.fillStyle=g;c.fill();
  shape(c,[[0,r*1.02],[-3,r*1.38],[3,r*1.38]],dark);
  c.globalAlpha=alpha*.7;oval(c,-r*.32,-r*.44,r*.17,r*.24,'#fff');c.restore();
 }
 c.restore();
}
// Only settled sugar is drawn. No airborne powder or snow in this map.
const sugarRand=(i,salt=0)=>{
 const n=Math.sin((i+1)*127.1+(salt+1)*311.7)*43758.5453123;
 return n-Math.floor(n);
};
const sugarColors=['#fff8e8','#fffdf6','#ffe4e9','#ffffff'];
// A deep, opaque powdered-sugar drift climbs from the base of the village
// towards the foreground house. At full time the pink front house is
// completely behind the drift, while the court remains unobscured.
const SUGAR_BASE=289;
const sugarPeakProfile=[
 [0,47],[85,63],[170,79],[255,75],[345,59],[435,74],[525,58],
 [615,79],[705,73],[785,105],[855,132],[900,181],[946,208],
 [1002,218],[1060,219],[1114,202],[1162,160],[1218,102],
 [1300,79],[1385,66],[1470,70],[1570,61],[1672,48]
];
function sugarPeakAt(x){
 for(let i=1;i<sugarPeakProfile.length;i++)if(x<=sugarPeakProfile[i][0]){
  const [a,h0]=sugarPeakProfile[i-1],[b,h1]=sugarPeakProfile[i],v=Math.max(0,Math.min(1,(x-a)/(b-a))),f=v*v*(3-2*v);
  return h0+(h1-h0)*f;
 }
 return sugarPeakProfile.at(-1)[1];
}
export function candySugarSurface(x,p){
 const top=SUGAR_BASE-sugarPeakAt(x)*Math.max(0,Math.min(1,p));
 // The grove occupies a raised hillside. Keep it clear of even the final
 // powder bank, softly tapering the protected area into the adjacent hills.
 const distance=Math.max(CANDY_FOREST.x-x,x-(CANDY_FOREST.x+CANDY_FOREST.w),0);
 const protect=Math.max(0,1-distance/28);
 return top+Math.max(0,CANDY_FOREST.y+CANDY_FOREST.h+9-top)*protect;
}
const deepSugarGrains=Array.from({length:2500},(_,i)=>({
 x:sugarRand(i,20)*1672,depth:sugarRand(i,21),size:.65+sugarRand(i,22)*1.85
}));
function drawDeepSugar(c,p){
 c.save();c.beginPath();c.moveTo(0,SUGAR_BASE);
 for(let x=0;x<=1672;x+=8)c.lineTo(x,candySugarSurface(x,p));
 c.lineTo(1672,SUGAR_BASE);c.closePath();
 const g=c.createLinearGradient(0,candySugarSurface(1030,p),0,SUGAR_BASE);
 g.addColorStop(0,'#fffdf1');g.addColorStop(.38,'#fff5dc');g.addColorStop(.73,'#f7e8d9');g.addColorStop(1,'#e9d4cd');
 c.fillStyle=g;c.fill();c.clip();
 // Gentle piles and folds in the fine powder, not a translucent veil.
 for(let i=0;i<24;i++){
  const x=i*74+21,y=candySugarSurface(x,p)+(18+18*sugarRand(i,24))*p;
  const rx=55+34*sugarRand(i,25),ry=(9+17*sugarRand(i,26))*p;
  c.save();c.translate(x,y);c.scale(rx,Math.max(.2,ry));
  const glow=c.createRadialGradient(0,0,0,0,0,1);
  glow.addColorStop(0,'#ffffffb8');glow.addColorStop(.6,'#fffdf366');glow.addColorStop(1,'#ffffff00');c.fillStyle=glow;
  c.beginPath();c.arc(0,0,1,0,TAU);c.fill();c.restore();
 }
 // Stable, tiny crystals embedded throughout the visible accumulated bank.
 for(let i=0;i<deepSugarGrains.length;i++){
  const a=deepSugarGrains[i],top=candySugarSurface(a.x,p);
  if(a.depth>p)continue;
  const y=SUGAR_BASE-a.depth*sugarPeakAt(a.x);
  if(y<top)continue;
  c.globalAlpha=i%7===0?.45:.58;
  c.fillStyle=i%7===0?'#d9c3bf':i%3===0?'#ffe8df':'#ffffff';
  c.beginPath();c.ellipse(a.x,y,a.size,a.size*.78,0,0,TAU);c.fill();
 }
 c.globalAlpha=.72;c.strokeStyle='#fffdf4';c.lineWidth=2.2;
 c.beginPath();for(let x=0;x<=1672;x+=8){const y=candySugarSurface(x,p)+1;x?c.lineTo(x,y):c.moveTo(x,y);}
 c.stroke();c.restore();
}
// Thin deposits collect on the remaining four walls and caramel tiles.
const sugarBanks=[
 ...Array.from({length:14},(_,i)=>({x:90+i*115,y:842+Math.sin(i*2.1)*5,rx:76,ry:17})),
 ...Array.from({length:5},(_,i)=>({x:127-i*22,y:351+i*111,rx:34,ry:25})),
 ...Array.from({length:5},(_,i)=>({x:1545+i*22,y:351+i*111,rx:34,ry:25}))
];
const settledSugar=Array.from({length:2100},(_,i)=>{
 const bank=sugarBanks[i%sugarBanks.length],a=sugarRand(i,8)*TAU,r=Math.sqrt(sugarRand(i,9));
 const rim=i%5!==0;
 return {x:rim?bank.x+Math.cos(a)*bank.rx*r:149+sugarRand(i,10)*1374,
  y:rim?bank.y+Math.sin(a)*bank.ry*r:335+sugarRand(i,11)*499,
  size:(rim?1.2:.55)+sugarRand(i,12)*(rim?2.4:1.2),at:sugarRand(i,13),rim};
});
export function drawCandySugarAccumulation(c,progress){
 const p=Math.max(0,Math.min(1,progress));if(p===0)return;
 c.save();
 drawDeepSugar(c,p);
 for(const b of sugarBanks){
  const rx=b.rx*(.65+.35*p),ry=b.ry*(.35+.65*p);
  c.save();c.translate(b.x,b.y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,'rgba(255,252,238,'+(p*.80)+')');
  g.addColorStop(.52,'rgba(255,245,233,'+(p*.60)+')');
  g.addColorStop(1,'rgba(255,248,240,0)');
  c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,TAU);c.fill();c.restore();
 }
 for(let i=0;i<settledSugar.length;i++){
  const g=settledSugar[i];
  if(g.at>=p)continue;
  c.globalAlpha=Math.min(1,(p-g.at)*10)*(g.rim?.76:.46);
  c.fillStyle=sugarColors[i%4];c.beginPath();c.ellipse(g.x,g.y,g.size,g.size*.64,0,0,TAU);c.fill();
 }
 c.restore();
}
export function drawVillageDrift(c,map,time,reduced,layer='background'){
 if(reduced||map==='candy')return;
 if(map==='blossom'){
  // Separate distant petals from those crossing the playing surface.
  const foreground=layer==='foreground',count=foreground?38:32;
  const wrap=(n,m)=>((n%m)+m)%m;
  for(let i=0;i<count;i++){
   const seed=i+(foreground?101:1),phase=seed*2.399963;
   const x=wrap(seed*173+time*(19+seed%7*4)+Math.sin(time*.7+phase)*30,1732)-30;
   const y=foreground
    ? 290+wrap(seed*83+time*(9+seed%5*2)+Math.sin(time*.9+phase)*17,640)
    : wrap(seed*71+time*(5+seed%4*2),300);
   const size=foreground?5+seed%5:2.5+seed%3;
   c.save();c.translate(x,y);c.rotate(phase+Math.sin(time*1.8+phase)*.7+time*.35);
   c.scale(size, size*(.45+.45*Math.abs(Math.sin(time*1.9+phase))));
   c.globalAlpha=foreground?.78:.67;
   c.beginPath();c.moveTo(-1,0);c.bezierCurveTo(-.55,-.8,.35,-.85,1,-.18);
   c.quadraticCurveTo(.75,.05,.88,.27);c.bezierCurveTo(.2,.85,-.6,.65,-1,0);
   c.fillStyle=seed%3===0?'#ff8fbd':seed%3===1?'#ffc2db':'#fff0f6';c.fill();c.restore();
  }
  return;
 }
 if(layer==='foreground')return;
 for(let i=0;i<22;i++){
  const x=(i*173+time*(map==='beach'?9:15))%1672,y=(i*89+time*(5+i%4))%290;
  c.save();c.translate(x,y);c.rotate(time*.5+i);c.globalAlpha=.42;
  oval(c,0,0,3,1.5,map==='blossom'?'#ff97c4':map==='candy'?'#ffe3a8':'#b6fff0');c.restore();
 }
}
