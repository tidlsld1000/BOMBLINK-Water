import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../server/rooms.mjs';
import {ZodiacGame,DURATION,glacierStrength} from '../public/zodiac-engine.mjs';
import {clampVolume} from '../public/game-audio.mjs';
const socket=()=>({readyState:1,bufferedAmount:0,send(){}});
test('host can reserve AI per team, remove it and start with unique characters',()=>{
 const rooms=new Rooms(),room=rooms.create(socket(),{name:'Host',size:3,team:0});
 rooms.join(socket(),{code:room.code,name:'Guest',team:1});
 const [host,guest]=room.members;
 assert.throws(()=>rooms.setAI(room,guest,0,1),/방장/);
 rooms.setAI(room,host,0,2);rooms.setAI(room,host,1,2);
 assert.equal(room.lobbyBots.length,4);
 assert.throws(()=>rooms.join(socket(),{code:room.code,name:'Full',team:0}),/가득/);
 assert.throws(()=>rooms.chooseCharacter(room,host,room.lobbyBots[0].character),/이미/);
 rooms.setAI(room,host,0,1);rooms.setAI(room,host,0,2);
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,host,false);
 assert.equal(room.bots.length,4);
 assert.equal(new Set(room.game.players.filter(p=>p.active).map(p=>p.character)).size,6);
 assert.throws(()=>rooms.setAI(room,host,0,0),/대기실/);
 room.phase='ended';rooms.rematch(room,host,room.matchId);assert.equal(room.lobbyBots.length,4);
});
test('animal drops three distinct items in each territory',()=>{
 for(const map of ['glacier','garden']){
  const g=new ZodiacGame({map,random:()=>.3});g.dropItems({x:11.5,y:9,z:1},3);
  assert.equal(g.items.length,6);
  for(const team of [0,1]){
   const items=g.items.filter(i=>i.team===team);
   assert.equal(items.length,3);
   assert.notEqual(items[0].x+','+items[0].y,items[1].x+','+items[1].y);
  }
 }
});
test('snow and glacier end at the extended match duration',()=>{
 assert.equal(DURATION,116);assert.equal(glacierStrength(DURATION),0);
 const g=new ZodiacGame({random:()=>.5});g.start();g.elapsed=115.95;g.nextCastleShot=Infinity;g.nextMonster=Infinity;g.nextSanta=Infinity;g.step(.05,{multiplayer:true,players:{},bots:[]});
 assert.equal(g.state,'ended');assert.equal(g.reason,'snowfall');assert.equal(g.elapsed,DURATION);
});
test('volume bounds',()=>{
 assert.equal(clampVolume(-1),0);assert.equal(clampVolume(2),1);assert.equal(clampVolume(.4),.4);assert.equal(clampVolume(NaN),1);
});
