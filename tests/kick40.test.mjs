import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame} from '../zodiac-engine.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
import {benchmark} from '../six-bench.mjs';
import {impactKey} from '../render-budget.mjs';
import {shotPresentation} from '../guardian-rig.mjs';

function setup(){
 const game=new ZodiacGame({map:'aqua',teamSize:1,random:()=>.3});
 game.start();
 const p=game.players[0];Object.assign(p,{x:8,y:8,ammo:1,charged:true});
 const target=game.throwTargets(0)[0];
 Object.assign(game.players[6],{x:target.x,y:target.y});
 const play=createSnapshotPlayback();
 const frame=t=>play.push(structuredClone({map:game.map,state:game.state,elapsed:game.elapsed,
  players:game.players,shots:game.shots,actions:game.actions,events:game.events}),t);
 frame(0);play.sample(0,0);
 const kick=()=>play.previewKick(p,game.throwTargets(0),0,undefined,1,{x:8,y:8});
 return {game,p,play,kick,frame};
}
test('unconfirmed kick stays at the toe, cannot deal damage or use ammo, expires on timeout',()=>{
 const {game,p,play,kick}=setup();kick();kick();
 for(const t of [16,64,128,210]){
  const s=play.sample(t,0);
  assert.equal(s.shots.length,1);
  assert.ok(s.shots[0].preview&&s.shots[0].renderAge<.0325);
  assert.equal(s.localPlayer.ammo,1);assert.equal(s.state.events.length,0);
 }
 assert.equal(play.sample(222,0).shots.length,0);
 assert.equal(p.ammo,1);assert.equal(game.water.size,0);
 kick();play.cancelKick();assert.equal(play.sample(224,0).shots.length,0);
});
for(const ack of [true,false])test('charged impact shares a frame with damage, private confirmation '+ack,()=>{
 const {game,play,kick,frame}=setup();kick();
 const advance=()=>game.step(.016,{multiplayer:true,players:{},bots:[]});
 const hp=game.players[6].hp;
 let last=0,hit=false;
 for(let t=16;t<=1100;t+=16){
  advance();
  if(t===32)assert.ok(game.throwBall(0,0));
  if(t===64&&ack){
   const shot=structuredClone(game.shots[0]);
   shot.clock=0;
   const m={map:'aqua',elapsed:.032,shot,ammo:0,throwCd:.8,charged:false};
   play.pushLaunch(m,0,t);play.pushLaunch(m,0,t);
  }
  if(t%96===0)frame(t);
  const s=play.sample(t,0),impact=s.state.events.some(e=>e.type==='shock');
  assert.equal(impact,s.state.players[6].hp<hp);
  assert.equal(s.shots.length,impact?0:1);
  if(impact){hit=true;continue}
  const shot=s.shots[0];
  const {progress}=shotPresentation(shot,shot.renderAge??s.time-s.state.elapsed);
  assert.ok(progress>=last-1e-6);last=progress;
 }
 assert.ok(hit);
});
test('wet tile cache refreshes on every new impact, independent of electric flag',()=>{
 const hit={type:'shock',x:13,y:5,at:1};
 assert.notEqual(impactKey([hit]),impactKey([{...hit,at:1.008}]));
 assert.notEqual(impactKey([hit]),impactKey([hit,hit]));
 assert.equal(impactKey([]),impactKey([{type:'throw'}]));
});
for(const [relay,loss] of [[false,false],[true,false],[true,true]])test('6v6 preview, relay='+relay+' loss='+loss,()=>{
 const r=benchmark(relay,loss,true);
 assert.equal(r.visible,11);assert.equal(r.shots,11);assert.equal(r.remoteShots,121);
 assert.ok(r.firstMs<25&&r.meanMs>r.firstMs);
 assert.ok(r.kBps<=(relay?75:220));
});
