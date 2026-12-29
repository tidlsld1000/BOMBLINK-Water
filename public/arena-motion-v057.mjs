// Camera-space animation. Simulation time rather than refresh time drives all poses.
export const MONSTER_DANCES=Object.freeze(['zero-two','shuffle','bounce']);
// Visual-only profiles for the original, stylized twelve guardians.
// stride is measured in tiles per cycle; no profile changes player speed or collisions.
export const GUARDIAN_GAITS=Object.freeze([
 // stride, leg swing, foot lift, bounce, arm swing, forward lean
 [1.55,.80,.068,3.5,.062,.052], // rat: quick little steps
 [2.12,.66,.052,2.1,.045,.032], // ox: heavy steps
 [1.94,.86,.073,3.1,.065,.062], // tiger: powerful strides
 [1.49,.73,.084,5.0,.055,.045], // rabbit: light hops
 [2.05,.79,.065,3.2,.052,.050], // dragon
 [1.70,.75,.000,1.2,.000,.025], // snake: lower coil, no legs
 [2.05,.96,.083,4.7,.069,.067], // horse: extended hooves
 [1.77,.76,.068,3.6,.048,.034], // sheep
 [1.61,.84,.074,4.2,.074,.056], // monkey
 [1.65,.89,.080,3.8,.052,.048], // rooster
 [1.83,.88,.071,3.4,.067,.062], // dog
 [1.88,.70,.056,2.5,.045,.034], // pig
].map(row=>Object.freeze(row)));
export const gaitProfile=character=>GUARDIAN_GAITS[character]??GUARDIAN_GAITS[0];
const unit=v=>Math.max(0,Math.min(1,v));
const horizontal=d=>d===1||d===3;
const goodPosition=pos=>Number.isFinite(pos?.x)&&Number.isFinite(pos?.y);
// Track only displayed distances; never move authoritative positions.
export function createGaitPresenter(){
 const tracks=new Map();
 let identity=null,previousTime=-1;
 return {
  sample(players,position,time,dt,map,active){
   if(!active||map!==identity||time+1e-5<previousTime){tracks.clear();identity=map;}
   previousTime=time;
   const step=Number.isFinite(dt)?Math.max(0,Math.min(.1,dt)):0;
   const result=new Map();
   for(const p of players){
    if(!p.active||p.hp<=0){tracks.delete(p.id);continue;}
    const pos=position(p);
    if(!goodPosition(pos)){tracks.delete(p.id);continue;}
    const dir=pos.dir??p.dir;let t=tracks.get(p.id);
    if(!t||t.character!==p.character||t.team!==p.team){
     t={x:pos.x,y:pos.y,distance:0,weight:0,character:p.character,team:p.team,facingDir:horizontal(dir)?dir:p.team?3:1};
     tracks.set(p.id,t);
    }
    if(horizontal(dir))t.facingDir=dir;
    const distance=Math.hypot(pos.x-t.x,pos.y-t.y);
    // A frame hitch may cover a normal tile; multi-tile corrections and long
    // gaps instead re-anchor without simulating a sprint or a catch-up cycle.
    const valid=active&&dt<=.15&&step>0&&distance<=Math.min(1.55,Math.max(.85,step*17));
    const moving=valid&&distance>1e-5;
    if(moving)t.distance=(t.distance+distance)%gaitProfile(p.character)[0];
    const goal=moving?unit(distance/step/3):0;
    const rate=1-Math.exp(-step/(goal>t.weight?.040:.085));
    t.weight+=rate*(goal-t.weight);
    if(!valid){t.weight=0;t.distance=0;}
    t.x=pos.x;t.y=pos.y;
    result.set(p.id,{...pos,dir,facingDir:t.facingDir,moving:t.weight>.035,gaitWeight:t.weight,gaitPhase:(t.distance/gaitProfile(p.character)[0]+p.id*.193)%1});
   }
   for(const id of tracks.keys())if(!result.has(id))tracks.delete(id);
   return result;
  },
  clear(){tracks.clear();identity=null;previousTime=-1;}
 };
}
export function guardianMotion(p,time,shocked=false,reduced=false,visual=null){
 const m=p.motion,moving=visual?.moving??(!!m&&time>=m.at&&time-m.at<=m.duration+.035);
 const dir=visual?.dir??p.dir,facingDir=visual?.facingDir??dir;
 const running=p.speedUntil>time||p.abilitySpeedUntil>time;
 const [, , ,bounce, ,lean]=gaitProfile(p.character);
 const phase=visual?.gaitPhase??(time*(running?5.8:4.1)+p.id*.193)%1,cycle=phase*Math.PI*2;
 const flip=(facingDir===3&&p.team===0)||(facingDir===1&&p.team===1);
 if(shocked){
  const shockPhase=time*7.5+p.id*.91;
  return {state:'shock',row:2,flip,angle:reduced?0:Math.sin(shockPhase*5)*.12,bob:reduced?0:2+Math.abs(Math.sin(shockPhase))*11,shake:reduced?0:Math.sin(shockPhase*8)*5,sx:1,sy:reduced?1:1+.06*Math.sin(shockPhase*4)};
 }
 if(!moving||reduced)return {state:'idle',row:-1,flip,angle:0,bob:0,shake:0,sx:1,sy:1};
 const sign=facingDir===3?-1:facingDir===1?1:p.team?-1:1,weight=unit(visual?.gaitWeight??1),leg=Math.sin(cycle)*weight;
 // Ease the body around foot contact while keeping the displayed feet anchored.
 const pulse=leg*leg,boost=running?1.28:1;
 return {state:running?'run':'walk',row:phase<.5?0:1,leg,flip,angle:sign*lean*weight+leg*.022,bob:pulse*bounce*boost,shake:0,sx:1+.012*leg,sy:1+.018*pulse};
}
export function danceMotion(age,dance='zero-two',reduced=false){
 if(age<2||age>=4)return {active:false,hip:0,bob:0,angle:0,arm:0,step:0,sx:1,sy:1};
 const t=age-2;
 if(reduced)return {active:true,hip:4*Math.sin(t*Math.PI*4),bob:0,angle:0,arm:0,step:0,sx:1,sy:1};
 const fade=Math.min(1,t*10,(2-t)*10);
 if(dance==='zero-two'){
  // Alternating hip sway and raised elbows, paired with alternating weight transfer.
  const s=Math.sin(t*Math.PI*4),a=Math.sin(t*Math.PI*4+Math.PI/2);
  return {active:true,hip:24*s*fade,bob:10*Math.abs(a)*fade,angle:.09*s*fade,arm:a*fade,step:s*fade,sx:1+.045*a*fade,sy:1-.045*a*fade};
 }
 if(dance==='shuffle'){
  const s=Math.sin(t*Math.PI*5);
  return {active:true,hip:21*s*fade,bob:17*Math.abs(s)*fade,angle:.10*s*fade,arm:-s*fade,step:s*fade,sx:1+.04*s*fade,sy:1-.04*s*fade};
 }
 const s=Math.sin(t*Math.PI*5);
 return {active:true,hip:12*Math.sin(t*Math.PI*2)*fade,bob:29*Math.abs(s)*fade,angle:.055*s*fade,arm:s*fade,step:-s*fade,sx:1-.07*Math.abs(s)*fade,sy:1+.06*Math.abs(s)*fade};
}
// Equal-sized grid atlas, with pixel-tight crop metadata supplied from the original generated image.
export function spriteFrame(sheet,bounds,cols,rows,col,row){
 if(!sheet?.complete||!sheet.naturalWidth||!sheet.naturalHeight)return null;
 const b=bounds[row*cols+col];if(!b)return null;
 const [x0,y0,x1,y1]=b;
 return {sheet,sx:x0*sheet.naturalWidth,sy:y0*sheet.naturalHeight,sw:(x1-x0)*sheet.naturalWidth,sh:(y1-y0)*sheet.naturalHeight};
}
export function paintMotionFrame(c,frame,x,y,h,pose){
 if(!frame||h<=0)return false;
 const w=h*frame.sw/frame.sh;
 c.save();c.translate(x+pose.shake,y-pose.bob);c.rotate(pose.angle);c.scale((pose.flip?-1:1)*pose.sx,pose.sy);
 if(pose.state==='walk'||pose.state==='run'){
  const sh=frame.sh,sw=frame.sw,cut=.77,leg=pose.leg||0;
  // Contact sprites provide the changing limbs; an extra alternating foot lift smooths the cadence.
  for(let k=0;k<2;k++){
   const side=k?1:-1,dy=-Math.max(0,side*leg)*h*.055,dx=side*leg*h*.022;
   c.drawImage(frame.sheet,frame.sx+sw*k/2,frame.sy+sh*cut,sw/2,sh*(1-cut),-w/2+w*k/2+dx,-h+h*cut+dy,w/2,h*(1-cut));
  }
  c.drawImage(frame.sheet,frame.sx,frame.sy,sw,sh*(cut+.018),-w/2,-h,w,h*(cut+.018));
 }else c.drawImage(frame.sheet,frame.sx,frame.sy,frame.sw,frame.sh,-w/2,-h,w,h);
 c.restore();return true;
}
// The creature's upper arms and hips are displaced separately across overlapping horizontal raster strips. The artwork stays anchored to the feet as the character shifts its weight.
export function paintDanceFrame(c,frame,x,y,h,pose){
 if(!frame||h<=0)return;
 const w=h*frame.sw/frame.sh;
 c.save();c.translate(x+pose.hip,y-pose.bob);c.rotate(pose.angle);c.scale(pose.sx,pose.sy);
 if(!pose.active){c.drawImage(frame.sheet,frame.sx,frame.sy,frame.sw,frame.sh,-w/2,-h,w,h);c.restore();return;}
 // Continuous overlapping horizontal strips avoid visible tile seams while the shoulders
 // open/close in sync with the alternating hip swing and the lower body shifts weight.
 const head=.39,bodyRows=17;
 for(let r=bodyRows-1;r>=0;r--){
  const v=head+(1-head)*(r+.5)/bodyRows,shoulder=Math.exp(-Math.pow((v-.55)/.14,2))*Math.min(1,(v-head)*8),hip=Math.exp(-Math.pow((v-.74)/.17,2));
  const dx=w*(pose.arm*.060*shoulder+pose.step*.055*hip);
  const stretch=1+pose.arm*.10*shoulder+pose.step*.035*hip;
  const sh=frame.sh*(1-head)/bodyRows,dh=h*(1-head)/bodyRows;
  c.drawImage(frame.sheet,frame.sx,frame.sy+head*frame.sh+r*sh,frame.sw,sh,-w*stretch/2+dx,-h+head*h+r*dh,w*stretch,dh+1.2);
 }
 c.drawImage(frame.sheet,frame.sx,frame.sy,frame.sw,frame.sh*(head+.004),-w/2,-h,w,h*(head+.004));
 c.restore();
}
export function drawCrescent(c,x,y,r){
 c.save();c.translate(x,y);c.rotate(-.45);
 c.shadowColor='#ffe8ac';c.shadowBlur=18;
 c.fillStyle='#fff2d1';c.beginPath();
 c.moveTo(r*.40,-r*.92);
 c.bezierCurveTo(-r*.84,-r*.80,-r*1.04,r*.56,r*.30,r*.94);
 c.bezierCurveTo(-r*.44,r*.36,-r*.37,-r*.37,r*.40,-r*.92);
 c.closePath();c.fill();c.restore();
}

