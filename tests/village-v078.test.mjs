import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,DURATION,flightPoint,supplyCarrierForMap} from '../public/zodiac-engine.mjs';
import {VILLAGE_LAYOUTS,villageSourcePoint,villageOffCourt} from '../public/village-layout.mjs';
import {candySugarSurface} from '../public/village-arenas.mjs';
import {createGameAudio,MAP_MUSIC} from '../public/game-audio.mjs';

test('floor axes follow the original image bounds and all village spawns stay on visible terrain',()=>{
 for(let y=0;y<=16;y++)assert.ok(Math.abs(villageSourcePoint('candy',11,y).y-VILLAGE_LAYOUTS.candy.rowEdges[y])<1e-7);
 for(const map of ['candy','blossom','beach']){
  const leftFar=villageSourcePoint(map,10,0).x-villageSourcePoint(map,9,0).x;
  const leftNear=villageSourcePoint(map,10,16).x-villageSourcePoint(map,9,16).x;
  const g=VILLAGE_LAYOUTS[map];
  assert.ok(leftNear>leftFar);
  for(const [y,index] of [[0,0],[16,1]]){
   assert.equal(villageSourcePoint(map,0,y).x,g.floorLeft[index]);
   assert.equal(villageSourcePoint(map,24,y).x,g.floorRight[index]);
  }
  assert.ok(villageOffCourt(map,0,15));assert.ok(villageOffCourt(map,23,15));
  const game=new ZodiacGame({map,teamSize:6,random:()=>.4});
  assert.equal(game.supplies.length,12);
  for(const p of game.players.filter(p=>p.active))assert.equal(game.isWall(p.x,p.y),false);
  for(const item of game.supplies)assert.equal(game.isWall(item.x,item.y),false);
  game.impact({team:1,owner:6,size:7,charge:true},10,15);
  for(const cell of game.water.values())assert.equal(game.isWall(cell.x,cell.y),false);
 }
});
test('deep candy sugar rises monotonically and fully covers the foremost pink house by 116 seconds',()=>{
 assert.equal(DURATION,116);
 for(const x of [950,1000,1050,1100]){
  const initial=candySugarSurface(x,0),half=candySugarSurface(x,58/DURATION),final=candySugarSurface(x,1);
  assert.equal(initial,289);assert.ok(initial>half&&half>final);assert.ok(final<90);
 }
});
test('village maps use center suppliers instead of separate flying carriers',()=>{
 for(const map of ['beach','blossom','candy']){
  const game=new ZodiacGame({map,random:()=>.4});game.start();game.nextCastleShot=Infinity;
  game.elapsed=9.98;game.step(.025,{multiplayer:true,bots:[],players:{}});
  if(map==='candy')assert.equal(game.flight?.carrier,'candy-forest');else assert.equal(game.flight,null);
 }
 assert.equal(supplyCarrierForMap('glacier'),'santa');
});
test('each map selects its own edited audio; changing maps clears playback and same-map selection does not restart',async()=>{
 const keys=['Audio','AudioContext','webkitAudioContext','document','localStorage'];
 const prior=Object.fromEntries(keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 let element;
 class FakeAudio{
  constructor(src){this.src=src;this.paused=true;this.ended=false;this.currentTime=0;this.plays=0;element=this;}
  play(){this.plays++;this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;}
  load(){this.currentTime=0;this.ended=false;}
 }
 try{
  Object.assign(globalThis,{Audio:FakeAudio,AudioContext:undefined,webkitAudioContext:undefined,document:{hidden:false,addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}}});
  const music=createGameAudio('candy');assert.equal(music.track,MAP_MUSIC.candy);assert.ok(element.src.endsWith(MAP_MUSIC.candy.slice(2)));
  music.sync('running',0);await Promise.resolve();await Promise.resolve();
  const plays=element.plays;element.currentTime=30;music.setMap('candy');assert.equal(element.currentTime,30);
  music.setMap('beach');assert.equal(element.paused,true);assert.equal(element.currentTime,0);assert.ok(element.src.endsWith(MAP_MUSIC.beach.slice(2)));
  music.sync('running',0);assert.equal(element.plays,plays+1);
  music.setMap('blossom');assert.ok(element.src.endsWith(MAP_MUSIC.blossom.slice(2)));
  music.setMap('glacier');assert.ok(element.src.endsWith('christmas-memories.mp3'));assert.equal(element.loop,false);
 }finally{
  for(const k of keys)if(prior[k])Object.defineProperty(globalThis,k,prior[k]);else delete globalThis[k];
 }
});
