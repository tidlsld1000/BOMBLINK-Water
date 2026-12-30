// Presentation only. The engine owns the charge cycle and target selection.
export function meter(power){
 const value=Number.isFinite(power)?Math.max(0,Math.min(1,power)):0;
 const percent=Math.round(value*100);
 return {value,percent,color:percent===100?'#ffe258':'#42eaff'};
}
export function drawGauge(c,x,barY,power,width){
 const {value,percent,color}=meter(power);
 const k=width/1672,w=144*k,h=34*k;
 const left=Math.min(width-w-3,Math.max(3,x-w/2));
 const top=Math.max(3,barY-30-h);
 c.save();
 c.fillStyle='#071d34';c.fillRect(left,top,w,h);
 c.strokeStyle=color;c.lineWidth=2*k;c.strokeRect(left,top,w,h);
 c.fillStyle='#30516b';c.fillRect(left+6*k,top+9*k,72*k,16*k);
 c.fillStyle=color;c.fillRect(left+6*k,top+9*k,72*k*value,16*k);
 c.font='bold '+(23*k)+'px sans-serif';c.textAlign='right';c.textBaseline='middle';
 c.fillText(percent+'%',left+w-5*k,top+h/2,58*k);
 c.restore();
}
export function drawLanding(c,x,y){
 c.save();
 c.beginPath();c.ellipse(x,y,24,14,0,0,Math.PI*2);
 c.strokeStyle='#13273f';c.lineWidth=8;c.stroke();
 c.strokeStyle='#fff264';c.lineWidth=4;c.stroke();
 c.beginPath();c.moveTo(x-13,y-33);c.lineTo(x+13,y-33);c.lineTo(x,y);c.closePath();
 c.fillStyle='#fff264';c.fill();c.strokeStyle='#422a11';c.lineWidth=2;c.stroke();
 c.restore();
}
