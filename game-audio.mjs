// Recorded background music uses Web Audio after a real user gesture.
// HTMLMediaElement is retained as a fallback for browsers without Web Audio.
export const clampVolume=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):1;
export const MAP_MUSIC=Object.freeze({
 glacier:'./christmas-memories.mp3',
 blossom:'./arena-blossom-music-v082.mp3',
 candy:'./arena-candy-music-v082.mp3',
 beach:'./arena-beach-music-v082.mp3'
});
export function createGameAudio(initialMap='glacier'){
 const trackFor=map=>MAP_MUSIC[map]||MAP_MUSIC.glacier;
 let track=trackFor(initialMap),url=new URL(track,import.meta.url).href,trackEpoch=0;
 const AudioContextClass=globalThis.AudioContext||globalThis.webkitAudioContext;
 const audio=new Audio(url);audio.loop=false;audio.preload=AudioContextClass?'none':'auto';
 let musicVolume=.65,effectsVolume=.55,enabled=true,context=null,active=false,started=false,blocked=false,pending=false,seen=new Set(),lastTime=-1;
 let buffer=null,decodeStarted=false,webFailed=false,webSource=null,webGain=null,gainConnected=false,offset=0,sourceStart=0,finished=false;
 // Start the music download on the first real interaction, not while the
 // initial arena and character images are competing to appear.
 let bytes=null;
 try{
  const saved=JSON.parse(localStorage.getItem('bomblink-audio')||'{}');
  if(Number.isFinite(saved.music))musicVolume=clampVolume(saved.music);
  if(Number.isFinite(saved.effects))effectsVolume=clampVolume(saved.effects);
  if(typeof saved.enabled==='boolean')enabled=saved.enabled;
 }catch{}
 function save(){try{localStorage.setItem('bomblink-audio',JSON.stringify({music:musicVolume,effects:effectsVolume,enabled}));}catch{}}
 const usesWebAudio=()=>!!AudioContextClass&&!webFailed;
 function stopSource(preserve=true){
  if(!webSource)return;
  const source=webSource;webSource=null;
  if(preserve)offset=Math.min(buffer.duration,offset+Math.max(0,context.currentTime-sourceStart));
  source.onended=null;
  try{source.stop();source.disconnect();}catch{}
 }
 function resetTrack(at=0){
  stopSource(false);offset=at;finished=false;blocked=false;
  audio.pause();try{audio.currentTime=at;}catch{}
 }
 function prepareBuffer(){
  if(decodeStarted||!context||!usesWebAudio())return;
  decodeStarted=true;const epoch=trackEpoch;
  bytes??=fetch(url).then(r=>{if(!r.ok)throw Error('Audio HTTP '+r.status);return r.arrayBuffer();}).catch(()=>null);
  bytes.then(data=>{
   if(!data)throw Error('Music download failed');
   return context.decodeAudioData(data);
  }).then(decoded=>{if(epoch===trackEpoch)buffer=decoded;}).catch(()=>{if(epoch===trackEpoch){webFailed=true;audio.preload='auto';}});
 }
 function setMap(map){
  const next=trackFor(map);if(next===track)return;
  track=next;trackEpoch++;resetTrack();
  url=new URL(track,import.meta.url).href;
  buffer=null;bytes=null;decodeStarted=false;webFailed=false;
  active=false;started=false;lastTime=-1;pending=false;seen.clear();
  audio.src=url;audio.preload=AudioContextClass?'none':'auto';audio.load?.();
  // A map change in a lobby cannot keep playing the preceding soundtrack.
  if(context)prepareBuffer();
 }
 function unlock(){
  blocked=false;
  if(AudioContextClass){
   try{
    context??=new AudioContextClass();
    if(context.state!=='running')Promise.resolve(context.resume()).catch(()=>{blocked=true;});
    prepareBuffer();
   }catch{webFailed=true;}
  }
  if(active&&started&&!finished&&enabled&&!document.hidden&&musicVolume>0&&!usesWebAudio())play();
 }
 function play(){
  if(pending||!audio.paused||audio.ended||finished)return;
  pending=true;const epoch=trackEpoch;
  try{
   const promise=audio.play();
   Promise.resolve(promise).then(()=>{if(epoch===trackEpoch)blocked=false;}).catch(e=>{if(epoch===trackEpoch&&e?.name!=='AbortError')blocked=true;}).finally(()=>{if(epoch===trackEpoch)pending=false;});
  }catch{pending=false;blocked=true;}
 }
 function startSource(){
  if(!buffer||!context||context.state!=='running'||webSource||finished)return;
  if(offset>=buffer.duration){finished=true;return;}
  try{
   webGain??=context.createGain();webGain.gain.value=musicVolume;
   // Only connect the shared gain once.
   if(!gainConnected){webGain.connect(context.destination);gainConnected=true;}
   const node=context.createBufferSource();node.buffer=buffer;node.loop=false;node.connect(webGain);
   webSource=node;sourceStart=context.currentTime;
   node.onended=()=>{if(webSource===node){webSource=null;finished=true;offset=buffer.duration;try{node.disconnect();}catch{}}};
   node.start(0,offset);blocked=false;
  }catch{webFailed=true;stopSource();audio.preload='auto';}
 }
 document.addEventListener('pointerdown',unlock,{passive:true});
 document.addEventListener('keydown',unlock);
 document.addEventListener('click',unlock,{passive:true});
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
 function status(){
  if(!enabled||musicVolume===0)return '음악 꺼짐';
  if(finished||(!usesWebAudio()&&audio.ended))return '음악 재생 완료';
  if(blocked)return '음악 재생 버튼을 눌러 주세요';
  if(usesWebAudio()){
   if(!context||context.state!=='running')return '음악 활성화 필요';
   if(!buffer)return '음악 불러오는 중';
   return webSource?'음악 재생 중':'음악 준비 완료';
  }
  if(audio.error)return '음악 파일을 불러오지 못했습니다';
  return !audio.paused?'음악 재생 중':'음악 준비 완료';
 }
 return {
  get enabled(){return enabled;},get musicVolume(){return musicVolume;},get effectsVolume(){return effectsVolume;},
  get status(){return status();},get needsGesture(){return enabled&&musicVolume>0&&(blocked||(usesWebAudio()&&(!context||context.state!=='running')));},
  unlock,setMap,get track(){return track;},
  setEnabled(v){enabled=!!v;if(!enabled){audio.pause();stopSource();globalThis.speechSynthesis?.cancel();}blocked=false;save();},
  setVolumes(m,e){musicVolume=clampVolume(m);effectsVolume=clampVolume(e);audio.volume=musicVolume;if(webGain)webGain.gain.value=musicVolume;save();},
  sync(state,elapsed,events=[]){
   const running=state==='running',want=running&&enabled&&musicVolume>0&&!document.hidden;
   audio.volume=musicVolume;
   if(state==='ready'||state==='ended'){
    if(started)resetTrack();
    started=false;blocked=false;
   }
   if(running&&(!started||elapsed<lastTime-.1)){
    started=true;
    // A new match starts at zero. Rejoining an ongoing match seeks to its current game time.
    resetTrack(elapsed>1?elapsed:0);
   }
   if(usesWebAudio()){
    if(want&&started&&!blocked)startSource();
    else if(!want)stopSource();
   }else{
    if(audio.ended)finished=true;
    if(want&&started&&!blocked&&!finished)play();
    else if(!want&&!audio.paused)audio.pause();
   }
   active=running;
   if(!running||elapsed<lastTime)seen.clear();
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
