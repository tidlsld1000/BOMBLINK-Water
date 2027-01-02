import {layerSize,decorationFrameKey} from './render-budget.mjs?v=0960';
// The backdrop and animation use coordinates in the original 784 x 578 plate.
// The four-pixel screenshot border is outside the playable viewport.
function createCanvas(w,h){
 const el=document.createElement('canvas');el.width=w;el.height=h;return el;
}
let main,c,art,crew,cloud,duneLayer,low,previous=-1,previousCrew;
export function setDesertArt(image){
 if(art===image)return;
 art=image;
 main=createCanvas(1,1).getContext('2d');
 duneLayer=createCanvas(250,180);
 cloud=makeCloud();previous=-1;
}
const {sin,cos,PI,abs,pow}=Math,tau=PI*2;
const frac=x=>x-Math.floor(x),r=i=>frac(sin(i*357.93+95)*4723.945),cl=x=>Math.max(0,Math.min(1,x)),ease=x=>cl(x)**2*(3-2*cl(x));
function dot(x,y,w,h,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill()}
function mist(x,y,w,h,color,a){if(a<=0)return;c.save();c.translate(x,y);c.scale(w,h);c.globalAlpha*=cl(a);let g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()}
function line(x,y,X,Y,color,width){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.lineWidth=width;c.stroke()}
function path(pts){c.beginPath();for(const p of pts)c.lineTo(...p);c.closePath()}
function star(x,y,size,a=1){if(a<.02)return;c.save();c.globalAlpha*=a;mist(x,y,size*2,size*2,'#ffda4d',.8);let u=size*.16;path([[x,y-size*1.24],[x+u,y-u],[x+size,y],[x+u,y+u],[x,y+size*1.24],[x-u,y+u],[x-size,y],[x-u,y-u]]);c.fillStyle='#fffde3';c.fill();c.restore()}
function clouds(t){
 c.save();c.beginPath();c.moveTo(91,4);c.lineTo(257,4);c.lineTo(245,61);c.lineTo(181,59);c.lineTo(127,44);c.closePath();c.clip();mist(160,20,85,48,"#cc6472",.8);mist(201,25,55,35,"#dc7074",.38);
 for(let i=0;i<2;i++){const a=frac(t/13+i/2),s=1.21-.89*a;
 c.save();c.globalAlpha=ease(a*6)*(1-ease((a-.63)/.36));c.translate(150+67*a,24+26*a);c.scale(s,s);c.drawImage(cloud,-60,-27,120,54);c.restore()}
 c.restore()
}
function makeCloud(){
 const canvas=createCanvas(480,216),b=canvas.getContext('2d');b.scale(4,4);b.drawImage(art,120*art.width/776,art.height/572,99*art.width/776,41*art.height/572,0,0,120,54);
 b.globalCompositeOperation='destination-in';
 b.save();b.translate(60,27);b.scale(60,27);let g=b.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#fff');g.addColorStop(.56,'#fffe');g.addColorStop(1,'#fff0');b.fillStyle=g;b.fillRect(-1,-1,2,2);b.restore();
 return canvas
}
let occlusion,grain;
function dunes(t,p){
 if(!p)return;
 const W=360,H=160,b=duneLayer.getContext('2d');
 if(!occlusion){
  duneLayer.width=W;duneLayer.height=H;
  b.drawImage(art,126*art.width/776,40*art.height/572,180*art.width/776,80*art.height/572,0,0,W,H);
  const pix=b.getImageData(0,0,W,H).data;
  occlusion=new Float32Array(W*H);grain=new Float32Array(W*H);
  for(let i=0;i<W*H;i++){
   const x=130+i%W/2,y=44+Math.floor(i/W)/2,R=pix[4*i],G=pix[4*i+1];
   const palm=Math.max(ease((204-x)/6),ease((x-244)/6)*ease((88-y)/7),ease((x-249)/6));
   const leaf=Math.max(ease((192-R)/74),ease((68-R+G)/45));
   const base=98+14*ease((x-187)/48);
   occlusion[i]=ease((x-139)/23)*ease((293-x)/24)*ease((base+6-y)/10)*(1-palm*leaf);
   grain[i]=(r(i+54)-.5)*8;
  }
 }
 const img=b.createImageData(W,H),pix=img.data;
 const q=.58*p+.42*ease(p);
 const crest=x=>113-q*(33+16*Math.exp(-(((x-243+5*(1-q))/49)**2))+2.5*sin((x-174)*.067-1.1*q))+1.2*Math.cos(x*.09-q*3);
 for(let k=0;k<W;k++){
  const x=130+k/2,h=crest(x),g=crest(x+.5)-h;
  for(let j=0;j<H;j++){
   const i=j*W+k,d=44+j/2-h;
   if(d< -7||!occlusion[i])continue;
   const a=ease((d+1.1)/1.9),s=Math.exp(-Math.max(0,d)/13),l=grain[i]+g*22+2*sin(x*.077+j*.055);
   pix[4*i]=228+34*s+l;pix[4*i+1]=133+69*s+l;pix[4*i+2]=65+41*s+l;
   pix[4*i+3]=255*occlusion[i]*ease(p*6)*(a+(1-a)*.28*ease((d+7)/7));
  }
 }
 b.putImageData(img,0,0);c=main;c.drawImage(duneLayer,130,44,180,80);
 c.save();c.globalAlpha=.65*ease(p*6);
 for(let i=0;i<112;i++){
  const f=frac(r(i+32)+t*(.26+.22*r(i))),x=198+56*f,y=crest(x)-r(i+7)**2*5+sin(i+t*3)*.75;
  line(x,y,x+1.8,y-.15,'#ffe4a894',.42);
 }
 c.restore()
}
function camel(x,y,s,a){
 c.save();c.translate(x,y);c.scale(s,s);c.lineCap='round';
 dot(-1,0,7,1.2,'#8d3b2075');const h=.45*sin(a*2);
 for(let j=0;j<4;j++){
 const z=a+j*PI+(j>=2?1.35:0),hip=j<2?-4:2,col=j%2?'#69351f':'#9c4623',foot=hip+2.15*cos(z),up=1.9*Math.max(0,sin(z));
 const knee=hip+1.2*cos(z)+(j<2?.84:-.65);
 line(hip,-6.9+h,knee,-3.5-up*.3,col,1.05);line(knee,-3.5-up*.3,foot,-up,col,.84);line(foot,-up,foot+.9,-up,col,.78)}
 c.translate(0,h);dot(-1,-7.7,5.1,2.52,'#95401b');dot(-2,-9.3,2.75,2.25,'#a54f1d');line(-5,-8,-6,-5+sin(a)*.6,'#843b21',.7);
 c.strokeStyle='#914220';c.lineWidth=1.7;c.beginPath();c.moveTo(2,-7);c.bezierCurveTo(6,-6,4,-12,6,-12+.53*sin(a));c.stroke();
 dot(6.85,-12+.53*sin(a),1.65,.85,'#824123');line(5.9,-12,5.5,-13,'#713519',.69);
 c.fillStyle='#94241a';c.fillRect(-3.5,-10,5.3,3.4);line(-3.5,-7.2,1.8,-7.2,'#ffbf45',.68);dot(-1,-12,1.16,1.25,'#5e3521');line(-1,-11,-.6,-9,'#4d3430',1.5);line(-2,-12.8,0,-12.8,'#ffbc6d',.65);c.restore()
}
function caravan(t){
 c.save();path([[156,110],[239,113],[244,141],[162,144]]);c.clip();
 for(let i=0;i<7;i++){
 const f=frac((t*2.35+i*17+7)/119),x=142+119*f;
 if(x<155||x>246)continue;
 c.globalAlpha=ease((x-156)/9)*ease((244-x)/9);
 camel(x,135.5+2*sin(x*.077)+i%2, .92+.12*sin(x*.06),t*1.61+i*2.3)}
 c.restore()
}
function water(t){
 c.save();c.globalCompositeOperation='screen';
 for(let [x,y,dx,dy,w] of [[574,35,-5,54,5],[583,35,-7,54,3.4],[561,101,-7,34,6],[572,101,-8,32,3],[493,139,1,15,5],[447,150,1,13,4],[325,151,-1,14,6]]){
 for(let k=0;k<(low?14:39);k++){let f=frac(r(k)+t*(1.13+r(43+k)*.68)),g=Math.min(1,f+.05+r(k+7)*.13);
 let xx=q=>x+(r(k+14)-.5)*w*1.8+dx*Math.sqrt(q)+sin(t*6+q*11+k)*.42;
 line(xx(f),y+dy*f,xx(g),y+dy*g,k%2?'#bcf9ff69':'#e6fffa4c',.32+.54*r(k+41))}
 for(let k=0;k<14;k++){let f=frac(r(k)+t*.61);mist(x+dx+sin(k*43+t)*w*(1+f),y+dy-f*w*2,w*(1.3+f),w*(.6+f),'#d1fdff',.24*(1-f))}
 }
 for(let k=0;k<40;k++){const f=frac(t*.33+r(k));mist(555+sin(t+k*2.5)*18,137-f*21,7+f*10,4+f*5,'#86eafe',.09*(1-f))}
 c.restore()
}
function city(t){
 c.save();c.globalCompositeOperation='screen';

 // Glints stay fixed to windows. Only the top of the crown emits motes.
 for(let j=0;j<22;j++)star(335+r(j)*104,59+r(j+90)*46,1.6,.53*Math.max(0,sin(t*2+j))**12);
 for(let j=0;j<64;j++){
 const u=frac(r(j)+t*(.23+.13*r(j+9))),x=338+105*r(j+34)+sin(j+u*4)*3;
 const y=36-34*u+3*sin(j),v=sin(PI*u)**.8;
 c.globalAlpha=v;
 const s=.52+r(j+44)*.8;
 mist(x,y,3*s,3*s,'#ffe570',.6);
 dot(x,y,s,s*1.18,'#ffffdf');
 if(j%5===0)star(x,y,2.8,.85);
 }
 c.globalAlpha=1;
 for(let j=0;j<9;j++)star(393,218+j*43,4,Math.max(0,cos(t*2-j*.65))**8);
 mist(393,111,46,54,'#ffcf4b',.19+.075*sin(t*2));c.restore()
}
function palms(t){
 for(let [x,y,s] of [[154,280,1],[624,281,1],[118,60,1.04],[266,36,.68],[298,39,.62],[473,37,.68],[695,28,.78],[750,24,1.05],[32,23,1.15],[80,35,.74],[263,75,.62]]){
 c.save();c.translate(x,y);c.scale(s,s);c.globalAlpha=.54;c.lineCap='round';
 for(let j=0;j<10;j++){
 let d=j%2?1:-1,u=Math.floor(j*.5),wx=4.2*sin(t*1.58+x*.12)+1.6*sin(t*2.33+j),end=d*[16,26,28,23,15][u]+wx,h=[-16,-8,3,12,18][u]+wx*.68*d;
 const leaf=q=>[end*q+wx*q*(1-q),h*q-(20+u*2)*q*(1-q)];
 for(let k=1;k<15;k++){
 const f=k/15,[a,b]=leaf(f),[a0,b0]=leaf(f-.065);
 line(a0,b0,a,b,'#606216',.92);
 for(let sign of [-1,1]){
 const drop=(2+3.6*sin(PI*f))*(sign>0?1:.64);
 line(a,b,a+d*(3+sign*f),b+drop*sign+u*.57,sign>0?['#2b4b12','#1e4313','#446015'][j%3]:['#b0a228','#78861d','#5c7512'][j%3],.82)}
 }}
 c.restore()}
}
function wind(t){
 c.save();
 for(let j=0;j<4;j++){
 const f=frac(t*(.166+j*.014)+[.14,.75,.51,.29][j]),x=-155+1110*f;
 const y=233+86*j+14*sin(t*1.17+j*3),amp=.79+.21*sin(2.2*t+j);
 const drift=h=>y+6*sin(h*.026-t*2+j)+h*.045;
 for(let k=0;k<17;k++){
 const h=9*k-75,fall=sin(k*PI/16);
 mist(x+h,drift(h)+6,55,11,'#b96f32',.078*amp*fall);
 mist(x+h,drift(h),46,7+4*r(k),'#ffecad',.16*amp*fall);
 mist(x+h-24,drift(h)-5,39,3,'#fff1bc',.11*amp*fall);
 }
 for(let k=0;k<78;k++){
 const q=frac(r(k+22*j)+t*(.29+.16*r(k+40))),h=260*q-130;
 const z=drift(h)+(r(k+17)-.5)*22+2*sin(k+t*6);
 c.globalAlpha=amp*sin(q*PI)*.7;
 line(x+h,z,x+h+1+5*r(k+77),z-.45,k%3?'#fff3bf':'#bd7537',.42+.55*r(k+33));
 }
 c.globalAlpha=1;
 }
 c.restore();
 for(let i=0;i<(low?90:225);i++){
 const field=i%4===0,f=frac(r(i+56)+t*(.067+.095*r(i))),x=840*f-35,y=(field?190:42)+r(i+42)*(field?360:131)+sin(i+t)*5;
 line(x,y,x+(field?4:8)*r(i+14),y-.47,field?'#fff0b47a':'#ffe6a0ad',.42+r(i+38)*.65);
 if(i%4===1&&!(x>276&&x<501))mist(x,y,field?43:65,field?4:7,'#ffcd77',field?.09:.17)
 }}
