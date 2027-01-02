import {roundedPath} from './compat69.mjs?v=0969';
// Presentation only. Times are relative to the local receipt of the final state.
import {RESORT_END} from './effect-timing.mjs?v=0969';
export {RESORT_END};
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>clamp(x)**2*(3-2*clamp(x));
export function stormPhase(progress,age){
 const active=age>=0,bolt=age>=.8&&age<RESORT_END;
 return {density:smooth(active?1:progress),front:smooth(age/.8),
   bolt,shock:bolt&&age>=1.8,water:smooth((age-.8)/3)};
}
let clouds,lightning,shock,soft;
function load(src){
 const image=new Image();image.src=new URL(src,import.meta.url).href;return image;
}
export function prepareResort(){
 clouds??=load('./resort-clouds.webp');
 lightning??=load('./resort-lightning.webp');
 shock??=load('./resort-shock.webp');
}
function background(art){
 const canvas=document.createElement('canvas');
 canvas.width=1108;canvas.height=614;
 const c=canvas.getContext('2d');
 c.filter='blur(1.25px)';c.drawImage(art,0,0,1108,614);c.filter='none';
 // Replace the distant rainbow and vacated sky without touching the rooftops.
 const sky=c.createLinearGradient(0,0,0,67);
 sky.addColorStop(0,'#639ad0');sky.addColorStop(1,'#bad4df');
 c.fillStyle=sky;c.beginPath();c.moveTo(536,0);c.lineTo(806,0);c.lineTo(776,52);c.lineTo(722,64);c.lineTo(655,67);c.lineTo(597,48);c.lineTo(540,70);c.fill();
 c.fillStyle='#172f4d44';c.fillRect(0,0,1108,614);
 // Cut out the whole pool, towers and flags. No animated water touches a castle.
 c.fillStyle='#000';c.globalCompositeOperation='destination-out';c.beginPath();
 c.moveTo(0,201);c.lineTo(1108,201);c.lineTo(1108,460);c.lineTo(1070,460);c.lineTo(1089,553);c.lineTo(19,553);c.lineTo(38,460);c.lineTo(0,460);c.closePath();c.fill();
 return canvas;
}
const banks=[[145,21,132,389,47,180],[195,19,79,465,64,240],[366,29,55,525,47,242],[570,29,111,583,81,244],[621,43,91,653,93,276],[684,44,115,752,54,215],[1039,15,87,828,62,174]];
export function drawResort(c,rect,art,progress,age,time,reduced){
 prepareResort();
 const {density:p,front:f,water}=stormPhase(progress,age);
 const t=reduced?0:time,travel=.16*p+.84*f;
 c.save();c.translate(rect.x,rect.y);c.scale(rect.w/1108,rect.h/614);
 c.beginPath();c.rect(0,0,1108,614);c.clip();
 if(p>0){
  soft??=background(art);c.globalAlpha=p;c.drawImage(soft,0,0);c.globalAlpha=1;
 }
 if(clouds.naturalWidth&&p>0){
  for(const j of [0,1,2,6,5,3,4]){
   const [x,y,w,tx,ty,tw]=banks[j],width=w+(tw-w)*travel+45*p*(1-f);
   const left=x+(tx-x)*travel+Math.sin(t*.7+j)*5-width/2;
   const top=y+(ty-y)*travel+Math.sin(t+j)*3-width/4;
   for(const row of [0,1]){
    c.globalAlpha=row?p:Math.min(1,p*8)*(1-p);
    c.drawImage(clouds,j%5*448,row*224,448,224,left,top,width,width/2);
   }
  }
 }
 if(water>0){
  c.globalAlpha=.8*water;
  const tint=c.createLinearGradient(0,173,0,560);
  tint.addColorStop(0,'#5bdde8');tint.addColorStop(.23,'#009dbb55');tint.addColorStop(.89,'#09add54d');tint.addColorStop(1,'#81fffab3');
  c.fillStyle=tint;c.beginPath();
  for(let x=111;x<=993;x+=3)c.lineTo(x,201-23*water+Math.sin(x*.08+t*4)*1.6);
  c.lineTo(930,260);c.lineTo(930,456);c.lineTo(1050,456);c.lineTo(1066,552+10*water);c.lineTo(42,552+10*water);c.lineTo(58,456);c.lineTo(167,456);c.lineTo(167,260);c.closePath();c.fill();
 }
 c.restore();
}
export function discharge(c,rect,age,reduced){
 if(!stormPhase(1,age).bolt||!lightning?.naturalWidth)return;
 const tick=Math.floor((age-.8)*12),i=reduced?13:tick<24?tick:10+(tick-24)%14;
 c.save();c.translate(rect.x,rect.y);c.scale(rect.w/1108,rect.h/614);
 c.globalCompositeOperation='screen';c.globalAlpha=reduced?.66:1;
 c.drawImage(lightning,i%4*640,Math.floor(i/4)*432,640,432,114,83,850,492);
 c.restore();
}
export function startled(c,p,x,y,h,age,reduced){
 if(!stormPhase(1,age).shock||!shock?.naturalWidth)return false;
 const id=p.character,t=reduced?0:age;
 c.save();c.translate(x+(reduced?0:Math.sin(t*64+p.id)*h*.04),y-h*(.12+.08*Math.abs(Math.sin(t*13))));
 c.scale(h/100,h/100);c.rotate(.07*Math.sin(t*40));
 const light=c.createRadialGradient(0,-50,10,0,-50,72);
 light.addColorStop(0,'#ffca19');light.addColorStop(1,'#fff43a00');c.fillStyle=light;c.fillRect(-72,-122,144,144);
 c.beginPath();for(let i=0;i<44;i++){
  const a=i*Math.PI/22,r=48+(i%2)*14+Math.sin(i*7+t*37)*5;
  c.lineTo(Math.cos(a)*r,-50+Math.sin(a)*r*1.1);
 }
 c.closePath();c.strokeStyle='#ffcf24';c.lineWidth=6;c.stroke();c.strokeStyle='#fffedb';c.lineWidth=2;c.stroke();
 c.save();if(Boolean(p.team)!==[2,7].includes(id))c.scale(-1,1);
 c.drawImage(shock,id%4*240,Math.floor(id/4)*240,240,240,-52,-102,104,104);c.restore();
 c.translate(x<130?93:x>1542?-93:p.team?93:-93,58);c.fillStyle='#fff7dc';c.beginPath();roundedPath(c,-46,-146,92,33,16);c.fill();
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#341c15';c.font='bold 19px system-ui';c.fillText('앗따거!',0,-130);
 c.restore();return true;
}
