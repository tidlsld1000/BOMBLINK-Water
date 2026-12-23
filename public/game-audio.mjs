// Browser audio controls and short gameplay effects.
export const clampVolume=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):1;
export function createGameAudio(){
 const audio=new Audio('./christmas-memories.mp3');audio.loop=false;audio.preload='auto';
 let musicVolume=.65,effectsVolume=.55,enabled=true,context=null,active=false,started=false,blocked=false,pending=false,seen=new Set(),lastTime=-1;
 try{
  const saved=JSON.parse(localStorage.getItem('bomblink-audio')||'{}');
  if(Number.isFinite(saved.music))musicVolume=clampVolume(saved.music);
  if(Number.isFinite(saved.effects))effectsVolume=clampVolume(saved.effects);
  if(typeof saved.enabled==='boolean')enabled=saved.enabled;
 }catch{}
 function save(){try{localStorage.setItem('bomblink-audio',JSON.stringify({music:musicVolume,effects:effectsVolume,enabled}));}catch{}}
 function unlock(){
  try{
   const AudioContext=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(AudioContext){context??=new AudioContext();if(context.state==='suspended')context.resume().catch(()=>{});}
  }catch{}
  blocked=false;
  if(active&&started&&!audio.ended&&enabled&&!document.hidden&&musicVolume>0)play();
 }
 function play(){
  if(pending||!audio.paused)return;
  pending=true;
  try{const promise=audio.play();Promise.resolve(promise).catch(e=>{if(e?.name!=='AbortError')blocked=true;}).finally(()=>{pending=false;});}
  catch{pending=false;blocked=true;}
 }
 document.addEventListener('pointerdown',unlock,{passive:true});
 document.addEventListener('keydown',unlock);
 function tone(type){
  if(!enabled||!effectsVolume||context?.state!=='running')return;
  const notes={splash:[520,280],shock:[760,360,800],supply:[600,850],item:[550,740,980],cannon:[180,90],cannonHit:[230,120],down:[340,170],pickup:[670,900]}[type];
  if(!notes)return;
  const at=context.currentTime;
  notes.forEach((freq,i)=>{
   const osc=context.createOscillator(),gain=context.createGain(),t=at+i*.055;
   osc.type='sine';osc.frequency.value=freq;
   gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,.07*effectsVolume),t+.01);
   gain.gain.exponentialRampToValueAtTime(.0001,t+.12);
   osc.connect(gain);gain.connect(context.destination);osc.onended=()=>{osc.disconnect();gain.disconnect();};
   osc.start(t);osc.stop(t+.13);
  });
 }
 return {
  get enabled(){return enabled;},get musicVolume(){return musicVolume;},get effectsVolume(){return effectsVolume;},
  unlock,
  setEnabled(v){enabled=!!v;if(!enabled){audio.pause();globalThis.speechSynthesis?.cancel();}blocked=false;save();},
  setVolumes(m,e){musicVolume=clampVolume(m);effectsVolume=clampVolume(e);audio.volume=musicVolume;save();},
  sync(state,elapsed,events=[]){
   const running=state==='running',want=running&&enabled&&musicVolume>0&&!document.hidden;
   audio.volume=musicVolume;
   // Start the recording once per match. Pausing or muting preserves its position.
   if(state==='ready'||state==='ended'){
    started=false;blocked=false;
   }
   if(running&&(!started||elapsed<lastTime-.1)){
    started=true;blocked=false;
    try{audio.currentTime=0;}catch{}
   }
   if(want&&started&&audio.paused&&!audio.ended&&!blocked)play();
   else if(!want&&!audio.paused)audio.pause();
   active=running;
   if(!running||elapsed<lastTime){seen.clear();}
   if(running){
    const current=new Set();
    for(const e of events){
     const id=[e.type,e.at,e.x,e.y].join(':');current.add(id);
     if(!seen.has(id))tone(e.type);
    }
    seen=current;
   }
   lastTime=elapsed;
  }
 };
}
