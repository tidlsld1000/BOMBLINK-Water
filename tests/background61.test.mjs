import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceHostClock,HOST_MAX_CATCHUP_SECONDS} from '../cloud-socket.mjs';
import {heartbeatAction,createRttTracker} from '../connection-health.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {ARENA_MAPS} from '../zodiac-engine.mjs';

function fixture(map='sky',size=6,fill=true){
 const ws=()=>({readyState:1,bufferedAmount:0,send(){}});
 const rooms=new Rooms(),room=rooms.create(ws(),{name:'host',size,map});
 rooms.add(room,ws(),{name:'guest',team:1});
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],fill);
 return {rooms,room};
}
test('ordinary 8ms and one-second throttled callbacks keep elapsed time; no step exceeds .25s',()=>{
 const steps=[];const rooms={tick(dt,{catchUp=false}={}){steps.push({dt,catchUp});return steps.length===2;}};
 assert.equal(advanceHostClock(rooms,.008),false);
 assert.equal(advanceHostClock(rooms,1),true);
 assert.equal(steps.length,5);
 assert.ok(Math.abs(steps.reduce((s,x)=>s+x.dt,0)-1.008)<1e-9);
 assert.deepEqual(steps.map(x=>x.catchUp),[false,true,true,true,false]);
 assert.ok(steps.every(x=>x.dt>0&&x.dt<=.25));
});
test('long suspension bounded, invalid clocks ignored, pickup flag never discarded',()=>{
 let calls=0,total=0;const rooms={tick(dt){total+=dt;return ++calls===1;}};
 for(const dt of [0,-1,NaN,Infinity])assert.equal(advanceHostClock(rooms,dt),false);
 assert.equal(calls,0);
 assert.equal(advanceHostClock(rooms,60),true);
 assert.equal(total,HOST_MAX_CATCHUP_SECONDS);assert.equal(calls,8);
});
test('recent input only affects latest quarter-second; no retroactive human movement',()=>{
 const {rooms,room}=fixture('sky',1,false);const g=room.game;
 g.state='running';g.countdown=0;
 const m=room.members[0],p=g.players[m.id],moves=[];
 g.move=(id,dir)=>{if(id===m.id)moves.push({at:g.elapsed,dir});return true;};
 rooms.input(room,m,{type:'input',dir:1,matchId:room.matchId});
 advanceHostClock(rooms,1);
 assert.ok(moves.length>0);assert.ok(moves.every(x=>x.at>=.75&&x.dir===1));
 assert.ok(p.hp>0);assert.ok(Math.abs(g.elapsed-1)<1e-8);
});
test('one-second timer throttling: all nine 6v6 maps complete with authoritative result',()=>{
 for(const map of ARENA_MAPS){
  const {rooms,room}=fixture(map);const g=room.game;
  g.state='running';g.countdown=0;
  let ticks=0;
  while(ticks<g.duration+1&&room.phase==='playing'){
   ticks++;advanceHostClock(rooms,1);
   if(room.phase==='playing')assert.ok(Math.abs(g.elapsed-ticks)<1e-7,map);
  }
  assert.equal(room.phase,'ended',map);
  if(g.reason==='snowfall')assert.equal(g.elapsed,g.duration,map);
  else {assert.equal(g.reason,'elimination',map);assert.ok(g.elapsed<=ticks&&g.elapsed>ticks-1-1e-7,map);}

  assert.equal(g.players.filter(p=>p.active).length,12);
 }
});
test('background heartbeat pings, foreground stale reconnects, closed socket stays idle',()=>{
 const base={open:true,hidden:false,lastPong:0,now:20000,playingGuest:true,frameAge:15000};
 assert.equal(heartbeatAction(base),'reconnect');assert.equal(heartbeatAction({...base,hidden:true}),'ping');
 assert.equal(heartbeatAction({...base,open:false,hidden:true}),'idle');
 assert.equal(heartbeatAction({...base,now:1000,frameAge:1000}),'ping');
 assert.equal(heartbeatAction({...base,now:1000,frameAge:10000}),'reconnect');
 assert.equal(heartbeatAction({...base,playingGuest:false,now:1000}),'ping');
});

test('background keepalive replies do not inflate foreground RTT metrics',()=>{
 const r=createRttTracker();
 assert.deepEqual(r.accept(r.start(0,{measure:false}),900),{heartbeatOnly:true});
 assert.deepEqual(r.accept(r.start(1000),1800,{measure:false}),{heartbeatOnly:true});
 const sample=r.accept(r.start(2000),2080);
 assert.deepEqual(sample,{latest:80,p50:80,p95:80,count:1});
});
test('throttled countdown still begins at the correct game time',()=>{
 const {rooms,room}=fixture('sky',1,false),g=room.game;
 const countdown=g.countdown;
 for(let i=0;i<Math.ceil(countdown)+1;i++)advanceHostClock(rooms,1);
 assert.equal(g.state,'running');
 assert.ok(Math.abs(g.elapsed-(Math.ceil(countdown)+1-countdown))<1e-8);
});
