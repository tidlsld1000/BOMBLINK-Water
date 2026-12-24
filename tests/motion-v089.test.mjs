import {packMotionTrail,unpackMotionTrail} from '../public/motion-trail.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,ARENA_MAPS,DIRECTIONS,WIDTH,wall} from '../public/zodiac-engine.mjs';
import {createSnapshotPlayback} from '../public/network-playback.mjs';
import {createConfirmedPath,MAX_PRESENTED_STEP} from '../public/local-motion.mjs';
import {Rooms} from '../server/rooms.mjs';
const snapshot=g=>({state:g.state,map:g.map,elapsed:g.elapsed,players:g.players.map(p=>({...structuredClone(p),motionTrail:packMotionTrail(p.motionTrail,g.elapsed)}))});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} vs ${b}`);
function opening(map){
 for(let y=2;y<12;y++)for(let x=2;x<8;x++)if(!wall(x,y,0,map)&&!wall(x+1,y,0,map)&&!wall(x+1,y+1,0,map)&&!wall(x+2,y+1,0,map))return {x,y};
 throw Error(map);
}
for(const map of ARENA_MAPS){
 test(`${map}: 114 ms RTT, jitter, 350 ms packet burst and slow frames — all 12 actors remain smooth`,()=>{
  const g=new ZodiacGame({teamSize:6,map});g.setMap(map);g.setTeamSize(6);g.start();g.state='running';
  const playback=createSnapshotPlayback(),messages=[{at:57,state:snapshot(g)}],lastEngine=g.players.map(p=>({x:p.x,y:p.y}));
  let lastArrival=57;
  for(let i=1;i<=320;i++){
   const inputs={};
   for(const p of g.players){
    // Both reversals and axis changes, with speed items active.
    if(i>70&&i<180)p.speedUntil=12;
    const dirs=[Math.floor(i/10+p.id)%4,2,1,0,3];
    inputs[p.id]={dir:i<280?dirs.find(d=>!wall(p.x+DIRECTIONS[d][0],p.y+DIRECTIONS[d][1],g.elapsed,map)):null};
   }
   g.step(.025,{multiplayer:true,players:inputs,bots:[]});
   if(i%2)continue;
   // TCP/WebSocket messages remain ordered, but a delayed burst may
   // arrive together. Some periodic snapshots may be omitted at the server.
   if(i>=90&&i<=104&&i!==104)continue;
   const burst=i>=170&&i<=184?184*25-i*25:0;
   const at=Math.max(lastArrival,i*25+57+burst+[0,24,5,46,9,14][i%6]);
   lastArrival=at;messages.push({at,state:snapshot(g)});
  }
  for(let n=0;n<g.players.length;n++)lastEngine[n]={x:g.players[n].x,y:g.players[n].y};
  let index=0,last=null,clock=-1,frames=0,moving=0,maxTravel=0;
  for(let now=0;now<13500;now+=frames%37===0?95:1000/60,frames++){
   while(index<messages.length&&messages[index].at<=now){playback.push(messages[index].state,messages[index].at);index++;}
   const s=playback.sample(now,0);if(!s)continue;
   assert.ok(s.time>=clock-1e-8);clock=s.time;
   for(const [id,p] of s.positions){
    assert.ok(!wall(Math.round(p.x),Math.round(p.y),s.time,map),map+':'+JSON.stringify(p));
    if(last){
     const q=last.positions.get(id),travel=Math.hypot(p.x-q.x,p.y-q.y);
     maxTravel=Math.max(maxTravel,travel);
     assert.ok(travel<=MAX_PRESENTED_STEP+1e-5,`${map} id ${id}: ${travel}`);
     if(travel>.001)moving++;
    }
   }
   last=s;
  }
  assert.ok(moving>2000);
  for(const [id,p] of last.positions){near(p.x,lastEngine[id].x);near(p.y,lastEngine[id].y);}
  assert.ok(maxTravel<=MAX_PRESENTED_STEP+1e-5);
 });
}
test('late snapshots retain every confirmed corner in the movement trail, even when current motion is two cells ahead',()=>{
 const map='candy',{x,y}=opening(map),p={id:0,character:0,hp:700,x,y,dir:1};
 const path=createConfirmedPath(p,1,map);
 const q={...p,x:x+2,y:y+1,motion:{x0:x+1,y0:y+1,x1:x+2,y1:y+1,at:1.24,duration:.11},motionTrail:[
  [1000,110,y*WIDTH+x+1,1],[1120,110,(y+1)*WIDTH+x+1,2],[1240,110,(y+1)*WIDTH+x+2,1]]};
 path.push(q,1.34);let prev={x,y},visited1=false,visited2=false;
 for(let i=0;i<45;i++){
  const pos=path.sample(path.horizon,1/60);
  assert.ok(Math.hypot(pos.x-prev.x,pos.y-prev.y)<=MAX_PRESENTED_STEP+1e-6);
  if(pos.y>y+.001&&pos.x<x+1.001){near(pos.x,x+1);visited1=true;}
  if(pos.x>x+1.001){near(pos.y,y+1);visited2=true;}
  prev=pos;
 }
 assert.ok(visited1&&visited2);near(prev.x,x+2);near(prev.y,y+1);
});
test('a history gap longer than retention is repaired gradually along legal tiles',()=>{
 const map='beach',{x,y}=opening(map),p={id:0,hp:700,character:0,x,y,dir:1};
 const path=createConfirmedPath(p,0,map);
 const q={...p,x:x+2,y:y+1,motion:{x0:x+1,y0:y+1,x1:x+2,y1:y+1,at:3,duration:.11}};
 path.push(q,3.1);
 let prev={x,y};
 for(let i=0;i<100;i++){
  const pos=path.sample(path.horizon,1/60);
  assert.ok(!wall(Math.round(pos.x),Math.round(pos.y),3.1,map));
  assert.ok(Math.hypot(pos.x-prev.x,pos.y-prev.y)<=MAX_PRESENTED_STEP+1e-6);
  prev=pos;
 }
 near(prev.x,q.x);near(prev.y,q.y);
});
test('server snapshots include compact recent motion trails but omit expired trails',()=>{
 const ws={readyState:1,bufferedAmount:0,out:[],send(s){this.out.push(JSON.parse(s));}};
 const rooms=new Rooms(),room=rooms.create(ws,{name:'host',size:1,team:0});
 rooms.ready(room,room.members[0],true);rooms.start(room,room.members[0],true);
 const g=room.game;g.state='running';g.elapsed=1;
 const p=g.players[0],dir=[0,1,2,3].find(d=>!wall(p.x+DIRECTIONS[d][0],p.y+DIRECTIONS[d][1],g.elapsed,g.map));
 assert.equal(g.move(p.id,dir),true);
 rooms.snapshot(room);
 let state=ws.out.at(-1).state;
 assert.equal(typeof state.players[0].motionTrail,'string');
 assert.deepEqual(unpackMotionTrail(state.players[0].motionTrail,state.elapsed),p.motionTrail);
 g.elapsed=3;
 rooms.snapshot(room);state=ws.out.at(-1).state;
 assert.equal(state.players[0].motionTrail,undefined);
});

test('with 114ms RTT, local accepted motion uses a small acknowledgement before the next world snapshot',()=>{
 const ws={readyState:1,bufferedAmount:0,out:[],send(s){this.out.push(JSON.parse(s));}};
 const rooms=new Rooms(),room=rooms.create(ws,{name:'host',size:1,team:0});
 const member=room.members[0];rooms.ready(room,member,true);rooms.start(room,member,true);
 const g=room.game;g.state='running';g.elapsed=1;
 rooms.snapshot(room);
 const initial=ws.out.at(-1).state,p=initial.players[member.id],init={x:p.x,y:p.y};
 const dir=[0,1,2,3].find(d=>!wall(p.x+DIRECTIONS[d][0],p.y+DIRECTIONS[d][1],g.elapsed,g.map));
 const playback=createSnapshotPlayback();playback.push(initial,57);
 // The input travels 57ms to the server and is processed at the next tick.
 rooms.input(room,member,{type:'input',dir});
 const before=ws.out.length;rooms.tick(.025);
 const ack=ws.out.slice(before).find(m=>m.type==='motion');
 assert.ok(ack);assert.equal(ack.player.id,member.id);
 const wait=playback.sample(115,member.id).positions.get(member.id);
 near(wait.x,init.x);near(wait.y,init.y);
 // The accepted motion arrives on the return leg, without a full state.
 playback.pushLocalMotion(ack,member.id);
 const first=playback.sample(132,member.id).positions.get(member.id);
 assert.ok(Math.hypot(first.x-init.x,first.y-init.y)>.01);
 assert.ok(Math.hypot(first.x-init.x,first.y-init.y)<=MAX_PRESENTED_STEP);
 rooms.snapshot(room);
 playback.push(ws.out.at(-1).state,157);
 const second=playback.sample(165,member.id).positions.get(member.id);
 assert.ok(Math.hypot(second.x-first.x,second.y-first.y)<=MAX_PRESENTED_STEP+1e-6);
 for(let now=180;now<500;now+=16)playback.sample(now,member.id);
 const last=playback.sample(500,member.id).positions.get(member.id);
 near(last.x,ack.player.x);near(last.y,ack.player.y);
});

test('compact motion history preserves exact timestamps, directions and destinations with low packet overhead',()=>{
 const records=Array.from({length:16},(_,i)=>[8500+i*95,95,i*23,i%4]);
 const encoded=packMotionTrail(records,10);
 assert.deepEqual(unpackMotionTrail(encoded,10),records);
 assert.ok(encoded.length<JSON.stringify(records).length*.4);
 assert.equal(packMotionTrail(records,12),'');
});
