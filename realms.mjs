import {accumulationProgress,FINALE_SECONDS} from './effect-timing.mjs?v=0960';
export {FINALE_SECONDS};
import {layerSize,decorationFrameKey} from './render-budget.mjs?v=0960';
import {flightPose,paintDragon} from './dragon-flight.mjs';
// Coordinates match the illustrated plates, normalized to 1450 x 1084.
const {sin,cos,PI,abs}=Math,tau=2*PI,cl=x=>Math.max(0,Math.min(1,x)),ease=x=>cl(x)**2*(3-2*cl(x)),frac=x=>x-Math.floor(x),rand=n=>frac(43978*sin(n*635.31+17));
let c,low;
function dot(x,y,w,h,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()}
function line(x,y,X,Y,w,color){c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function mist(x,y,w,h,col,a){
 if(a<.005)return;
 c.save();c.globalAlpha*=cl(a);c.translate(x,y);c.scale(w,h);
 const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,col);g.addColorStop(1,col+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
}
function spark(x,y,w,col='#fffca4'){
 if(w<.4)return;
 mist(x,y,2*w,2*w,col,.9);
 c.fillStyle='#fffef2';c.beginPath();
 for(let j=0;j<8;j++){let r=j%2?.19*w:w;c.lineTo(x+cos(j*PI/4)*r,y+sin(j*PI/4)*r*1.32)}
 c.fill()
}
function rock(x,y,r,a){
 mist(x,y,r*2.6,r*2.6,'#ff5c00',.91);
 c.save();c.translate(x,y);c.rotate(a);c.fillStyle='#461914';c.strokeStyle='#ff9b23';c.lineWidth=r*.14;c.beginPath();
 for(let i=0;i<9;i++){let d=r*(.76+.37*rand(i));c.lineTo(d*cos(tau*i/9),d*sin(tau*i/9))}
 c.closePath();c.fill();c.stroke();line(-.6*r,.4*r,.28*r,-.42*r,r*.12,'#ff6822');line(-.16*r,0,.3*r,.22*r,r*.08,'#ffd159');c.restore()
}
export function paintArrival(ctx,item,q,f,t){
 const type=item.from?.carrier;
 if(type!=='radiance'&&type!=='meteor')return false;
 c=ctx;
 const x=q.x,y=q.y;
 if(f>=1){
  const k=cl(1-(t-item.landAt)/.38);
  if(k>0)mist(x,y,72,36,type==='meteor'?'#ff8a29':'#fff786',k);
  return false;
 }
 if(type==='radiance'){
  floorSpirit(ctx,q,f,t);
 }else{
  const pos=u=>[836+(x-836)*u,148+(y-148)*u*u-415*u*(1-u)];
  mist(x,y,39,12,'#ff6524',.75);
  for(let j=10;j>0;j--)mist(...pos(Math.max(0,f-j*.007)),23-j,22-j,'#ff7f14',.85-j*.064);
  rock(...pos(f),11+10*f,7*t)
 }
 return true
}
function vapour(t,hot){
 for(let j=0;j<12;j++){
  const f=frac(t/12+j*.317),x=725+(rand(j+7)-.5)*(hot?1920:1750)*(1-.53*f),y=hot?23+61*f:290-118*f;
  const w=(.4+.6*(1-f))*(150+100*rand(j)),a=sin(f*PI)*(hot?.47:.58);
  for(let i=0;i<7;i++)mist(x+w*(i-3)*.26,y-w*.18*rand(i+8*j),w*.54,w*(.18+rand(i)*.18),hot?'#2a161a':i%2?'#fffaf7':'#e6eeff',a)
 }
}
function falls(t,x,y,X,Y,w,hot=false){
 for(let i=0;i<(low?12:32);i++){
  let f=frac(rand(i)+t*(.73+rand(i+3)*.51)),a=(rand(i+1)-.5)*w;
  const at=k=>[x+(X-x)*k+a+1.6*sin(i+6*k+t),y+(Y-y)*k];
  line(...at(f),...at(Math.min(1,f+.04+rand(i)*.16)),.8+rand(i+55)*1.65,hot?i%3?'#ff8a1477':'#fff380ba':i%4?'#ebffff79':'#ffd5ff6a')
 }
 for(let i=0;i<6;i++){let f=frac(t*.5+rand(i));mist(X+w*.7*sin(i+t),Y-24*f,25+18*f,14+18*f,hot?'#ff6710':'#f4fcff',.42*(1-f))}
}
function balloon(x,y,r,t,col){
 c.save();c.translate(x+17*sin(t*.31+y),y+11*cos(t*.47+x));c.scale(r,r);
 for(let i of [-1,1])line(i*.6,.42,i*.17,1.38,.04,'#835729');
 dot(0,0,1,1.04,col);dot(0,0,.7,1.04,'#ffdf95');dot(0,0,.33,1.04,col);
 mist(-.4,-.47,.88,.81,'#ffffff',.81);c.fillStyle='#8d5332';c.fillRect(-.19,1.28,.38,.34);c.restore()
}
function fairies(t,age){
 const gather=ease(age/.8)*(1-ease((age-2.1)/1.15));
 const points=[];
 for(let j=0;j<6;j++){
  const a=t*.64+j*PI;
  let x,y;
  if(j<2){x=720+300*sin(a);y=-9+(x-720)**2*.00185+22*cos(2*a)}
  else if(j<4){x=(j===2?290:1060)+131*sin(a);y=147+56*sin(2*a)}
  else{x=725+108*cos(a);y=168+88*sin(a)}
  const b=tau*cl((age-.72)/1.36)+j*tau/6;
  x+=(725+75*cos(b)-x)*gather;y+=(182+48*sin(b)-y)*gather;
  const col=['#fff279','#ff9bd7','#89ffff'][j%3];
  for(const [X,Y] of points)if(Math.hypot(x-X,y-Y)<33)spark(x,y,13);
  points.push([x,y]);mist(x,y,28,28,col,.87);
  for(let k=0;k<7;k++){let u=frac(t*1.5+rand(k+j));spark(x-29*u+sin(k*7)*6,y+u*26+cos(k*3)*7,3*(1-u),col)}
  for(let d of [-1,1]){
   c.save();c.translate(x,y);c.rotate(d*(.65+.5*sin(t*21+j)));dot(0,-9,4,10,'#fffff6e0');dot(0,-8,2.4,7,col);c.restore()
  }
  dot(x,y,3,7,'#ffe298');dot(x,y-6,3.7,3.7,'#fffce2')
 }
 for(let i=0;i<7;i++){
  const x=926+43*i,y=116+7*i;
  const dist=Math.hypot(points[3][0]-x,points[3][1]-y);
  spark(x,y,3+2*sin(i-t*2)+10*cl(1-dist/85))
 }
 if(age>2&&age<3)for(let i=0;i<49;i++){const u=age-2,r=65+u*(80+rand(i)*90);spark(725+r*cos(i*2.4),182+r*sin(i*2.4),7*(1-u))}
}
function sky(bg,sheet,t,time,m){
 for(const [x,y,w,h] of [[81,0,396,276],[1100,12,166,171],[1162,89,240,237]]){
  c.save();c.beginPath();c.ellipse(x+w/2,y+h/2,w*.53,h*.53,0,0,tau);c.clip();
  c.drawImage(bg,x*bg.width/1450,y*bg.height/1084,w*bg.width/1450,h*bg.height/1084,x,y+3.1*sin(t*.82+x),w,h);c.restore()
 }
 for(const a of [[313,122,309,265,36],[355,106,353,257,49],[396,96,405,239,23],[441,99,429,208,13],[1153,99,1146,149,9],[1246,212,1236,294,30],[1326,208,1320,294,16],[542,268,527,335,22],[610,268,606,309,12],[889,268,894,325,13],[936,268,947,331,19]])falls(t,...a);
 balloon(48,148,24,t,'#d17756');balloon(1390,167,23,t,'#bb5973');balloon(1053,50,13,t,'#6999ae');
 vapour(t,false);
 const age=m?time-m.start:-1,cast=ease(age/.9)*(1-ease((age-1.8)/.94));
 c.save();c.globalCompositeOperation='screen';
 mist(725,197,90,115,'#ffdb77',.55+.38*sin(t*1.63));
 for(let j=0;j<3;j++){
  c.save();c.translate(725,188);c.rotate((j-1)*.33+.07*sin(t*.58));
  const g=c.createLinearGradient(0,0,0,710);g.addColorStop(0,'#fff5b87b');g.addColorStop(.48,'#fff5c52d');g.addColorStop(1,'#fff8bb00');
  c.beginPath();c.moveTo(-6,0);c.lineTo(-110,720);c.lineTo(85,720);c.lineTo(6,0);c.fillStyle=g;c.fill();c.restore()
 }
 for(let d of [-1,1]){
  const x=725+d*37,y=202-61*cast;
  line(725+d*12,172,x,y,7,'#fff6cb');mist(x,y,23,25,'#fff7b1',cast)
 }
 c.restore();
 for(let j=0;j<55;j++){
  let u=frac(t*.22+rand(j));spark(725+(rand(j+66)-.5)*720*u+11*sin(t+j),193+u*u*399,5*sin(PI*u))
 }
 for(let j=0;j<23;j++){
  let x=463+523*rand(j);spark(x,7+.00165*(x-720)**2,6*Math.max(0,sin(t*2+j))**6)
 }
 fairies(t,age);
 const veil=ease(accumulationProgress('sky',time,50));
 if(veil>0){
  const g=c.createLinearGradient(0,0,0,377);
  g.addColorStop(0,'#fffefa');g.addColorStop(.67,'#fff5db');g.addColorStop(.91,'#fffef7');g.addColorStop(1,'#fffef700');
  c.save();c.globalAlpha=veil;c.fillStyle=g;c.fillRect(0,0,1450,377);c.restore()
 }
 if(m&&sheet){
  const k=m.kind,h=sheet.height/2,w=sheet.width/2,op=ease(age/.68)*ease((4-age)/.87);
  c.save();c.globalAlpha=op;c.translate(725,568-26*cast+5*sin(3*t));c.rotate(.06*sin(3*t));c.scale(.78+.22*op,.78+.22*op);
  mist(0,-82,143,144,'#fffae3',.92);c.drawImage(sheet,k%2*w,Math.floor(k/2)*h,w,h,-108,-208,216,216);
  const [x,y]=[[40,-135],[38,-186],[-28,-137],[-51,-151]][k];
  mist(x,y,47,47,'#fff8b5',cast);spark(x,y,26*cast);c.restore()
 }
}
// Derive both travel and ignition from the match clock so all peers
// resume the same leg after a pause or reconnect.
const span=1450,period=10;
export function dragonFlight(t){
 const leg=Math.floor(t/period),u=t/period-leg,dir=leg%2?1:-1;
 // A short acceleration ramp at each edge leaves a long, steady glide.
 const ramp=.09;
 const f=(u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)**2/(2*ramp):u-ramp/2)/(1-ramp);
 const impact=span*(dir>0?f:1-f);
 const pose=flightPose(t,impact);
 const strike=cl((pose.mouth+141*sin(pose.head))/span)*span;
 return {dir,impact:strike,track:impact,mouth:pose.mouth,pose};
}
export const flameX=t=>dragonFlight(t).impact;
// Record where the jaw aims during the turn. A fixed-time path avoids
// frame-rate dependent accumulation and permits arbitrary replay seeks.
let arrivals;
function ignitionTable(){
 const times=new Float32Array(6*(span+1));
 for(let pass=0;pass<6;pass++){
  const right=pass%2===1,offset=pass*(span+1);
  let t0=pass?pass*period-1.32:0,end=(pass+1)*period-1.32;
  let next=0;
  for(let t=t0;t<end;t+=1/60){
   const strike=flameX(t);
   const reach=right?strike:span-strike;
   while(next<=reach&&next<=span)times[offset+next++]=t;
  }
  while(next<=span)times[offset+next++]=end;
 }
 return times
}
export function burnDepth(x,time){
 if(!arrivals)arrivals=ignitionTable();
 const i=Math.round(cl(x/span)*span);
 let level=0;
 for(let pass=0;pass<6;pass++){
  const at=arrivals[pass*(span+1)+(pass%2?i:span-i)];
  level+=ease((time-at+.07)/.52)
 }
 return level/6;
}
let fireCanvas,fireImage;
const lattice=Float32Array.from({length:16384},(_,i)=>rand(i));
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),k=i+j*128,dx=x-i,dy=y-j;
 const u=dx*dx*(3-2*dx),v=dy*dy*(3-2*dy);
 return (1-v)*((1-u)*lattice[k&16383]+u*lattice[k+1&16383])+v*((1-u)*lattice[k+128&16383]+u*lattice[k+129&16383])
}
function fireFront(t,time){
 const w=low?290:484,h=low?69:114;
 if(fireCanvas?.width!==w){
  fireCanvas=document.createElement('canvas');fireCanvas.width=w;fireCanvas.height=h;
  fireImage=fireCanvas.getContext('2d').createImageData(w,h)
 }
 const strike=flameX(t),pixels=fireImage.data;pixels.fill(0);
 for(let i=0;i<w;i++){
  const x=i*span/w,depth=burnDepth(x,time),heat=cl(1-abs(x-strike)/125);
  if(!depth&&!heat)continue;
  const level=depth*(178+39*sin(PI*x/span))+heat*27;
  const amplitude=Math.min(156,level*2.5),fade=cl(level/10);
  const a=x*.027,wind=sin(t*2+x*.029)*.25;
  for(let j=h-1;j>=0;j--){
   const y=(h-j)*342/h;
   if(y>level+86)break;
   const b=(342-y)*.012+t*1.58;
   const u=a+wind+noise(a*.72,b)*.93;
   const n=.47*noise(u,b)+.27*noise(2.2*u,2.1*b)+.16*noise(u*5.1,b*4.2)+.10*noise(u*10,b*9);
   const height=level+(n-.45)*amplitude;
   const opacity=ease((height-y+16)/30)*fade;
   if(!opacity)continue;
   const k=(j*w+i)*4,core=cl(.24+(n-.44)*1.65+cl((height-y)/100)*.31+heat*.38);
   pixels[k]=154+101*cl(core*4);pixels[k+1]=22+231*core**1.38;pixels[k+2]=5+162*core*core*core*core;pixels[k+3]=255*opacity;
  }
 }
 fireCanvas.getContext('2d').putImageData(fireImage,0,0);
 c.drawImage(fireCanvas,0,0,span,342);
}
function dragon(body,wings,angles,t,{mouth,impact,pose}){
 paintDragon(c,body,wings,angles,t,pose);
 const {jawY}=pose;
 // Follow the jaw in world coordinates, even while the dragon banks.
 const length=325-jawY+6*sin(t*6),dx=impact-mouth;
 c.save();c.globalCompositeOperation='lighter';
 for(let k=0;k<7;k++){
  const point=u=>[mouth+dx*u+u*(k-3)*4+u*6*sin(u*17-t*12+k),jawY+u*length];
  for(let j=0;j<18;j++){
   const f=j/18;
   line(...point(f),...point(f+.06),2+8*f,k===3?'#ffcf4488':'#fe590d4f')
  }
 }
 for(let j=0;j<(low?42:89);j++){
  const u=frac(rand(j)+t*1.97),w=6+u*42,X=mouth+u*dx+(rand(j+28)-.5)*w+sin(t*12-u*7)*w*.32,Y=jawY+u*length;
  mist(X,Y,w*.88,w,'#ff4e09',(.35+.28*sin(33*u+t*8))*(1-u*.53));
  mist(X,Y,w*.39,w*.72,'#ffb128',.29*(1-u))
 }
 c.restore()
}
function eruption(t,age){
 const u=age/2.45;
 if(u<0||u>1)return;
 mist(724,160,230,151,'#ffad29',Math.exp(-u*5));
 for(let i=0;i<(low?45:96);i++){
  const f=(u-rand(i)*.2)*(1.1+rand(i+3)*.55);
  if(f<0||f>1)continue;
  const x=725+(rand(i+2)-.5)*1130*f,y=168+152*f*f-(448+rand(i+79)*471)*f*(1-f);
  if(i%5===0)rock(x,y,3+rand(i+44)*10,t*6+i);
  else{mist(x,y,10,14,'#ff6a00',1);line(x,y,x+3,y+5,3,'#ffda65')}
 }
}
function volcano(wings,body,t,time,angles){
 vapour(t,true);
 for(const a of [[687,177,566,303,6],[704,183,619,289,8],[746,178,857,305,5],[761,178,879,269,7],[727,186,719,252,5],[343,265,343,301,13],[1010,263,1014,295,10],[1330,152,1339,296,9],[302,131,285,207,4],[303,131,345,212,4]])falls(t,...a,true);
 const p=cl(time/60);
 fireFront(t,time);
 if(time<60){
 const flight=dragonFlight(t);
 if(body&&wings&&angles)dragon(body,wings,angles,t,flight);
 mist(flight.impact,314,81,32,'#ffaf13',.95);
 for(let j=0;j<26;j++){
  const f=frac(t*1.66+rand(j));
  spark(flight.impact+(rand(j+61)-.5)*f*149,319-73*f,5*(1-f),'#ff8027')
 }
 }
 mist(720,166,146,66,'#ff6804',.46*(1-p));
 for(let k=0;k<38;k++){
  const f=frac(rand(k)+t*.7);
  spark(719+(rand(k+24)-.5)*(70+160*f),169-f*86,3*(1-f)*(1-p),'#ff6409')
 }
 if(time>=10)eruption(t,time%10);
 for(let j=0;j<(low?102:276);j++){
  const u=frac(t*(.11+.19*rand(j+8))+rand(j)),field=j%8===0;
  const x=rand(j+34)*1450+38*sin(t+j),y=field?1000-u*643:344-u*352;
  c.globalAlpha=sin(PI*u)*(field?.48:1);
  if(j%3===0)dot(x,y,2,1.6,'#9f9292');
  else{mist(x,y,6,6,'#ff5609',.95);line(x,y,x+2,y-3,1.8,'#ffb741')}
 }
 c.globalAlpha=1
}
let canvas,last;
export function paintRealm(ctx,game,bg,sheet,reduced,budget,body,after=-1,angles){
 if(!bg?.naturalWidth)return;
 low=budget;const hot=game.map==='volcano',time=game.elapsed+(hot&&game.elapsed>=60?Math.min(FINALE_SECONDS,Math.max(0,after)):0);
 if(hot&&time>=60)finalArt=[body,sheet,angles];
 const {width,height}=layerSize(ctx.canvas.width,ctx.canvas.height,1160,867);
 const key=decorationFrameKey({map:game.map,state:game.state,time,width,height,hz:low?12:24,low,reduced,monster:game.monster,assets:[!!sheet,!!body,!!angles]});
 if(key!==last){
  last=key;
  if(!canvas)canvas=document.createElement('canvas');
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  c=canvas.getContext('2d');c.setTransform(width/1450,0,0,height/1084,0,0);c.clearRect(0,0,1451,1085);
  const t=reduced?0:time;
  if(hot)volcano(sheet,body,t,time,angles);else sky(bg,sheet,t,time,game.monster);
  const cells=hot?[367,405,441,484,522,562,606,642,684,735,785,837,899,956,1018]:[397,475,596,677,824,888,946];
  cells.forEach((y,i)=>{
   const x=hot?726-13*(y-367)/651:726,a=Math.max(0,cos(t*3.45-i*tau/cells.length))**10;
   mist(x,y,32,40,hot?'#ff620c':'#fff1b0',a);spark(x,y,a*13,hot?'#ffbf1a':'#8febff')
  })
 }
 ctx.drawImage(canvas,0,0,1672,941)
}
// A fixed fairy silhouette at the pickup tile, with no launch trajectory.
export function floorSpirit(ctx,q,f,t){
 c=ctx;
 const x=q.x,y=q.y;
 c.save();
 mist(x,y,53,16,'#ffa62c',.89);
 c.strokeStyle='#fffbda';c.lineWidth=2.6;c.beginPath();c.ellipse(x,y,32,9,0,0,tau);c.stroke();
 c.translate(x,y-23-5*sin(f*PI));
 const size=(.79+.21*ease(f*5))*(1-.57*ease((f-.82)/.18));
 c.scale(size,size);
 mist(0,-4,48,65,'#ffdc58',.89);
 c.shadowColor='#dd8d18';c.shadowBlur=5;
 for(const d of [-1,1]){
  c.save();c.scale(d,1);c.rotate(.14*sin(t*19));
  c.beginPath();c.moveTo(2,-4);c.quadraticCurveTo(12,-21,32,-23);c.quadraticCurveTo(29,-4,10,0);c.quadraticCurveTo(25,1,23,12);c.quadraticCurveTo(6,9,2,-4);
  c.fillStyle='#fffec7';c.fill();c.strokeStyle='#e8b650';c.lineWidth=1.4;c.stroke();c.restore()
 }
 dot(0,-14,6.7,7,'#ffffff');
 c.fillStyle='#ffffff';c.beginPath();c.moveTo(-4,-7);c.lineTo(4,-7);c.lineTo(10,13);c.lineTo(0,20);c.lineTo(-10,13);c.fill();
 c.shadowBlur=0;
 for(let i=0;i<10;i++){const u=frac(rand(i)+f);spark(cos(i*2.4)*31,23-u*68,4*sin(PI*u))}
 mist(0,0,58,65,'#ffffff',ease((f-.78)/.22));c.restore()
}

