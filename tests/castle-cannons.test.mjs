import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,castleTarget,CASTLE_FLIGHT,CASTLE_DAMAGE,CASTLE_SIZE} from '../public/zodiac-engine.mjs';
import {danceMotion} from '../public/arena-motion-v057.mjs';
test('targets are 6x6 and remain inside opposing territory',()=>{
 for(const team of [0,1])for(const n of [0,.2,.5,.99,1]){
  const t=castleTarget(team,()=>n);
  assert.equal(t.size,6);assert.ok(t.y>=0&&t.y+6<=16);
  assert.ok(team===0?t.x>=13&&t.x+6<=22:t.x>=2&&t.x+6<=11);
 }
});
test('both castles fire at 20 seconds and damage only opponents on landing',()=>{
 const g=new ZodiacGame({random:()=>0,teamSize:2});g.start();g.elapsed=19.99;
 const control={multiplayer:true,players:{},bots:[]};
 g.step(.02,control);assert.equal(g.castleShots.length,2);
 const shot=g.castleShots[0],p=g.players[6],other=g.players[7];
 p.x=shot.target.x;p.y=shot.target.y;other.x=21;other.y=15;g.players[0].x=8;g.players[0].y=15;
 assert.equal(p.hp,700);for(let i=0;i<14;i++)g.step(.1,control);assert.equal(p.hp,700);
 for(let i=0;i<2;i++)g.step(.1,control);assert.equal(p.hp,700-CASTLE_DAMAGE);assert.equal(other.hp,700);
 assert.equal(g.players[0].hp,700);assert.equal(g.castleShots[0].landed,true);
 g.elapsed=39.99;g.step(.02,control);assert.equal(g.castleShots.length,2);
});
test('all central monsters use zero-two dance for two seconds',()=>{
 const g=new ZodiacGame({random:()=>0});g.start();g.elapsed=14.99;g.step(.02);
 assert.equal(g.monster.dance,'zero-two');
 for(const kind of [0,1,2,3,4,5,6,7,8]){
  assert.equal(danceMotion(1.99,'zero-two').active,false);
  assert.equal(danceMotion(2.3,'zero-two').active,true);
  assert.equal(danceMotion(3.6,'zero-two',true).active,true);
  assert.equal(danceMotion(4,'zero-two').active,false);
 }
});
