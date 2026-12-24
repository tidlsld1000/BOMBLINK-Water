import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,durationForMap} from '../public/zodiac-engine.mjs';
import {readFile} from 'node:fs/promises';
import {MAP_MUSIC} from '../public/game-audio.mjs';
test('each map ends at its own duration',()=>{
 for(const [map,seconds] of Object.entries({glacier:116,blossom:70,candy:50,beach:80})){
  const g=new ZodiacGame({map,random:()=>.4});g.start();g.nextCastleShot=Infinity;g.nextMonster=Infinity;
  assert.equal(durationForMap(map),seconds);
  g.elapsed=seconds-.01;g.step(.02,{multiplayer:true,bots:[],players:{}});
  assert.equal(g.state,'ended');assert.equal(g.elapsed,seconds);
 }
});
test('themed music uses distinct edited assets',async()=>{
 for(const map of ['blossom','candy','beach']){
  assert.match(MAP_MUSIC[map],/v082\.mp3$/);
  const b=await readFile(new URL('../public/'+MAP_MUSIC[map].slice(2),import.meta.url));assert.ok(b.length>10000);
 }
});
