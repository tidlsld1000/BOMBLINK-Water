// Visual-only end-of-match effects. No simulation or network state is changed.
export const CELEBRATION_MS=4600,PARTICLE_LIMIT=180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const TAU=Math.PI*2;
const PALETTES=Object.freeze({
 blue:Object.freeze(['#66c9ff','#d9f6ff','#8da9ff','#ffda82']),
 green:Object.freeze(['#86f0b6','#dfffe5','#b2e986','#ffda82']),
 draw:Object.freeze(['#e1d7ff','#b9daff','#ffda82'])
});
export const celebrationTheme=winner=>winner===0?'blue':winner===1?'green':'draw';

// Absolute-time sampling avoids burst backlogs after a hidden tab or a slow frame.
// The coordinates are normalized so resizing the result dialog never spawns more particles.
export function createFireworkScene(winner,random=Math.random){
 const theme=celebrationTheme(winner),palette=PALETTES[theme];
 const plan=theme==='draw'?[[.52,.20,.40,24],[1.24,.80,.32,24],[2.10,.50,.26,28]]:
 [[.48,.15,.37,30],[.78,.84,.32,30],[1.48,.26,.23,30],[1.98,.74,.40,30],[2.64,.50,.24,44]];
 const bursts=plan.map(([at,x,y,n],index)=>({
  at,x,y,launch:Math.max(0,at-.42),palette,
  sparks:Array.from({length:n},(_,i)=>{
   const a=i*TAU/n+(random()-.5)*.10;
   return {angle:a,velocity:.22+random()*.28,life:.84+random()*.46,
    color:palette[(i+index)%palette.length],size:1+random()*1.55,
    glint:i%5===0};
  })
 }));
 return {theme,bursts};
}
export function fireworkFrame(scene,age,width,height){
 const sparks=[],rockets=[],scale=Math.min(width,height);
 if(!(age>=0&&age<CELEBRATION_MS/1000&&width>0&&height>0))return {sparks,rockets};
 for(const b of scene.bursts){
  if(age>=b.launch&&age<b.at){
   const t=clamp((age-b.launch)/(b.at-b.launch),0,1),ease=1-(1-t)**1.5;
   rockets.push({x:b.x*width,y:(.98+(b.y-.98)*ease)*height,
    tail:Math.min(23,scale*.11)*(1-t*.5),alpha:.40+.60*t,color:b.palette[0]});
  }
  const t=age-b.at;if(t<0)continue;
  for(const s of b.sparks){
   if(t>=s.life||sparks.length>=PARTICLE_LIMIT)continue;
   const p=t/s.life,travel=s.velocity*scale*(1-Math.exp(-2.3*t))/.85;
   const dx=Math.cos(s.angle),dy=Math.sin(s.angle);
   const x=b.x*width+dx*travel,y=b.y*height+dy*travel+scale*.095*t*t;
   const tail=Math.min(12,scale*.055)*(1-p);
   sparks.push({x,y,tx:x-dx*tail,ty:y-dy*tail-scale*.02*t,alpha:(1-p)**1.6,
    color:s.color,size:s.size,glint:s.glint});
  }
 }
 return {sparks,rockets};
}
export function paintFireworkFrame(ctx,frame,width,height){
 ctx.clearRect(0,0,width,height);
 ctx.lineCap='round';
 for(const r of frame.rockets){
  ctx.strokeStyle=r.color;ctx.fillStyle=r.color;ctx.globalAlpha=r.alpha*.5;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(r.x,r.y+r.tail);ctx.lineTo(r.x,r.y);ctx.stroke();
  ctx.globalAlpha=r.alpha;ctx.beginPath();ctx.arc(r.x,r.y,2.2,0,TAU);ctx.fill();
 }
 for(const s of frame.sparks){
  ctx.globalAlpha=s.alpha*.72;ctx.strokeStyle=s.color;ctx.lineWidth=s.size;
  ctx.beginPath();ctx.moveTo(s.tx,s.ty);ctx.lineTo(s.x,s.y);ctx.stroke();
  if(s.glint){ctx.globalAlpha=s.alpha;ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(s.x,s.y,s.size,0,TAU);ctx.fill();}
 }
 ctx.globalAlpha=1;
}
export function fireworkResolution(width,height,dpr=1){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)return null;
 const density=clamp(Number.isFinite(dpr)?dpr:1,1,1.75);
 const scale=Math.min(density,Math.sqrt(480000/(width*height)));
 return {width,height,pixelWidth:Math.max(1,Math.floor(width*scale)),pixelHeight:Math.max(1,Math.floor(height*scale)),scale};
}
export function createFireworks({canvas,reduced=()=>false,hidden=()=>false,
 raf=cb=>globalThis.requestAnimationFrame(cb),caf=id=>globalThis.cancelAnimationFrame(id),
 dpr=()=>globalThis.devicePixelRatio??1,random=Math.random}){
 let ctx=null,frame=null,epoch=0,running=false;
 try{ctx=canvas?.getContext?.('2d')??null;}catch{}
 function clear(){
  if(!ctx)return;
  try{ctx.setTransform?.(1,0,0,1,0,0);ctx.clearRect?.(0,0,canvas.width||0,canvas.height||0);}catch{}
 }
 function stop(){
  epoch++;running=false;
  if(frame!==null){caf(frame);frame=null;}
  clear();
 }
 function start(winner){
  stop();
  if(!ctx||reduced()||hidden())return false;
  const scene=createFireworkScene(winner,random),id=epoch;let startAt=null;
  running=true;
  function draw(now){
   // An already queued callback from a closed dialog cannot repaint a new result.
   if(id!==epoch||!running)return;
   frame=null;
   startAt??=now;
   const elapsed=Math.max(0,now-startAt);
   if(elapsed>=CELEBRATION_MS||reduced()||hidden()){stop();return;}
   try{
    const rect=canvas.getBoundingClientRect(),size=fireworkResolution(rect.width,rect.height,dpr());
    if(size){
     const {width,height,pixelWidth,pixelHeight}=size;
     if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight;}
     ctx.setTransform(pixelWidth/width,0,0,pixelHeight/height,0,0);
     paintFireworkFrame(ctx,fireworkFrame(scene,elapsed/1000,width,height),width,height);
    }
    frame=raf(draw);
   }catch{stop();}
  }
  try{frame=raf(draw);return true;}catch{stop();return false;}
 }
 return {start,stop,get active(){return running;}};
}

