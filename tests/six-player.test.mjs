import test from 'node:test';
import assert from 'node:assert/strict';
import {benchmark} from '../six-bench.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {ZodiacGame} from '../zodiac-engine.mjs';
import {decodeRoster} from '../roster-wire.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
import {shotPresentation} from '../guardian-rig.mjs';

function match(){
 const game=new ZodiacGame({teamSize:6,map:'aqua',random:()=>.34});
 game.start();
 const members=game.players.map(({id})=>{
  const inbox=[];
  return {id,inbox,ws:{fastPlay:id!==11,readyState:1,bufferedAmount:0,send(raw){inbox.push(JSON.parse(raw))}}};
 });
 const room={code:'round',phase:'playing',game,members,spectators:[],matchId:'a'};
 const rooms=new Rooms();rooms.rooms.set(room.code,room);
 return {rooms,room,game,members};
}
test('independent 6v6 frames reproduce legacy data including water, ownership and optional fields',()=>{
 const {game,members,rooms,room}=match();
 for(let i=0;i<384;i++)game.water.set(i,{x:i%24,y:Math.floor(i/24),expires:13.45,electric:i%2===0,electricUntil:.3,electricOwner:i%3?0:undefined});
 game.players[4].charged=true;game.players[8].displayName='유저';
 game.players[3].doubleUntil=12;game.players[9].abilityReadyAt=4.15;
 game.move(0,1);rooms.snapshot(room);
 const compact=members[0].inbox.pop(),original=members[11].inbox.pop();
 assert.ok(JSON.stringify(compact).length<JSON.stringify(original).length);
 decodeRoster(compact);assert.deepEqual(compact,original);
});
test('only accepted throws notify the shooter, and busy links still get full state',()=>{
 const {game,members,rooms,room}=match(),m=members[0];
 const fire=()=>rooms.input(room,m,{type:'throw',power:.6,probe:42});
 fire();assert.equal(m.inbox.length,0);
 game.players[0].ammo=1;fire();fire();
 assert.equal(m.inbox.length,1);assert.equal(m.inbox[0].shot.probe,42);
 assert.equal(m.inbox[0].ammo,0);assert.ok(members.slice(1).every(m=>!m.inbox.length));
 game.players[1].ammo=1;members[1].ws.bufferedAmount=80000;
 rooms.input(room,members[1],{type:'throw',power:1});
 assert.equal(members[1].inbox.length,0);
 rooms.snapshot(room);assert.equal(members[1].inbox[0].state.shots.length,2);
});
test('approved balloon starts before the next frame, never reverses or duplicates, then clears',()=>{
 const {game,members,rooms,room}=match(),m=members[0],play=createSnapshotPlayback();
 const frame=t=>{
  rooms.snapshot(room);const msg=m.inbox.pop();decodeRoster(msg);play.push(msg.state,t);
 };
 game.players[0].ammo=1;frame(0);
 const advance=()=>game.step(.016,{multiplayer:true,players:{},bots:[]});
 advance();rooms.input(room,m,{type:'throw',power:1});
 const approval=m.inbox.pop();
 play.pushLaunch(approval,1,16);assert.equal(play.sample(16,0).shots.length,0);
 play.pushLaunch(approval,0,16);play.pushLaunch(approval,0,16);
 let prev=-1,ended=false;
 for(let t=16;t<2000;t+=16){
  if(t%96===0)frame(t);
  const s=play.sample(t,0);
  if(t===16){assert.equal(s.localPlayer.ammo,0);assert.equal(s.shots.length,1)}
  if(!s.shots.length){ended=true;advance();continue}
  assert.ok(!ended);assert.equal(s.shots.length,1);
  const shot=s.shots[0],pos=shotPresentation(shot,shot.renderAge??(s.time-s.state.elapsed));
  assert.ok(pos.progress>=prev-1e-6);prev=pos.progress;
  advance();
 }
 assert.ok(ended);play.clear();assert.equal(play.sample(2050,0),null);
});
for(const slow of [true,false])test('6v6 moving volley, '+(slow?96:32)+'ms snapshots',()=>{
 const stats=benchmark(slow);
 assert.equal(stats.shots,11);
 assert.ok(stats.meanMs<110&&stats.maxMs<140);
 assert.ok(stats.checks>7000&&stats.stalls/stats.checks<.005);
});
