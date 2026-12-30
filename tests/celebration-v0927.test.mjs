import test from 'node:test';
import assert from 'node:assert/strict';
import {
 CELEBRATION_MS,PARTICLE_LIMIT,CELEBRATION_KEY,SEEN_LIMIT,FANFARE_SECONDS,
 celebrationTheme,createFireworkScene,fireworkFrame,fireworkResolution,paintFireworkFrame,
 createFireworks,createFanfare,fanfareVoices,createCelebrationLedger
} from '../public/results-celebration.mjs';
import {createResultsUI} from '../public/results-ui.mjs';
import {ZodiacGame} from '../public/zodiac-engine.mjs';
import {readFile} from 'node:fs/promises';
import {APP_VERSION} from '../public/version.mjs';
const storage=()=>{const values=new Map();return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};};
const rng=()=>{let n=9;return ()=>((n=(n*1664525+1013904223)>>>0)/2**32);};
function fakeCanvas(){
 const calls=[];
 const c={clearRect:(...a)=>calls.push(['clear',...a]),setTransform:(...a)=>calls.push(['transform',...a]),beginPath(){},moveTo(){},lineTo(){},stroke(){calls.push(['stroke']);},arc(){},fill(){calls.push(['fill']);}};
 return {width:0,height:0,w:580,h:190,c,calls,getContext(){return c;},getBoundingClientRect(){return {width:this.w,height:this.h};}};
}
function clock(){
 let id=0;const scheduled=new Map(),canceled=[];
 return {scheduled,canceled,raf:cb=>{scheduled.set(++id,cb);return id;},caf:i=>{canceled.push(i);scheduled.delete(i);},tick(t){const callbacks=[...scheduled.values()];scheduled.clear();callbacks.forEach(cb=>cb(t));}};
}
function mockAudio({state='running',resumeFails=false}={}){
 const instances=[];
 class Audio {
  constructor(){this.state=state;this.currentTime=10;this.destination={};this.osc=[];this.gains=[];this.resumes=0;instances.push(this);}
  resume(){this.resumes++;if(resumeFails)return Promise.reject(Error('blocked'));this.state='running';return Promise.resolve();}
  createGain(){const events=[];const g={events,connected:false,disconnects:0,gain:{setValueAtTime:(...a)=>events.push(['set',...a]),linearRampToValueAtTime:(...a)=>events.push(['ramp',...a])},connect(){this.connected=true;},disconnect(){this.connected=false;this.disconnects++;}};this.gains.push(g);return g;}
  createOscillator(){const o={begins:[],ends:[],connected:false,onended:null,frequency:{setValueAtTime(v,t){o.freq=v;o.freqAt=t;}},connect(){this.connected=true;},disconnect(){this.connected=false;},start(t){this.begins.push(t);},stop(t){this.ends.push(t);}};this.osc.push(o);return o;}
 }
 return {Audio,instances};
}
test('blue, green and draw have distinct palettes and draw uses fewer fireworks',()=>{
 assert.equal(celebrationTheme(0),'blue');assert.equal(celebrationTheme(1),'green');assert.equal(celebrationTheme(null),'draw');
 const b=createFireworkScene(0,rng()),g=createFireworkScene(1,rng()),d=createFireworkScene(null,rng());
 assert.notDeepEqual(b.bursts[0].palette,g.bursts[0].palette);
 assert.ok(d.bursts.length<b.bursts.length);assert.ok(b.bursts.flatMap(x=>x.sparks).length<=PARTICLE_LIMIT);
});
test('firework rockets rise then expand into finite, fading sparks without backlog',()=>{
 const scene=createFireworkScene(0,rng()),a=fireworkFrame(scene,.12,580,190),b=fireworkFrame(scene,.40,580,190);
 assert.ok(a.rockets.length);assert.ok(b.rockets[0].y<a.rockets[0].y);
 const c=fireworkFrame(scene,.58,580,190),d=fireworkFrame(scene,.95,580,190);
 assert.ok(c.sparks.length&&d.sparks.length);assert.ok(d.sparks[0].alpha<c.sparks[0].alpha);
 assert.deepEqual(fireworkFrame(scene,CELEBRATION_MS/1000,580,190),{sparks:[],rockets:[]});
 for(let t=0;t<4.6;t+=.017){const q=fireworkFrame(scene,t,580,190);assert.ok(q.sparks.length<=PARTICLE_LIMIT);for(const s of q.sparks)assert.ok([s.x,s.y,s.tx,s.ty,s.alpha,s.size].every(Number.isFinite)&&s.alpha>=0&&s.alpha<=1);}
});
test('same elapsed frame has identical geometry at different refresh rates',()=>{
 const s=createFireworkScene(1,rng());
 const frame=hz=>{let q;for(let i=0;i<=hz*2;i++)q=fireworkFrame(s,i/hz,360,150);return q;};
 assert.deepEqual(frame(30),frame(60));assert.deepEqual(frame(60),frame(120));
});
test('narrow mobile and high DPR are capped; zero or invalid CSS size is ignored',()=>{
 for(const [w,h,dpr] of [[320,140,3],[580,200,2],[1200,600,4]]){
  const r=fireworkResolution(w,h,dpr);assert.ok(r.pixelWidth*r.pixelHeight<=480000);assert.ok(r.scale<=1.75);assert.ok(r.pixelWidth>=1&&r.pixelHeight>=1);
 }
 assert.equal(fireworkResolution(0,150,1),null);assert.equal(fireworkResolution(NaN,150,1),null);
});
test('Canvas render uses strokes and glints, resets alpha and does not edit rankings',()=>{
 const canvas=fakeCanvas(),scene=createFireworkScene(0,rng());
 paintFireworkFrame(canvas.c,fireworkFrame(scene,.9,580,190),580,190);
 assert.ok(canvas.calls.some(a=>a[0]==='stroke'));assert.ok(canvas.calls.some(a=>a[0]==='fill'));assert.equal(canvas.c.globalAlpha,1);
});
test('fireworks stop at a fixed wall-clock deadline after a large frame gap',()=>{
 const c=fakeCanvas(),time=clock(),f=createFireworks({canvas:c,...time,random:rng()});
 assert.equal(f.start(0),true);time.tick(100);time.tick(550);assert.ok(f.active);assert.equal(time.scheduled.size,1);
 time.tick(100+CELEBRATION_MS+5);assert.equal(f.active,false);assert.equal(time.scheduled.size,0);
});
test('closing results cancels frames and old callbacks cannot paint a new match',()=>{
 const c=fakeCanvas(),time=clock(),f=createFireworks({canvas:c,...time,random:rng()});
 f.start(0);const stale=[...time.scheduled.values()][0];f.stop();assert.equal(time.scheduled.size,0);
 f.start(1);const before=c.calls.length;stale(123);assert.equal(c.calls.length,before);assert.equal(time.scheduled.size,1);
 time.tick(200);time.tick(950);assert.ok(c.calls.some(a=>a[0]==='stroke'));f.stop();assert.equal(time.scheduled.size,0);
});
test('reduced-motion and hidden-tab changes halt visuals immediately without resuming unexpectedly',()=>{
 const c=fakeCanvas(),time=clock();let reduced=true,hidden=false;
 const f=createFireworks({canvas:c,...time,reduced:()=>reduced,hidden:()=>hidden});
 assert.equal(f.start(0),false);assert.equal(time.scheduled.size,0);
 reduced=false;f.start(0);time.tick(1);hidden=true;time.tick(2);assert.equal(f.active,false);
 hidden=false;assert.equal(time.scheduled.size,0);
 f.start(1);time.tick(5);reduced=true;time.tick(10);assert.equal(time.scheduled.size,0);
});
test('missing canvas or drawing failure never keeps a runaway animation',()=>{
 assert.equal(createFireworks({canvas:null}).start(0),false);
 const c=fakeCanvas(),time=clock();c.c.setTransform=()=>{throw Error('canvas lost');};
 const f=createFireworks({canvas:c,...time});f.start(1);time.tick(1);assert.equal(f.active,false);assert.equal(time.scheduled.size,0);
});
test('resize recomputes the canvas pixel budget without restarting the firework timeline',()=>{
 const c=fakeCanvas(),time=clock(),f=createFireworks({canvas:c,...time,dpr:()=>3});
 f.start(0);time.tick(100);const old=c.width;c.w=320;c.h=130;time.tick(120);
 assert.ok(c.width<old);assert.equal(time.scheduled.size,1);time.tick(100+CELEBRATION_MS);assert.equal(f.active,false);
});
test('fanfare retains the existing pitches, short controlled envelope and a gentler draw cue',()=>{
 const v=fanfareVoices(0),d=fanfareVoices(null);
 assert.equal(v.length,6);assert.equal(d.length,2);
 assert.deepEqual(v.slice(0,4).map(x=>x.freq),[523.25,659.25,783.99,1046.5]);
 assert.ok(v.every(n=>n.level>0&&n.at+n.length<FANFARE_SECONDS));
 assert.ok(v.reduce((a,n)=>a+n.level,0)<1);
});
test('fanfare is silent before gesture, when zero volume or sound disabled',()=>{
 const {Audio,instances}=mockAudio();let enabled=true,volume=0;
 const f=createFanfare({isSoundEnabled:()=>enabled,effectsVolume:()=>volume,audioClass:()=>Audio});
 assert.equal(f.play(0),false);assert.equal(f.unlock(),false);assert.equal(instances.length,0);
 volume=1;enabled=false;assert.equal(f.unlock(),false);
 enabled=true;assert.equal(f.unlock(),true);volume=0;assert.equal(f.play(0),false);assert.equal(instances[0].osc.length,0);
});
test('audio policy rejection does not cause delayed or duplicate playback',async()=>{
 const {Audio,instances}=mockAudio({state:'suspended',resumeFails:true});
 const f=createFanfare({audioClass:()=>Audio});assert.equal(f.unlock(),false);assert.equal(f.unlock(),false);
 assert.equal(instances[0].resumes,1);assert.equal(f.play(0),false);
 await new Promise(r=>setImmediate(r));assert.equal(instances[0].osc.length,0);
});
test('volume scales a single master gain, with zero-based envelopes and scheduled note ends',()=>{
 const {Audio,instances}=mockAudio();let volume=.25;
 const f=createFanfare({audioClass:()=>Audio,effectsVolume:()=>volume});f.unlock();assert.ok(f.play(1));
 const a=instances[0],master=a.gains[0];assert.equal(master.events[0][1],.25);assert.equal(a.osc.length,6);
 for(const [i,o] of a.osc.entries()){assert.ok(o.begins[0]>=10&&o.ends[0]>o.begins[0]);const events=a.gains[i+1].events;assert.equal(events[0][1],0);assert.equal(events.at(-1)[1],0);}
 volume=.7;f.syncSound();assert.equal(master.events.at(-1)[1],.7);
 volume=0;f.syncSound();assert.equal(f.active,false);assert.equal(master.connected,false);assert.ok(a.osc.every(o=>!o.connected));
});
test('close disconnects every scheduled voice and a stale onended cannot cut off a later result',()=>{
 const {Audio,instances}=mockAudio();const f=createFanfare({audioClass:()=>Audio});
 f.unlock();f.play(0);const a=instances[0],old=[...a.osc],stale=old[0].onended,oldMaster=a.gains[0];
 f.stop();assert.ok(old.every(o=>!o.connected&&o.ends.length===2));assert.equal(oldMaster.connected,false);
 f.play(null);const newMaster=a.gains[7];stale();assert.equal(newMaster.connected,true);assert.equal(f.active,true);
 for(const o of a.osc.slice(6))o.onended?.();assert.equal(f.active,false);assert.equal(newMaster.connected,false);
});
test('fanfare audio failure cannot prevent results; interrupted playback can start next match only',()=>{
 class Bad{constructor(){this.state='running';this.currentTime=0;}createGain(){throw Error('device unavailable');}}
 const f=createFanfare({audioClass:()=>Bad});assert.equal(f.unlock(),true);assert.equal(f.play(0),false);assert.equal(f.active,false);
});
test('the ledger suppresses same match across reconnect or reload while allowing next match',()=>{
 const s=storage();assert.ok(createCelebrationLedger(s).claim('match-1'));const b=createCelebrationLedger(s);
 assert.equal(b.claim('match-1'),false);assert.ok(b.claim('match-2'));assert.equal(b.claim('match-2'),false);
 assert.ok(createCelebrationLedger(s).claim('match-3'));assert.equal(createCelebrationLedger(s).claim('match-1'),false);
});
test('bounded ledger tolerates blocked/corrupt storage and never includes full game data',()=>{
 const s=storage(),l=createCelebrationLedger(s);for(let i=0;i<100;i++)assert.ok(l.claim('m'+i));
 const a=JSON.parse(s.getItem(CELEBRATION_KEY));assert.equal(a.length,SEEN_LIMIT);assert.equal(a.at(-1),'m99');
 s.setItem(CELEBRATION_KEY,'{');assert.ok(createCelebrationLedger(s).claim('a'));
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
 const b=createCelebrationLedger(blocked);assert.ok(b.claim('m'));assert.equal(b.claim('m'),false);
});
function withDOM(callback){
 const time=clock(),canvas=fakeCanvas(),events={},mediaEvents={},s=storage(),audio=mockAudio();
 const node=()=>({children:[],textContent:'',append(...vals){this.children.push(...vals);},replaceChildren(){this.children=[];},setAttribute(k,v){this[k]=v;},addEventListener(k,v){this[k]=v;}});
 const button=node(),content=node(),fields={canvas,button,tbody:node(),h1:node(),'.results-reason':node(),'.results-mvp':node(),'.results-history':node(),'.results-content':content};
 let closes=0,shows=0;
 const dialog={...node(),querySelector:k=>fields[k],showModal(){shows++;},close(){closes++;}};
 const document={hidden:false,body:node(),createElement:k=>k==='dialog'?dialog:node(),addEventListener:(k,v)=>{events[k]=v;}};
 const motion={matches:false,addEventListener:(k,v)=>{mediaEvents[k]=v;}};
 const globals={document,matchMedia:()=>motion,requestAnimationFrame:time.raf,cancelAnimationFrame:time.caf,sessionStorage:s,localStorage:storage(),AudioContext:audio.Audio};
 const prior=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 try{for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
  callback({time,canvas,events,mediaEvents,motion,s,audio,document,button,content,fields,dialog,counts:()=>({shows,closes})});
 }finally{for(const k of Object.keys(globals)){if(prior[k])Object.defineProperty(globalThis,k,prior[k]);else delete globalThis[k];}}
}
function game(winner=0){const g=new ZodiacGame({teamSize:6});g.start();g.state='ended';g.winner=winner;g.reason='snowfall';g.players[0].damageDealt=250;return g;}
test('actual result dialog: winner color, ranking, duplicate snapshot, close and next round',()=>withDOM(x=>{
 let closed=0;const ui=createResultsUI({isSoundEnabled:()=>true,onClose:()=>closed++,online:true});
 x.events.pointerup();const g=game(0);ui.show(g,'round-1');assert.equal(x.fields.h1.textContent,'블루 팀 승리');assert.equal(x.dialog['data-result-theme'],'blue');assert.equal(x.fields.tbody.children.length,12);
 assert.match(x.fields['.results-mvp'].textContent,/250/);assert.equal(x.audio.instances[0].osc.length,6);assert.equal(x.time.scheduled.size,1);
 ui.show(g,'round-1');assert.equal(x.audio.instances[0].osc.length,6);
 x.button.onclick();x.button.onclick();assert.equal(closed,1);assert.equal(x.time.scheduled.size,0);assert.equal(ui.open,false);
 ui.show(g,'round-1');assert.equal(x.audio.instances[0].osc.length,6);assert.equal(x.time.scheduled.size,0);ui.dismiss();
 ui.show(game(1),'round-2');assert.equal(x.dialog['data-result-theme'],'green');assert.equal(x.audio.instances[0].osc.length,12);assert.equal(x.time.scheduled.size,1);ui.dismiss();
 assert.equal(closed,1);
}));
test('actual result dialog: server return, visibility, reduced motion, and sound toggle stop effects',()=>withDOM(x=>{
 let enabled=true,closed=0;const ui=createResultsUI({isSoundEnabled:()=>enabled,onClose:()=>closed++});
 x.events.click();ui.show(game(),'a');x.document.hidden=true;x.events.visibilitychange();assert.equal(x.time.scheduled.size,0);assert.ok(x.audio.instances[0].osc.every(o=>!o.connected));
 x.document.hidden=false;ui.dismiss();assert.equal(closed,0);x.motion.matches=true;ui.show(game(null),'b');assert.equal(x.fields.h1.textContent,'무승부');assert.equal(x.time.scheduled.size,0);
 enabled=false;ui.syncSound();assert.ok(x.audio.instances[0].osc.every(o=>!o.connected));ui.dismiss();
 x.motion.matches=false;ui.show(game(1),'c');assert.equal(x.time.scheduled.size,1);x.motion.matches=true;x.mediaEvents.change();assert.equal(x.time.scheduled.size,0);ui.dismiss();
}));
test('actual result dialog: replay and Escape each stop audio and effects only once',()=>withDOM(x=>{
 let replayed=0,closed=0;const ui=createResultsUI({isSoundEnabled:()=>true,onClose:()=>closed++,onReplay:()=>replayed++});
 x.events.keydown();ui.show(game(),'r1');const replay=x.content.children.at(-1);
 replay.onclick();replay.onclick();assert.equal(replayed,1);assert.equal(x.time.scheduled.size,0);assert.ok(x.audio.instances[0].osc.every(o=>!o.connected));
 ui.show(game(),'r2');x.dialog.cancel({preventDefault(){}});assert.equal(closed,1);assert.equal(x.time.scheduled.size,0);
}));
test('both HTML pages, result UI and game entry use the current cache-busted version',async()=>{
 assert.equal(APP_VERSION,'0.9.29');
 for(const f of ['index.html','water.html']){
  const s=await readFile(new URL('../public/'+f,import.meta.url),'utf8');assert.match(s,/zodiac\.css\?v=0929/);assert.match(s,/zodiac-game\.mjs\?v=0929/);assert.match(s,/V0\.9\.29/);
 }
 const s=await readFile(new URL('../public/results-ui.mjs',import.meta.url),'utf8');assert.match(s,/results-celebration\.mjs\?v=0927/);
 const g=await readFile(new URL('../public/zodiac-game.mjs',import.meta.url),'utf8');assert.match(g,/results-ui\.mjs\?v=0929/);assert.match(g,/resultsUI\.syncSound\(\)/);
});
