// Presentation-only combat cues. Health, collision and timing remain server authoritative.
const clamp=n=>Math.max(0,Math.min(1,n));
export function createHitFeedback(){
 const actors=new Map();let lastTime=-1;
 return {
  update(players,time,active){
   if(!active||time<lastTime){actors.clear();}
   lastTime=time;
   if(!active)return;
   for(const p of players){
    let a=actors.get(p.id);
    if(!a||a.character!==p.character){actors.set(p.id,{hp:p.hp,character:p.character,at:-Infinity});continue;}
    const loss=a.hp-p.hp;
    // Continuous electric damage refreshes at most once per 350ms.
    if(loss>.001&&(time-a.at>.35||loss>=20)){a.at=time;a.strength=clamp(loss/100);}
    a.hp=p.hp;
   }
  },
  pose(id,time,reduced=false){
   const a=actors.get(id);if(!a)return {x:0,y:0,flash:0};
   const f=clamp((time-a.at)/.28);
   if(f>=1)return {x:0,y:0,flash:0};
   const fade=(1-f)*(1-f);
   return {x:reduced?0:Math.sin(f*Math.PI)*fade*9,y:reduced?0:-Math.sin(f*Math.PI)*fade*5,flash:fade};
  }
 };
}
export function impactParticles(event,time,reduced=false){
 const f=(time-event.at)/.65;
 if(f<0||f>=1-1e-8||!['splash','shock'].includes(event.type))return [];
 const count=reduced?4:14;
 return Array.from({length:count},(_,i)=>{
  const angle=i*2.399963,dist=(10+(i%4)*5)*Math.sin(f*Math.PI/2);
  return {x:Math.cos(angle)*dist,y:Math.sin(angle)*dist*.36-Math.sin(f*Math.PI)*(12+i%4*4),r:(2+i%3*.6)*(1-f),alpha:1-f};
 });
}
export function drawImpactFeedback(c,events,time,project,reduced=false){
 for(const e of events){
  if(e.type!=='splash'&&e.type!=='shock')continue;
  const particles=impactParticles(e,time,reduced);if(!particles.length)continue;
  const p=project(e.x+.5,e.y+.5),f=clamp((time-e.at)/.65);
  c.save();c.translate(p.x,p.y);c.scale(p.scale??1,p.scale??1);
  c.strokeStyle=e.type==='shock'?'#fff18a':'#d9faff';
  c.globalAlpha=(1-f)*.85;c.lineWidth=2.5;
  c.beginPath();c.ellipse(0,0,8+f*23,3+f*8,0,0,Math.PI*2);c.stroke();
  c.fillStyle=e.type==='shock'?'#ffe772':'#8be7ff';
  for(const d of particles){c.globalAlpha=d.alpha;c.beginPath();c.ellipse(d.x,d.y,d.r,d.r*1.35,0,0,Math.PI*2);c.fill();}
  c.restore();
 }
}
