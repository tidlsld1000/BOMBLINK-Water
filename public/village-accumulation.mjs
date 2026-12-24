// Background-only accumulation shares the match clock. The court remains playable.
const BASE=289,WIDTH=1672,TAU=Math.PI*2;
const clamp=v=>Math.max(0,Math.min(1,v));
export function villageAccumulationSurface(map,x,progress){
 const p=clamp(progress);
 // The central blossom tree and the front beach villa occupy these hills.
 const center=map==='blossom'?820:1000;
 const peak=map==='blossom'?255:252;
 const mound=Math.exp(-Math.pow((x-center)/265,2));
 return BASE-p*(102+(peak-102)*mound);
}
const rand=(i,k)=>{const n=Math.sin(i*127.1+k*311.7)*43758.5453;return n-Math.floor(n);};
const textures=new Map();
export function prepareVillageAccumulation(map){
 if(!['beach','blossom'].includes(map)||typeof document==='undefined')return null;
 if(textures.has(map))return textures.get(map);
 const layer=document.createElement('canvas');layer.width=WIDTH;layer.height=BASE;
 drawDetails(layer.getContext('2d'),map==='blossom');textures.set(map,layer);
 return layer;
}
function drawDetails(c,flower){
 for(let i=0;i<850;i++){
  const x=rand(i,1)*WIDTH,y=40+rand(i,2)*249;
  if(flower){
   c.save();c.translate(x,y);c.rotate(rand(i,3)*TAU);
   c.fillStyle=['#fff0f7','#ffb8d5','#e98eb6','#ffd5e7'][i%4];
   c.beginPath();c.ellipse(0,0,2+rand(i,4)*4,1.3+rand(i,5)*2,0,0,TAU);c.fill();c.restore();
  }else{
   c.strokeStyle=i%3?'#b5f7f1aa':'#e8ffffcc';c.lineWidth=1+rand(i,4);
   c.beginPath();c.ellipse(x,y,3+rand(i,3)*12,1.1,0,0,Math.PI);c.stroke();
  }
 }
}
export function drawVillageAccumulation(c,map,progress,time,reduced=false){
 if(!['beach','blossom'].includes(map))return;
 const p=clamp(progress),flower=map==='blossom';
 if(p<=0)return;
 c.save();c.beginPath();c.moveTo(0,BASE);
 for(let x=0;x<=WIDTH;x+=8){
  const wave=(flower?2.2:3.3)*p*Math.sin(x*.038+(reduced?0:time*2));
  c.lineTo(x,villageAccumulationSurface(map,x,p)+wave);
 }
 c.lineTo(WIDTH,BASE);c.closePath();
 const g=c.createLinearGradient(0,30,0,BASE);
 const colors=flower?['#ffe0ed','#f6aacb','#dc7ba9']:['#a6f4ef','#40c4d7','#218fb7'];
 colors.forEach((v,i)=>g.addColorStop(i/2,v));c.fillStyle=g;c.fill();c.clip();
 const texture=prepareVillageAccumulation(map);
 if(texture)c.drawImage(texture,0,0,WIDTH,BASE);
 else drawDetails(c,flower);

 c.restore();
}
