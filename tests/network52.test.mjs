import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchHealth} from '../connection-health.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {ZodiacGame} from '../zodiac-engine.mjs';
import {decodeRoster} from '../roster-wire.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';

test('duplicate and out-of-order world frames cannot make a frozen match live',()=>{
 const h=createMatchHealth(),f=(elapsed,state='running',countdown=0)=>({state,elapsed,countdown});
 assert.equal(h.receiveFrame('m',0,f(0,'countdown',3)),'fresh');
 assert.equal(h.receiveFrame('m',10,f(0,'countdown',2.9)),'fresh');
 assert.equal(h.receiveFrame('m',20,f(0,'running')),'fresh');
 assert.equal(h.receiveFrame('m',40,f(.02)),'fresh');
 assert.equal(h.receiveFrame('m',1200,f(.02)),'duplicate');
 assert.equal(h.status('m',1200),'slow');
 assert.equal(h.receiveFrame('m',2100,f(.01)),'old');
 assert.equal(h.receiveFrame('m',2200,f(0,'countdown',1)),'old');
 assert.equal(h.status('m',2200),'stale');
 assert.equal(h.receiveFrame('m',2210,f(.03)),'fresh');
 assert.equal(h.status('m',2210),'live');
 h.reset();assert.equal(h.receiveFrame('m',2220,f(.01)),'fresh'); // new socket or host recovery
});

function fixture(){
 const rooms=new Rooms(),game=new ZodiacGame({map:'aqua',teamSize:6,random:()=>.35});
 game.start();const peers=Array.from({length:12},(_,id)=>({
  readyState:1,bufferedAmount:0,fastPlay:true,volleyTables:true,relay:id%2===1,
  data:[],send(raw){this.data.push(JSON.parse(raw))}
 }));
 const room={code:'net',phase:'playing',matchId:'r',game,members:peers.map((ws,id)=>({id,ws})),spectators:[]};
 return {rooms,game,peers,room};
}
test('congested peers back off independently and recover normal cadence; final states always sent',()=>{
 const {rooms,game,peers,room}=fixture(),[bad,healthy,relay]=[peers[0],peers[2],peers[1]];
 const send=(now,pickedUp=false)=>rooms.snapshot(room,{periodic:true,pickedUp,now});
 send(0);
 for(let t=33;t<=165;t+=33){bad.bufferedAmount=48000;send(t,true);}
 assert.equal(bad.data.length,1); // avoid stacking ordinary item snapshots behind a backlog
 assert.equal(healthy.data.length,6); // healthy peer still runs at 33 ms
 bad.bufferedAmount=0;
 for(let t=198;t<=495;t+=33)send(t);
 assert.ok(bad.data.length<healthy.data.length-5);
 const a=bad.data.length;
 for(let t=528;t<=2508;t+=33)send(t);
 assert.ok(bad.data.length-a>45); // complete recovery after stable drain
 assert.ok(relay.data.length<healthy.data.length);
 bad.bufferedAmount=100000;game.state='ended';rooms.snapshot(room,{now:2509});
 assert.equal(bad.data.at(-1).state.state,'ended');
 const final=structuredClone(bad.data.at(-1));decodeRoster(final);
 assert.equal(final.state.players.length,12);
});

test('loss burst never rewinds world time, skips through walls, or invents pickups',()=>{
 const {rooms,game,peers,room}=fixture(),play=createSnapshotPlayback();
 let lastTime=-1,lastPos,latest=0,peak=0;const slots=[game.players[0],game.players[6]];
 game.nextSupply=[100,100];game.nextLightning=100;game.nextMonster=100;
 for(const [i,p] of slots.entries())Object.assign(p,{x:i?20:3,y:8});
 for(let t=0;t<=4500;t+=8){
  const phase=Math.floor(t/480)%2;
  game.step(.008,{multiplayer:true,players:{0:{dir:phase?3:1},6:{dir:phase?1:3}},bots:[]});
  if(t%32===0&&!(t>=1000&&t<1600)&&!(t>=2400&&t<2700)&&t%160!==0){
   rooms.snapshot(room);
   const m=peers[0].data.at(-1);decodeRoster(m);play.push(m.state,t);latest=m.state.elapsed;
  }
  if(t%16!==0)continue;
  const s=play.sample(t,0);if(!s)continue;
  assert.ok(s.time>=lastTime-1e-8&&s.time<=latest+1e-8);lastTime=s.time;
  const pos=s.positions.get(6);if(lastPos){const dist=Math.hypot(pos.x-lastPos.x,pos.y-lastPos.y);peak=Math.max(peak,dist);assert.ok(dist<=.420001);}
  assert.equal(pos.y,8);lastPos=pos;
 }
 assert.ok(peak>0);assert.ok(latest-lastTime<.25);
});

test('following an 800ms packet outage the render clock catches up smoothly rather than remaining behind for seconds',()=>{
 const p={id:0,team:0,character:0,active:true,hp:700,x:3,y:8,dir:1},play=createSnapshotPlayback();
 let prior=0,lagAt2400;
 for(let ms=0;ms<=2800;ms+=16){
  if(ms%32===0&&!(ms>=1000&&ms<1840))play.push({map:'aqua',state:'running',elapsed:ms/1000,players:[p],shots:[],actions:[]},ms);
  const s=play.sample(ms,0);
  assert.ok(s.time>=prior-1e-8&&s.time<=s.latestState.elapsed+1e-8);
  assert.ok(s.time-prior<=.029);prior=s.time;
  if(ms===2400)lagAt2400=s.latestState.elapsed-s.time;
 }
 assert.ok(lagAt2400<.48,'post-outage lag='+lagAt2400);
});

test('same-tick snapshots can update ammo but do not pretend the host clock advanced',()=>{
 const p={id:0,team:0,character:0,active:true,hp:700,x:3,y:8,dir:1,ammo:1},play=createSnapshotPlayback();
 const f=player=>({map:'aqua',state:'running',elapsed:1,players:[player],shots:[],actions:[]});
 play.push(f(p),0);play.push(f({...p,ammo:0}),150);
 const s=play.sample(160,0);
 assert.equal(s.localPlayer.ammo,0);
 assert.equal(s.latestArrival,0);
 assert.equal(s.time,1);
});
