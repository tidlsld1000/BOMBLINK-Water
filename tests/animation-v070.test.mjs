import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,DURATION,COUNTDOWN_DURATION,visualPosition} from '../public/zodiac-engine.mjs';
import {guardianMotion} from '../public/arena-motion-v057.mjs';
import {GUARDIAN_RIGS,kickMotion,limbAngles,paintRiggedFrame,shotPresentation} from '../public/guardian-rig.mjs';
import {createSnapshotPlayback} from '../public/network-playback.mjs';
import {CANNONBALL_SCALE,drawIronBall} from '../public/castle-water-cannons.mjs';
import {actionPhase} from '../public/zodiac-animation.mjs';
test('countdown consumes exactly three seconds with no simulation, then preserves full 116 seconds',()=>{
 const g=new ZodiacGame({teamSize:6});const before=JSON.stringify(g.players);assert.ok(g.startCountdown());
 for(let i=0;i<59;i++)g.step(.05,{dir:0,kick:true});
 assert.equal(g.state,'countdown');assert.equal(g.elapsed,0);assert.equal(JSON.stringify(g.players),before);
 g.step(.05,{dir:0});assert.equal(g.state,'running');assert.equal(g.countdown,0);assert.equal(g.elapsed,0);assert.equal(DURATION,116);assert.equal(COUNTDOWN_DURATION,3);
 g.step(.05,{dir:0});assert.ok(g.elapsed>0);assert.equal(g.players[0].y,3);
});
test('all twelve characters have a distinct applicable leg/tail rig and alternating gait',()=>{
 assert.equal(GUARDIAN_RIGS.length,12);
 const legA={state:'run',leg:1},legB={state:'run',leg:-1};
 for(let i=0;i<12;i++){
  const a=limbAngles(i,legA),b=limbAngles(i,legB);
  assert.ok(a.fore<0&&b.fore>0&&a.hind>0&&b.hind<0);
  const draws=[];const c={save(){},restore(){},translate(){},rotate(a){draws.push(a);},drawImage(...args){draws.push(args);}};
  paintRiggedFrame(c,{sheet:{},sx:0,sy:0,sw:100,sh:120},i,100,legA);
  assert.ok(draws.filter(Array.isArray).length>=3);
 }
 assert.ok(Math.abs(limbAngles(6,legA).fore)>.6);
});
test('water and lightning share the toe launch and kick follow-through',()=>{
 const kick=kickMotion(0),peak=kickMotion(.12),finish=kickMotion(.9);
 assert.ok(kick.extension>.5&&peak.extension>.95&&finish.extension<.1);
 assert.ok(limbAngles(6,{state:'idle'},peak).fore<-1);
 assert.equal(actionPhase([{owner:1,at:2}],1,1.99),null);
 assert.equal(actionPhase([{owner:1,at:2}],1,2.71),null);
 for(const lightningOnly of [true,false]){
  const launch=shotPresentation({x:3,y:5,dx:1,steps:0,distance:11,clock:0,lightningOnly});
  assert.ok(launch.x>3.5&&launch.x<4&&launch.y>5.5);assert.equal(launch.arc,0);
  const follow=shotPresentation({x:3,y:5,dx:1,steps:0,distance:11,clock:0,lightningOnly},.025);
  assert.ok(follow.x>launch.x);
 }
});
test('iron cannon projectile uses four times the prior radius and dark gradient',()=>{
 const stops=[],arcs=[];const c={save(){},restore(){},createRadialGradient(){return {addColorStop(n,v){stops.push(v);}}},beginPath(){},arc(x,y,r){arcs.push(r);},fill(){},stroke(){},ellipse(){}};
 drawIronBall(c,20,20,12);assert.equal(CANNONBALL_SCALE,4);assert.equal(arcs[0],48);assert.ok(stops.includes('#020305'));
});
test('snapshot interpolation at 60Hz stays monotonic and within server-confirmed path under irregular 20Hz arrival, for all 12 players',()=>{
 const playback=createSnapshotPlayback();let now=0,index=0,previous=-1,previousX=-1,subframes=0;
 const arrivals=[0,50,115,155,230,268,305,355,410,453,510,558,605,655,710,760,820,860,910,965,1010];
 for(now=0;now<=1100;now+=1000/60){
  while(index<arrivals.length&&arrivals[index]<=now){
   const elapsed=index*.05;
   playback.push({state:'running',elapsed,players:Array.from({length:12},(_,id)=>({id,character:id,hp:700,x:elapsed*5,y:id,dir:1}))},arrivals[index]);index++;
  }
  const s=playback.sample(now);assert.ok(s.time>=previous-1e-8);assert.ok(s.time<=(index-1)*.05+1e-8);previous=s.time;
  const p=s.positions.get(6);assert.equal(s.positions.size,12);assert.ok(p.x>=previousX-1e-8);
  if(p.x%0.25>1e-5&&p.x%0.25<.24999)subframes++;
  previousX=p.x;
 }
 assert.ok(subframes>25,'rendered interpolated frames');
 playback.clear();assert.equal(playback.sample(now),null);
});
test('running pose follows interpolated direction and continuous sub-frame stride',()=>{
 const p={id:6,dir:1,team:0,speedUntil:0};
 const a=guardianMotion(p,1,false,false,{moving:true,dir:3});
 const b=guardianMotion(p,1.04,false,false,{moving:true,dir:3});
 assert.equal(a.flip,true);assert.notEqual(a.leg,b.leg);assert.equal(a.state,'walk');
});
test('6v6 room with twelve real websocket clients shares countdown and receives authoritative movement',async()=>{
 const {createServer}=await import('../server/index.mjs');
 const {default:WebSocket}=await import('../vendor/ws/wrapper.mjs');
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port,clients=[];
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 async function until(check,timeout=8000){
  const start=Date.now();while(!check()){if(Date.now()-start>timeout)throw Error('6v6 wait timeout');await delay(20);}
 }
 async function open(i){
  const ws=new WebSocket(origin.replace('http:','ws:')+'/socket',{origin}),messages=[];clients.push({ws,messages});
  ws.on('message',raw=>messages.push(JSON.parse(raw)));
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  return {ws,messages,send:o=>ws.send(JSON.stringify(o))};
 }
 try{
  const host=await open(0);host.send({type:'create',name:'P0',size:6,character:0,team:0});
  await until(()=>host.messages.some(x=>x.type==='welcome'));
  const code=host.messages.find(x=>x.type==='welcome').code;
  const peers=[host];
  for(let i=1;i<12;i++){
   const client=await open(i);client.send({type:'join',code,name:'P'+i,character:i,team:i<6?0:1});peers.push(client);
   await until(()=>client.messages.some(x=>x.type==='welcome'));
  }
  const room=app.rooms.rooms.get(code);
  for(const client of peers)client.send({type:'ready',value:true});
  await until(()=>room.members.every(m=>m.ready));
  host.send({type:'start'});
  await until(()=>peers.every(c=>c.messages.some(m=>m.type==='state')));
  for(const p of peers){const state=p.messages.find(m=>m.type==='state').state;assert.equal(state.state,'countdown');assert.equal(state.countdown,3);assert.equal(state.players.filter(p=>p.active).length,12);}
  await until(()=>room.game.state==='running');
  const before=room.game.players.map(p=>p.y);
  // Each slot moves away from its initial row by exactly the authoritative server.
  for(const c of peers)c.send({type:'input',dir:0});
  await until(()=>room.game.players.every((p,i)=>p.y<before[i]));
  await until(()=>peers.every(c=>c.messages.some(m=>m.type==='state'&&m.state.state==='running'&&m.state.players.every((p,i)=>p.y<before[i]))));
 }finally{for(const c of clients)c.ws.terminate();app.close();}
});
