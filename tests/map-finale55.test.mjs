import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,ARENA_MAPS,MAP_DURATIONS} from '../zodiac-engine.mjs';
import {accumulationProgress,finaleDuration,RESORT_END,FINALE_SECONDS} from '../effect-timing.mjs';
import {centerPhase,centerTiming,hasCenterSupplier} from '../center-suppliers.mjs';
import {itemReady} from '../pickup-lifetime.mjs';
import {planetRadius,whalePose} from '../arena-worlds.mjs';
import {dragonFlight} from '../realms.mjs';
import {stormPhase} from '../resort-finale.mjs';

const human={multiplayer:true,players:{},bots:[]};
function stableRng(){let seed=123456;return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
const snap=g=>JSON.stringify({elapsed:g.elapsed,winner:g.winner,reason:g.reason,players:g.players,items:g.items,water:[...g.water],monster:g.monster,flight:g.flight,shots:g.shots});
for(const map of ARENA_MAPS)test(map+' — timed full match, center supplier cycle and frozen results',()=>{
 const g=new ZodiacGame({map,random:stableRng()});g.start();
 let last=0;const kinds=new Set();let drops=0;
 const seen=new Set();
 while(g.state==='running'){
  g.step(.25,human);
  const progress=accumulationProgress(map,g.elapsed,g.duration);
  assert.ok(progress>=last&&progress<=1);last=progress;
  if(g.monster){kinds.add(g.monster.kind);
   if(hasCenterSupplier(map)&&g.state==='running'){
    const phase=centerPhase(map,g.elapsed-g.monster.start);
    assert.ok(phase);
   }}
  for(const item of g.items){
   if(seen.has(item))continue;seen.add(item);drops++;
   if(map==='sky'&&item.from?.carrier==='radiance'){
    assert.ok(Math.abs(item.landAt-item.at-1)<1e-8);
    assert.equal(itemReady(item,item.landAt-.01),false);
    assert.equal(itemReady(item,item.landAt),true);
   }
   if(map==='volcano'&&item.from?.carrier==='meteor')assert.ok(Math.abs(item.landAt-item.at-1.65)<1e-8);
  }
  assert.ok(g.elapsed<=g.duration);
 }
 assert.equal(g.elapsed,MAP_DURATIONS[map]);assert.equal(g.reason,'snowfall');assert.equal(last,1);
 assert.ok(kinds.size>=4);assert.ok(drops>0);
 const final=snap(g);for(let i=0;i<20;i++)g.step(.25,human);assert.equal(snap(g),final);
 g.reset();assert.equal(accumulationProgress(map,g.elapsed,g.duration),0);assert.equal(g.state,'ready');
});
for(const map of ARENA_MAPS)test(map+' — solo end of time and early elimination preserve clock and scores',()=>{
 const g=new ZodiacGame({map,random:stableRng()});g.start();g.elapsed=g.duration-.025;g.step(.025);
 assert.equal(g.state,'ended');assert.equal(g.elapsed,g.duration);assert.equal(accumulationProgress(map,g.elapsed,g.duration),1);
 const frozen=snap(g);g.step(.25,{dir:1,throw:true});assert.equal(snap(g),frozen);
 g.reset();g.start();g.elapsed=10;for(const p of g.players)if(p.team===1)p.hp=0;
 g.step(.025);assert.equal(g.state,'ended');assert.equal(g.reason,'elimination');
 assert.ok(accumulationProgress(map,g.elapsed,g.duration)<1);
 assert.equal(finaleDuration(map,g.elapsed,g.duration),map==='beach'?RESORT_END:map==='space'?1.65:0);
});
test('sky veil begins after twenty seconds, not at kickoff',()=>{
 for(const t of [0,10,20])assert.equal(accumulationProgress('sky',t,50),0);
 assert.equal(accumulationProgress('sky',35,50),.5);assert.equal(accumulationProgress('sky',50,50),1);
});
test('resort finale timing: front transfer .8 s, bolt 3 s, shock last 2 s',()=>{
 assert.equal(finaleDuration('beach',80,80),3.8);
 assert.equal(stormPhase(.25,.799).bolt,false);assert.equal(stormPhase(.25,.8).bolt,true);
 assert.equal(stormPhase(.25,1.799).shock,false);assert.equal(stormPhase(.25,1.8).shock,true);
 assert.equal(stormPhase(1,3.799).shock,true);assert.equal(stormPhase(1,3.8).shock,false);
});
test('space explosion radius and duration follow final elapsed time; volcano requires timed completion',()=>{
 assert.ok(planetRadius(accumulationProgress('space',20,70))<planetRadius(1));
 assert.equal(finaleDuration('space',20,70),1.65);
 assert.equal(finaleDuration('volcano',30,60),0);
 assert.equal(finaleDuration('volcano',60,60),FINALE_SECONDS);
 assert.equal(finaleDuration('volcano',60,60,true),.45);
});
test('all eight themed supply characters have valid entry, hold and exit boundaries',()=>{
 for(const map of ARENA_MAPS.filter(hasCenterSupplier)){
  const {entry,hold,exit}=centerTiming(map);
  assert.equal(centerPhase(map,-.01),null);
  assert.equal(centerPhase(map,0).phase,entry?'enter':'hold');
  assert.equal(centerPhase(map,entry+hold/2).phase,'hold');
  assert.equal(centerPhase(map,entry+hold+exit/2).phase,'exit');
  assert.equal(centerPhase(map,entry+hold+exit),null);
 }
});
test('whale reverses outside screen and dragon glides repeatedly without horizontal jumps',()=>{
 for(const t of [26,52,78]){
  const a=whalePose(t-.001),b=whalePose(t);
  assert.equal(a.dir,-b.dir);assert.ok(Math.abs(a.x-b.x)<1);assert.ok(b.x<0||b.x>1672);
 }
 for(const t of [10,20,30,40,50,60]){
  const a=dragonFlight(t-.001),b=dragonFlight(t);
  assert.equal(a.dir,-b.dir);assert.ok(Math.abs(a.track-b.track)<1);
 }
});
