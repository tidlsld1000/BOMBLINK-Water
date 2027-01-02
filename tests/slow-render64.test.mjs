import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnapshotPlayback} from '../network-playback.mjs';
const p={id:0,team:0,character:0,active:true,hp:700,x:3,y:8,dir:1,ammo:1};
const state=(elapsed,extra={})=>({map:'sky',state:'running',elapsed,players:[{...p,...extra}],shots:[],actions:[]});
test('one FPS renderer follows confirmed snapshots rather than losing 49 seconds per minute',()=>{
 const play=createSnapshotPlayback();
 let previous=-1;
 for(let second=0;second<=50;second++){
  for(let tick=Math.max(0,second*10-9);tick<=second*10;tick++)play.push(state(tick/10,{ammo:tick%2}),tick*100);
  const frame=play.sample(second*1000,0);
  assert.equal(play.latestElapsed,second);
  assert.ok(frame.time>=previous&&frame.time<=second);
  if(second>=1)assert.ok(second-frame.time<=.75);
  assert.equal(frame.localPlayer.ammo,0);
  previous=frame.time;
 }
});
test('render stall with no recent authoritative update never advances or fabricates a state',()=>{
 const play=createSnapshotPlayback();
 play.push(state(1),0);play.sample(0,0);
 const frame=play.sample(5000,0);
 assert.equal(frame.time,1);assert.equal(play.latestElapsed,1);
 assert.equal(frame.localPlayer.hp,700);
});
test('render stall rebase uses only latest confirmed player state and coordinates',()=>{
 const play=createSnapshotPlayback();
 play.push(state(0),0);play.sample(0,0);
 play.push(state(1,{x:4,y:9,hp:500,ammo:0}),1000);
 const frame=play.sample(1000,0);
 assert.equal(frame.time,1);assert.equal(frame.state.elapsed,1);assert.equal(frame.localPlayer.hp,500);
 assert.equal(frame.localPlayer.ammo,0);assert.equal(frame.positions.get(0).x,4);assert.equal(frame.positions.get(0).y,9);
});
test('normal FPS packet loss does not trigger render rebase or skip the smooth clock',()=>{
 const play=createSnapshotPlayback();let prev=0;
 for(let ms=0;ms<=2000;ms+=16){
  if(ms%32===0&&!(ms>=200&&ms<1200))play.push(state(ms/1000),ms);
  const frame=play.sample(ms,0);
  assert.ok(frame.time-prev<=.029);assert.ok(frame.time>=prev);prev=frame.time;
 }
});
test('authoritative HUD time available independently of delayed playback and clears between rounds',()=>{
 const play=createSnapshotPlayback();
 play.push(state(0),0);play.sample(0);
 play.push(state(.4),400);
 assert.equal(play.latestElapsed,.4);
 assert.ok(play.sample(410).time<.4);
 play.clear();assert.equal(play.latestElapsed,null);
 play.push(state(0),1000);assert.equal(play.latestElapsed,0);
});
