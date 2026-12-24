import test from 'node:test';
import assert from 'node:assert/strict';
import {centerTiming,centerPhase} from '../public/center-suppliers.mjs';
import {villageAccumulationSurface as surface} from '../public/village-accumulation.mjs';
import {ZodiacGame,DURATION} from '../public/zodiac-engine.mjs';
test('themed suppliers enter, deliver real items, and exit in one second',()=>{
 for(const map of ['beach','candy','blossom']){
  const {entry,hold,exit}=centerTiming(map);assert.equal(exit,1);
  if(map==='blossom')assert.equal(entry,4);
  assert.equal(centerPhase(map,entry).phase,'hold');
  assert.equal(centerPhase(map,entry+hold+.5).visible,.5);
  assert.equal(centerPhase(map,entry+hold+1),null);
  const g=new ZodiacGame({map,random:()=>.4});g.start();g.nextCastleShot=Infinity;
  g.elapsed=g.nextMonster-.01;g.step(.02,{multiplayer:true,bots:[],players:{}});
  g.elapsed=g.monster.start+entry+.01;g.step(.02,{multiplayer:true,bots:[],players:{}});
  assert.equal(g.items.length,6);assert.equal(g.monster.dropped,true);
 }
});
test('water and petals rise through the background by match end',()=>{
 for(const [map,x] of [['beach',1000],['blossom',820]]){
  assert.equal(surface(map,x,0),289);
  assert.ok(surface(map,x,.5)>surface(map,x,1));
  assert.ok(surface(map,x,1)<50);
 }
 assert.equal(DURATION,116);
});
