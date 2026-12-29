import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,MAX_HP,DURATION} from '../public/zodiac-engine.mjs';
import {rankResults} from '../public/match-results.mjs';
import {Rooms} from '../server/rooms.mjs';
test('damage credits actual enemy HP removed and excludes environment and allies',()=>{
 const g=new ZodiacGame(),a=g.players[0],b=g.players[6];
 assert.equal(g.damage(b,100,0),100);assert.equal(a.damageDealt,100);
 assert.equal(g.damage(b,MAX_HP,0),MAX_HP-100);assert.equal(a.damageDealt,MAX_HP);
 assert.equal(g.damage(b,10,0),0);
 g.damage(a,20,null);g.damage(a,10,0);assert.equal(a.damageDealt,MAX_HP);
});
test('electrified water retains its source for damage credit',()=>{
 const g=new ZodiacGame({random:()=>0});g.start();
 const p=g.players[6];p.x=15;p.y=9;
 g.impact({team:0,owner:0,charge:true,size:2},15,9);
 g.step(.05,{multiplayer:true,players:{},bots:[]});
 assert.ok(g.players[0].damageDealt>0);assert.ok(p.hp<MAX_HP);
});
test('rank all active players, preserve ties, and omit zero damage MVP',()=>{
 const rows=rankResults([{id:0,active:true,name:'A',damageDealt:10},{id:1,active:true,name:'B',damageDealt:10},{id:6,active:true,name:'C',damageDealt:2},{id:7,active:false,damageDealt:99}]);
 assert.deepEqual(rows.map(r=>r.rank),[1,1,3]);assert.equal(rows.filter(r=>r.mvp).length,2);
 assert.equal(rankResults([{id:0,active:true,damageDealt:0}])[0].mvp,false);
});
test('online room returns to lobby after connected members close results',()=>{
 const socket=()=>({readyState:1,bufferedAmount:0,send(){}});
 const rooms=new Rooms(),room=rooms.create(socket(),{name:'A'});
 rooms.join(socket(),{code:room.code,name:'B'});
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],false);
 for(let i=0;i<60;i++)rooms.tick(.05);
 assert.equal(room.game.state,'running');
 room.game.elapsed=DURATION;rooms.tick(.05);assert.equal(room.phase,'ended');
 rooms.resultsClosed(room,room.members[0],room.matchId);assert.equal(room.phase,'ended');
 rooms.resultsClosed(room,room.members[1],room.matchId);assert.equal(room.phase,'lobby');
 assert.equal(room.game,null);assert.ok(room.members.every(m=>!m.ready));
});
