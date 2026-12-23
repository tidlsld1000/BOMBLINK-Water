import test from 'node:test';
import assert from 'node:assert/strict';
import {APP_VERSION} from '../public/version.mjs';
import {createServer} from '../server/index.mjs';
import {Rooms} from '../server/rooms.mjs';
import WebSocket from '../vendor/ws/wrapper.mjs';
import {speakShock} from '../public/shock-voice.mjs';
import {createGameAudio} from '../public/game-audio.mjs';
const fake=()=>({readyState:1,bufferedAmount:0,send(){}});
const waitTurn=()=>new Promise(r=>setImmediate(r));
test('online automatic AI appears in lobby and a joining human replaces an automatic AI',()=>{
 const rooms=new Rooms(),r=rooms.create(fake(),{name:'Host',size:3,team:0});
 const host=r.members[0];rooms.changeAI(r,host,1,1);
 assert.equal(rooms.lobby(r).ai.length,1);
 rooms.setFillBots(r,host,true);
 let l=rooms.lobby(r);assert.equal(l.fillBots,true);assert.equal(l.ai.length,5);
 assert.equal(l.ai.filter(b=>b.team===0).length,2);assert.equal(l.ai.filter(b=>b.team===1).length,3);
 const automatic=l.ai.find(b=>b.team===1&&b.auto);
 rooms.join(fake(),{name:'Guest',code:r.code,team:1,character:automatic.character});
 l=rooms.lobby(r);assert.equal(l.ai.length,4);assert.equal(l.members.length,2);
 assert.equal(new Set([...l.members,...l.ai].map(p=>p.character)).size,6);
 assert.throws(()=>rooms.changeAI(r,host,0,1),/자동/);
 rooms.setFillBots(r,host,false);assert.equal(rooms.lobby(r).ai.length,1);
 rooms.setFillBots(r,host,true);for(const m of r.members)rooms.ready(r,m,true);
 const preview=new Map(rooms.lobby(r).ai.map(b=>[b.id,b.character]));
 rooms.start(r,host,false);assert.equal(r.bots.length,4);
 for(const id of r.bots)assert.equal(r.game.players[id].character,preview.get(id));
});
test('real websocket 3v3 host can add three green AI, remove, auto-fill and start',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;
 const ws=new WebSocket(origin.replace('http:','ws:')+'/socket',{origin});
 const inbox=[],waiters=[];
 ws.on('message',raw=>{const m=JSON.parse(raw);const i=waiters.findIndex(w=>w.type===m.type);if(i>=0){const [w]=waiters.splice(i,1);clearTimeout(w.timer);w.resolve(m);}else inbox.push(m);});
 const receive=type=>{const i=inbox.findIndex(m=>m.type===type);if(i>=0)return Promise.resolve(inbox.splice(i,1)[0]);return new Promise((resolve,reject)=>{const w={type,resolve,timer:setTimeout(()=>reject(Error('timeout '+type)),3000)};waiters.push(w);});};
 const send=m=>ws.send(JSON.stringify(m));
 try{
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  send({type:'create',name:'Host',size:3,team:0});
  const welcome=await receive('welcome');let l=await receive('lobby');assert.equal(l.version,APP_VERSION);
  // Rapid clicks must accumulate, rather than repeatedly sending the same stale count.
  for(let i=0;i<3;i++)send({type:'aiDelta',team:1,delta:1});
  for(let i=1;i<=3;i++){l=await receive('lobby');assert.equal(l.ai.filter(b=>b.team===1).length,i);}
  send({type:'aiDelta',team:1,delta:-1});l=await receive('lobby');assert.equal(l.ai.length,2);
  send({type:'fillBots',value:true});l=await receive('lobby');assert.equal(l.ai.length,5);assert.equal(l.fillBots,true);
  send({type:'ready',value:true});await receive('lobby');
  send({type:'start'});const playing=await receive('lobby');assert.equal(playing.phase,'playing');
  const state=(await receive('state')).state;assert.equal(state.players.filter(p=>p.active).length,6);
  assert.equal(app.rooms.rooms.get(welcome.code).bots.length,5);
 }finally{ws.terminate();app.close();}
});
test('MP3 server supports full response, partial byte ranges, HEAD and health version',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 try{
  let r=await fetch(base+'/health');assert.equal((await r.json()).version,APP_VERSION);
  r=await fetch(base+'/christmas-memories.mp3',{method:'HEAD'});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'audio/mpeg');assert.equal(r.headers.get('accept-ranges'),'bytes');const length=Number(r.headers.get('content-length'));assert.ok(length>1e6);
  r=await fetch(base+'/christmas-memories.mp3',{headers:{Range:'bytes=0-99'}});assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 0-99/'+length);assert.equal((await r.arrayBuffer()).byteLength,100);
  r=await fetch(base+'/christmas-memories.mp3',{headers:{Range:'bytes='+length+'-'}});assert.equal(r.status,416);
 }finally{app.close();}
});
test('surprised Korean reaction changes pitch, speed, phrase and respects effects volume',()=>{
 const spoken=[],synth={speaking:false,getVoices:()=>[{lang:'ko-KR'}],speak:u=>spoken.push(u)};
 class Utterance{constructor(text){this.text=text;}}
 const params={synth,Utterance,enabled:true,volume:.4,active:true};
 assert.equal(speakShock({...params,random:()=>0,now:10,last:0}),10);
 assert.equal(speakShock({...params,random:()=>.8,now:13,last:10}),13);
 assert.notEqual(spoken[0].text,spoken[1].text);assert.ok(spoken[0].pitch>1.3);assert.ok(spoken[0].rate>1);assert.equal(spoken[0].volume,.4);
 assert.equal(speakShock({...params,now:13.5,last:13}),13);
 assert.equal(spoken.length,2);
});
test('Web Audio unlock before online start, plays once, pauses, resumes and resets for a new match',async()=>{
 const keys=['Audio','AudioContext','webkitAudioContext','document','localStorage','fetch'];
 const prior=Object.fromEntries(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const sources=[];let ctx;
 class Context{
  constructor(){ctx=this;this.state='suspended';this.currentTime=0;this.destination={};}
  resume(){this.state='running';return Promise.resolve();}
  decodeAudioData(){return Promise.resolve({duration:115.98});}
  createGain(){return {gain:{value:1},connect(){}};}
  createBufferSource(){const s={loop:null,connect(){},disconnect(){},start(_when,offset){this.offset=offset;},stop(){}};sources.push(s);return s;}
 }
 class Media{constructor(){this.paused=true;this.ended=false;}pause(){this.paused=true;}play(){throw Error('HTML fallback should not run');}}
 Object.assign(globalThis,{Audio:Media,AudioContext:Context,document:{hidden:false,addEventListener(){}},fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),localStorage:{getItem:()=>null,setItem(){}}});
 try{
  const music=createGameAudio();music.sync('ready',0);assert.equal(music.needsGesture,true);
  music.unlock();await waitTurn();assert.equal(music.needsGesture,false);
  music.sync('running',0);assert.equal(sources.length,1);assert.equal(sources[0].offset,0);assert.equal(sources[0].loop,false);
  ctx.currentTime=25;music.sync('paused',25);music.sync('running',25);
  assert.equal(sources.length,2);assert.equal(sources[1].offset,25);
  sources[1].onended();music.sync('running',115.99);assert.equal(sources.length,2);assert.equal(music.status,'음악 재생 완료');
  music.sync('ended',116);music.sync('running',0);assert.equal(sources.length,3);assert.equal(sources[2].offset,0);
 }finally{
  for(const k of keys){if(prior[k])Object.defineProperty(globalThis,k,prior[k]);else delete globalThis[k];}
 }
});
