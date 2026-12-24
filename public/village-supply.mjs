// Two original transparent, illustrated carriers share the same flight and
// item-spawn coordinates supplied by the authoritative simulation.
const SPRITES=Object.freeze({
 monkey:{sx:25,sy:10,sw:535,sh:960,px:280,py:638,h:185},
 sage:{sx:609,sy:96,sw:910,sh:856,px:1390,py:500,h:169}
});
function vine(c,handX,handY){
 const ax=836,ay=-520;
 c.save();c.lineCap='round';
 c.beginPath();c.moveTo(ax,ay);c.quadraticCurveTo((ax+handX)/2,(ay+handY)/2-10,handX,handY);
 c.strokeStyle='#45613a';c.lineWidth=8;c.stroke();
 c.strokeStyle='#94bf63';c.lineWidth=4;c.stroke();
 c.restore();
}
export function drawVillageCarrier(c,sheet,kind,{x,y,scale=1,direction=1,progress=0,time=0,reduced=false}){
 const sprite=SPRITES[kind];if(!sprite)return false;
 const {sx,sy,sw,sh,px,py,h}=sprite,k=h*scale/sh;
 const mirror=direction>=0?1:-1;
 // The monkey hangs from its grip, swinging along the rope. The immortal's
 // petal slowly banks and releases a trailing stream of tiny petals.
 const angle=kind==='monkey'?Math.max(-.82,Math.min(.82,-Math.atan2(x-836,y+520)))+(reduced?0:Math.sin(time*8)*.035):(reduced?0:Math.sin(time*5)*.085);
 if(kind==='monkey'){
  const gx=(365-px)*k*mirror,gy=(53-py)*k;
  vine(c,x+gx*Math.cos(angle)-gy*Math.sin(angle),y+gx*Math.sin(angle)+gy*Math.cos(angle));
 }else if(!reduced){
  c.save();
  for(let i=0;i<9;i++){
   const f=(time*2.3+i*.123)%1,s=3+(i%4),xx=x-direction*(37+f*105)*scale,yy=y+23*scale+Math.sin(i+time*4)*7+f*28;
   c.globalAlpha=.68*(1-f);c.fillStyle=i%2?'#ffc5dc':'#fff3ec';
   c.beginPath();c.ellipse(xx,yy,s*scale,s*.43*scale,time*1.5+i,0,Math.PI*2);c.fill();
  }
  c.restore();
 }
 const ready=!!sheet&&sheet.complete!==false&&(sheet.naturalWidth||sheet.width)>0;
 if(!ready)return true; // Never substitute Santa while the new atlas loads.
 c.save();c.translate(x,y);c.rotate(angle);c.scale(mirror,1);
 c.drawImage(sheet,sx,sy,sw,sh,(sx-px)*k,(sy-py)*k,sw*k,sh*k);c.restore();
 return true;
}