// Draw the last breath after the players, projectiles and foreground.

let finalArt=[],blastCanvas,blastImage,blastFrame;
function fireWave(age,x,y){
 const w=low?208:384,h=low?156:288;
 const frame=Math.floor(age*(low?15:30));
 if(blastCanvas?.width!==w){
  blastCanvas=document.createElement('canvas');blastCanvas.width=w;blastCanvas.height=h;
  blastImage=blastCanvas.getContext('2d').createImageData(w,h);blastFrame=-1
 }
 if(frame!==blastFrame){
  blastFrame=frame;
  const data=blastImage.data,t=age-1,reach=940*ease(t/1.1),spread=ease((t-.45)/1.88);
  for(let j=0;j<h;j++){
   const dy=j*1084/h-y,b=dy*.008+age*2.5;
   for(let i=0;i<w;i++){
    const dx=i*1450/w-x,k=4*(j*w+i);
    const a=dx*.009/(1+t*.25);
    const jet=Math.min(dy+12,reach-dy,16+dy*.46-abs(dx));
    const radius=Math.sqrt(dx*dx+((dy-275)*1.14)**2);
    // Noise is bounded by [0,1]. Skip pixels outside both possible fronts.
    if(jet+cl(dy/270)*127.5<=-25&&1340*spread-radius+165<=-25){data[k+3]=0;continue}
    const u=a+noise(a*.85,b*.56)*.52;
    const n=.49*noise(u*2,b)+.29*noise(u*4,b*2)+.15*noise(u*9,b*4)+.07*noise(u*19,b*11);
    const front=Math.max(jet+(n-.5)*cl(dy/270)*255,1340*spread-radius+(n-.5)*330);
    const alpha=ease((front+25)/52)*ease(t/.12);
    const heat=cl(1.68*n-.55+.20*cl(front/150)+.33*cl(1-radius/400)+.32*cl(1-abs(dx)/130)*(1-spread));
    data[k]=112+heat*430;data[k+1]=12+heat*heat*286;data[k+2]=3+183*heat*heat*heat*heat*heat;data[k+3]=255*alpha
   }
  }
  blastCanvas.getContext('2d').putImageData(blastImage,0,0)
 }
 c.drawImage(blastCanvas,0,0,1450,1084)
}
export function paintInferno(ctx,age,reduced){
 const prev=c;c=ctx;c.save();
 c.setTransform(c.canvas.width/1450,0,0,c.canvas.height/1084,0,0);
 c.globalAlpha=1;c.globalCompositeOperation='source-over';
 if(reduced){
  c.globalAlpha=ease(age/.4);c.fillStyle='#ff8721';c.fillRect(0,0,1450,1084)
 }else{
  const a=Math.min(age,FINALE_SECONDS),p=flightPose(60+a,1450,ease(a/1.04));
  if(a<3.45&&finalArt.every(Boolean)&&finalArt.length===3)paintDragon(c,...finalArt,60+a,p);
  const x=p.mouth,y=p.jawY;
  if(a>1.18)fireWave(a-.18,x,y);
  c.globalCompositeOperation='lighter';
  const glow=(.13+.87*ease((a-.99)/.43))*(1-ease((a-1.75)/1.48));
  mist(x,y,192*glow,181*glow,'#ff4608',glow);
  mist(x,y,76*glow,80*glow,'#ffcf69',glow);
  for(let i=0;i<(low?63:166);i++){
   const f=frac(a*.82+rand(i)),ang=rand(i+66)*tau;
   const r=f*(a<1?120:120+1100*ease((a-1)/1.24));
   const X=x+cos(ang)*r,Y=y+sin(ang)*r+f*230;
   line(X,Y,X+cos(ang)*f*15,Y+sin(ang)*f*15,1+rand(i)*3,'#ffc04b')
  }
 }
 c.restore();c=prev
}