// Keep the game's existing four-tone arpeggio; enhance its envelope and final
// harmony using the existing pitches rather than adding a recording or new track.
export const FANFARE_SECONDS=1.15;
const EXISTING_TONES=[523.25,659.25,783.99,1046.5];
export function fanfareVoices(winner){
 if(celebrationTheme(winner)==='draw')return [
  {freq:EXISTING_TONES[0],at:0,length:.30,level:.12,type:'triangle'},
  {freq:EXISTING_TONES[1],at:.17,length:.39,level:.12,type:'triangle'}
 ];
 return [
  ...EXISTING_TONES.map((freq,i)=>({freq,at:i*.145,length:i===3?.54:.26,level:i===3?.15:.13,type:'triangle'})),
  {freq:EXISTING_TONES[0],at:.435,length:.54,level:.065,type:'sine'},
  {freq:EXISTING_TONES[2],at:.435,length:.54,level:.055,type:'sine'}
 ];
}
export function createFanfare({isSoundEnabled=()=>true,effectsVolume=()=>1,
 audioClass=()=>globalThis.AudioContext||globalThis.webkitAudioContext,hidden=()=>false}={}){
 let audio=null,master=null,voices=new Set(),generation=0,resuming=false;
 const volume=()=>{const v=effectsVolume();return Number.isFinite(v)?clamp(v,0,1):0;};
 const allowed=()=>isSoundEnabled()&&volume()>0&&!hidden();
 function unlock(){
  if(!allowed())return false;
  try{const Audio=audioClass();if(!Audio)return false;audio??=new Audio();
   if(!resuming&&audio.state!=='running'&&audio.state!=='closed'){
    resuming=true;try{Promise.resolve(audio.resume()).catch(()=>{}).finally(()=>{resuming=false;});}catch{resuming=false;}
   }
   return audio.state==='running';
  }catch{return false;}
 }
 function stop(){
  generation++;
  // Disconnect the output immediately, including scheduled future notes.
  try{master?.disconnect();}catch{}master=null;
  for(const v of voices){v.osc.onended=null;try{v.osc.stop();}catch{}try{v.osc.disconnect();v.gain.disconnect();}catch{}}
  voices.clear();
 }
 function syncSound(){
  if(!allowed()){stop();return;}
  if(master&&audio){try{master.gain.setValueAtTime(volume(),audio.currentTime);}catch{stop();}}
 }
 function play(winner){
  stop();
  if(!allowed()||audio?.state!=='running')return false;
  const id=generation;
  try{
   master=audio.createGain();master.gain.setValueAtTime(volume(),audio.currentTime);master.connect(audio.destination);
   const base=audio.currentTime+.025;
   for(const n of fanfareVoices(winner)){
    const osc=audio.createOscillator(),gain=audio.createGain(),at=base+n.at,end=at+n.length;
    const v={osc,gain};voices.add(v);
    osc.type=n.type;osc.frequency.setValueAtTime(n.freq,at);
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(n.level,at+.018);
    gain.gain.linearRampToValueAtTime(n.level*.55,at+n.length*.44);
    gain.gain.linearRampToValueAtTime(0,end);
    osc.connect(gain);gain.connect(master);
    osc.onended=()=>{
     if(id!==generation)return;
     voices.delete(v);try{osc.disconnect();gain.disconnect();}catch{}
     if(!voices.size){try{master?.disconnect();}catch{}master=null;}
    };
    osc.start(at);osc.stop(end+.005);
   }
   return true;
  }catch{stop();return false;}
 }
 return {unlock,play,stop,syncSound,get active(){return voices.size>0;}};
}

// At most one effect attempt per match in the current tab, including reload
// and reconnect. Recording the attempt even when muted avoids delayed surprises.
export const CELEBRATION_KEY='bomblink-results-celebrated-v1',SEEN_LIMIT=64;
export function createCelebrationLedger(storage){
 const seen=new Set();
 try{
  const stored=JSON.parse(storage?.getItem(CELEBRATION_KEY)||'[]');
  if(Array.isArray(stored))for(const id of stored.slice(-SEEN_LIMIT))if(typeof id==='string'&&id.length&&id.length<=160)seen.add(id);
 }catch{}
 return {claim(id){
  if(typeof id!=='string'||!id.length||id.length>160)return true;
  if(seen.has(id))return false;
  seen.add(id);while(seen.size>SEEN_LIMIT)seen.delete(seen.values().next().value);
  try{storage?.setItem(CELEBRATION_KEY,JSON.stringify([...seen]));}catch{}
  return true;
 }};
}