function twister(x,y,t,s,alpha){
 c.save();c.translate(x,y);c.scale(s,s);c.globalAlpha=alpha;
 for(let i=0;i<(low?22:72);i++){
 let f=frac(t*.78+r(i)),a=i*2.71+t*6,rad=9+f*38;
 mist(cos(a)*rad+7*sin(f*6+t),-f*58+sin(a)*rad*.26,15+13*f,8+9*f,i%3?'#ffd46c':'#bd6329',.6*(1-f))}
 for(let k=0;k<(low?55:220);k++){
 let f=frac(t*.77+r(k)),a=k*2.399+t*7,rad=(7+f*37)*(.5+r(k+76));
 let at=q=>[cos(q)*rad+7*sin(f*6+t),-f*62+sin(q)*rad*.22];
 line(...at(a),...at(a+.17),k%4?'#fff2a7be':'#d37727eb',.35+r(k+3))}
 c.restore()
}
function supply(t,monster,reduced){
 const j=monster.kind,u=t-monster.start;
 if(reduced)t=0;
 if(j>=4||u<0||u>8)return;
 const d=j%2?1:-1,f=reduced?1:ease(u/3.8),s=.31+.69*f,
 x=392+d*(1-f)*346+sin(t*4)*f*4,y=363-(1-f)*188-48*sin(f*PI)+3*sin(t*4);
 const opacity=ease(u*2.6)*ease((8-u)*1.7);
 if(!reduced&&u<4.5)for(let k=0;k<52;k++){
 const a=r(k)*.86,phase=ease((u-a)/3.8);
 mist(392+d*(1-phase)*346+sin(k)*24,363-(1-phase)*188-48*sin(phase*PI)-20*r(k+6),15,8,'#ffe08b',opacity*(1-a)*.39)}
 c.save();c.globalAlpha=opacity;dot(x,y,39*s,8*s,'#7032106b');c.restore();
 twister(x,y,t,s,opacity);
 c.save();c.translate(x,y);c.scale(s,s);
 for(let i=0;i<19;i++){
  const q=frac(i/19+t*.94),a=t*7-i*1.5;
  c.globalAlpha=opacity*(1-q)*.9;c.strokeStyle=i%3?'#fff3ac':'#d79030';c.lineWidth=1.3;
  c.beginPath();c.ellipse(6*sin(t+q*5),-4-52*q,10+42*q,4+11*q,.11*sin(a*.2),a,a+2.7);c.stroke();
 }
 c.restore();
 c.save();c.globalAlpha=opacity;c.translate(x,y-24*s);c.rotate(sin(t*4)*.07);c.scale(s,s);
 c.drawImage(crew,(j%2)*627,Math.floor(j/2)*627,627,627,-66,-129,132,132);
 c.restore();
 for(let k=0;k<35;k++){let a=k*2.4+t*5;star(x+cos(a)*44*s,y+s*(sin(a)*9-10-r(k)*19),1.8,opacity*r(k+13))}
}
export function paintDesert(ctx,game,sheet,reduced,budget){
 if(!main)return;
 const time=game.elapsed;

 // Use simulation time so pause, rejoin and countdown all preserve the weather.
 const {width,height}=layerSize(ctx.canvas.width,ctx.canvas.height,1164,858);
 if(main.canvas.width!==width||main.canvas.height!==height){
  main.canvas.width=width;main.canvas.height=height;previous=-1;
 }
 const frame=decorationFrameKey({map:game.map,state:game.state,time,width,height,hz:budget?12:24,low:budget,reduced,monster:game.monster});
 if(previous!==frame||previousCrew!==sheet||low!==budget){
  previous=frame;previousCrew=sheet;low=budget;crew=sheet;c=main;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,height);
  const sx=width/776,sy=height/572;
  c.setTransform(sx,0,0,sy,-4*sx,-4*sy);
  const t=reduced?0:time;
  clouds(t);dunes(t,cl(time/game.duration));caravan(t);palms(t);city(t);water(t);
  if(!reduced)wind(t);
  if(game.monster&&sheet)supply(time,game.monster,reduced);
 }
 ctx.drawImage(main.canvas,0,0,1672,941);
}
