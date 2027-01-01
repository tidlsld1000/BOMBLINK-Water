// Match-clock animation. Yaw 0 looks toward the camera. The head leads
// the rib cage into the turn, and the tail follows a delayed arc.
const {sin,cos,abs,PI}=Math;
const ease=x=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a)};
function heading(t){
 const n=Math.round(t/10);
 if(n<1)return -PI/2;
 return (n%2?1:-1)*PI*(ease((t-n*10+2.08)/4.16)-.5)
}
export function flightPose(t,impact,finish=0){
 const keep=1-finish;
 const yaw=heading(t)*keep,neck=heading(t+.19)*keep,head=heading(t+.34)*keep,tail=heading(t-.52)*keep;
 const face=cos(yaw),bank=face*(Math.round(t/10)%2?1:-1)*.245*keep;
 const size=.91+.035*cos(t*PI/5)+.13*face+1.06*finish;
 const x=725*finish+keep*(232+986*impact/1450+386*(1-ease(t/3.8))),y=113+140*finish+10*sin(.91*t)+5*sin(1.85*t)+face*13;
 // Project local points using separate lateral and longitudinal axes.
 function project(forward,side,height,a=yaw){
  const horizontal=forward*sin(a)+side*cos(a),depth=forward*cos(a)-side*sin(a);
  const k=size*1260/(1260-depth);
  return {x:x+k*(horizontal*cos(bank)-height*sin(bank)),y:y+k*(height*cos(bank)+horizontal*sin(bank)+.105*depth),k,z:depth}
 }
 const jaw=project(224,0,29-34*finish,head);
 return {finish,x,y,yaw,neck,head,tail,bank,size,project,mouth:jaw.x,jawY:jaw.y}
}
function wing(c,img,t,p,side){
 const reach=cos(p.yaw),flap=1.83*t+.17*side;
 const root=p.project(-15,side*35,-14);
 // Project the swept leading edge and allow the tips to lag the shoulders.
 const tip=p.project(-354+126*reach,side*(210+92*reach),-34-66*sin(flap-.48));
 
 const width=tip.x-root.x;
 if(abs(width)<2)return;

 // Project a banked wing plane using shoulder and fingertip positions.
 const fold=sin(flap-.21),drop=(root.k+tip.k)*.5*(.84+.14*fold);
 if(abs(width)<10)return;
 c.save();c.globalAlpha*=ease((abs(width)-10)/54)*(.83+.17*Math.min(1,Math.max(0,.5+tip.z/250)));
 c.translate(root.x,root.y);c.transform(-width/402,(root.y-tip.y)/402,.08*side*fold,drop,0,0);
 c.beginPath();c.moveTo(-420,-140);c.lineTo(78,-140);c.lineTo(78,-66);c.lineTo(13,-27);c.lineTo(16,120);c.lineTo(-420,120);c.clip();
 c.drawImage(img,0,0,1270,700,-402,-120,475,235);
 c.restore()
}
// Anchor the entire taper to the pelvis. Keep the tip inside the plate
// without changing the projected hip or snapping at either edge.
export function tailPath(t,p){
 const edge=x=>x<105?17+88*Math.exp((x-105)/88):x;
 const pts=[];
 for(let i=0;i<=64;i++){
  const f=i/64,a=heading(t-.05-.43*f)*(1-p.finish);
  const v=p.project(-87-361*f,45*f*sin(5*f-t*2),
   26+42*sin(f*PI*.94)+55*f**3+24*f*sin(6*f-t*2),a);
  const x=1450-edge(1450-edge(v.x));
  pts.push({x,y:v.y-abs(x-v.x)*.20,r:(1-f)**1.42*41*v.k+.45})
 }
 return pts
}
function tail(c,t,p){
 const points=tailPath(t,p);
 c.save();c.lineCap='round';
 for(const [offset,width,color] of [[0,2,'#762e1a'],[.04,1.91,'#140d10'],[-.24,1.17,'#28191b'],[-.47,.53,'#402627']]){
  c.strokeStyle=color;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i];
   c.lineWidth=width*a.r;c.beginPath();c.moveTo(a.x,a.y+offset*a.r);c.lineTo(b.x,b.y+offset*b.r);c.stroke()
  }
 }
 for(let i=2;i<61;i+=2){
  const {x,y,r}=points[i],d=Math.sign(points[i+1].x-points[i-1].x);
  c.save();c.translate(x,y);c.scale(d*r,r);
  c.fillStyle='#1c1012';c.beginPath();c.moveTo(-.4,-.6);c.lineTo(.48,-1.43);c.lineTo(.2,-.5);c.fill();
  c.lineWidth=.065;c.strokeStyle=i%6?'#693124':'#dd5420';
  c.beginPath();c.moveTo(-.4,-.61);c.lineTo(.48,-1.43);c.stroke();
  for(let j=-2;j<3;j++){
   c.strokeStyle=j===-2?'#99513a':'#100b0d';c.beginPath();c.moveTo(-.22,j*.27-.14);c.lineTo(.16,j*.27);c.lineTo(-.13,j*.27+.13);c.stroke()
  }
  c.restore()
 }
 c.restore()
}
function face(c,atlas,p){
 const h=p.head,side=h<0?-1:1,deg=abs(h)*180/PI;
 const mix=ease((deg-6)/29),mix2=ease((deg-36)/25);
 const q=atlas.width/2;
 c.save();c.translate(p.mouth,p.jawY);
 c.rotate(p.bank*.45);
 const k=(1+.53*p.finish)*p.size*(.94+.21*cos(h));c.scale(side*k,k);
 function frame(j,alpha,w,h,u,v){
  if(alpha<=.001)return;
  c.save();c.globalAlpha=alpha;
  c.drawImage(atlas,(j%2)*q,Math.floor(j/2)*q,q,q,-w*u,-h*v,w,h);c.restore()
 }
 frame(0,1-mix,108,103,.508,.667);
 frame(1,mix*(1-mix2),135,110,.655,.664);
 frame(2,mix2,149,112,.786,.608);
 c.restore()
}
export function paintDragon(c,body,wings,atlas,t,p){
 const sign=p.yaw<0?-1:1,front=cos(p.yaw),near=-sign;
 c.save();
 wing(c,wings,t,p,-near);
 const rear=ease((front-.38)/.36);
 c.save();c.globalAlpha*=rear;wing(c,wings,t,p,near);c.restore();
 tail(c,t,p);
 const chest=p.project(-20,0,0);
 const blend=ease((front-.36)/.49);
 if(blend<1){
  c.save();c.translate(chest.x,chest.y);c.scale(sign*chest.k,chest.k);
  c.globalAlpha=1-blend;
  c.beginPath();c.ellipse(-80+32*front,16,119-40*front,112,0,0,2*PI);c.clip();
  c.drawImage(body,548,0,920,724,-213+87*front,-76,278-87*front,207);
  c.restore()
 }
 if(blend>0){
  c.save();c.translate(chest.x,chest.y);c.rotate(p.bank);c.scale(chest.k,chest.k);
  c.globalAlpha=blend;
  const q=atlas.width/2;
  c.drawImage(atlas,q,q,q,q,-94,-60,188,189);c.restore()
 }
 
 // Elliptical cross sections running from the shoulders to the skull.
 if(p.finish<.98)for(let i=0;i<=26;i++){
  const f=i/26,a=p.yaw+(p.head-p.yaw)*f;
  const v=p.project(-14+199*f,0,-46*sin(f*PI*.95)+13*f,a);
  const w=(45-22*f)*v.k;
  c.save();c.globalAlpha*=1-ease(p.finish/.95);c.translate(v.x,v.y);c.beginPath();c.ellipse(0,0,w,w*.94,0,0,2*PI);c.clip();
  c.fillStyle='#311917';c.fill();
  c.scale(sign,1);c.drawImage(body,1080+404*f,230-138*f,178,179,-w,-w,w*2,w*2);c.restore()
 }
 c.save();c.globalAlpha*=1-rear;wing(c,wings,t,p,near);c.restore();
 face(c,atlas,p);
 c.restore()
}
