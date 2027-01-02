import {APP_VERSION} from '../version.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ARENA_MAPS,ZodiacGame,visualPosition} from '../zodiac-engine.mjs';
import {joystickVector} from '../mobile-joystick.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {session} from '../cloud-session.mjs';

const drop=(x,y,team=0)=>({x,y,team,at:0,landAt:0,expires:5});
function round(map='glacier',teamSize=1){
 const game=new ZodiacGame({map,teamSize,random:()=>.4});
 game.start();
 const p=game.players[0];
 Object.assign(p,{x:5,y:8});
 game.supplies=[];
 return {game,p};
}

for(const map of ARENA_MAPS){
 test(map+' • joystick picks up during the stride and can kick immediately',()=>{
  const {game,p}=round(map);
  game.supplies=[drop(6,8)];
  const dir=joystickVector(44,0).direction;
  game.step(.008,{dir});
  assert.equal(p.x,6);assert.equal(p.ammo,0); // grid reservation alone does nothing
  assert.equal(visualPosition(p,game.elapsed).x,5);
  for(let i=0;i<8&&!p.ammo;i++)game.step(.008,{dir});
  assert.ok(p.ammo&&p.moveCd>0);assert.ok(visualPosition(p,game.elapsed).x<6);
  assert.equal(game.supplies.length,0);
  assert.deepEqual([p.balloonPickup.x,p.balloonPickup.y],[6,8]);
  assert.equal(game.throwBall(0,.5),true);assert.equal(p.ammo,0);
  assert.equal(game.shots[0].lightningOnly,false);
 });
 test(map+' • a glancing pass one row below the balloon works even in 6 vs 6',()=>{
  const {game,p}=round(map,6);
  game.supplies=[drop(6,7),drop(8,8)];
  assert.ok(game.move(0,1));game.collect(p);assert.equal(p.ammo,0);
  game.step(.064,{multiplayer:true,players:{},bots:[]});
  assert.equal(p.y,8);assert.equal(p.ammo,1);assert.ok(p.moveCd>0);
  assert.deepEqual([p.balloonPickup.x,p.balloonPickup.y],[6,7]);
  assert.deepEqual(game.supplies,[drop(8,8)]);
  assert.equal(game.events.filter(e=>e.type==='supply').length,1);
 });
 test(map+' • host and guest both receive a single confirmed pickup before arrival',()=>{
  const rooms=new Rooms();
  function client(owner){
   const inbox=[],ws={readyState:1,bufferedAmount:0,send:raw=>inbox.push(JSON.parse(raw))};
   const link=session(rooms,ws,owner);
   return {inbox,link,send:(type,extra={})=>link.receive(JSON.stringify({type,version:APP_VERSION,...extra}))};
  }
  const a=client(true),b=client(false);
  a.send('create',{map,name:'Blue',size:1,team:0});
  const room=a.link.room;
  b.send('join',{code:room.code,name:'Green',team:1});
  a.send('ready',{value:true});b.send('ready',{value:true});a.send('start');
  for(let i=0;i<12;i++)rooms.tick(.25);
  const g=room.game;
  assert.equal(g.state,'running');
  g.supplies=[drop(4,8),drop(19,8,1)];
  a.send('input',{dir:joystickVector(30,0).direction});
  b.send('input',{dir:joystickVector(-30,0).direction});
  assert.equal(rooms.tick(.008),false);
  assert.equal(rooms.tick(.064),true);rooms.snapshot(room);
  assert.equal(rooms.tick(.008),false);
  for(const c of [a,b]){
   assert.equal(c.inbox.some(m=>m.type==='error'),false);
   const state=c.inbox.at(-1).state;
   assert.equal(state.supplies.length,0);
   for(const id of [0,6]){
    const p=state.players[id];
    assert.ok(p.moveCd>0);assert.equal(p.ammo,1);
    assert.equal(p.balloonPickup.y,8);assert.equal(p.y,9);
   }
  }
  b.send('throw',{power:.4});assert.equal(g.shots[0].owner,6);
 });
}
test('in flight, expired, distant and opposing supplies are not collected',()=>{
 const {game,p}=round();
 game.supplies=[{...drop(5,8),landAt:.6},{...drop(5,8),expires:0},drop(5,8,1),drop(7,8),drop(5,4),drop(5,10)];
 game.elapsed=.599;game.collect(p);
 assert.equal(p.ammo,0);
 game.elapsed=.6;game.collect(p);
 assert.equal(p.ammo,1);assert.equal(game.supplies.length,5);
});
test('one balloon has a single owner, existing ammo and triple throws are respected',()=>{
 const {game,p}=round('glacier',2),mate=game.players[1];
 Object.assign(mate,{x:p.x,y:p.y});
 game.supplies=[drop(5,7),drop(5,8)];
 p.doubleUntil=4;game.collect(p);game.collect(p);
 assert.equal(p.ammo,3);assert.equal(p.balloonPickup.y,8);assert.equal(game.supplies.length,1);
 mate.hp=0;game.collect(mate);assert.equal(mate.ammo,0);
 mate.hp=700;game.collect(mate);assert.equal(mate.ammo,1);
 assert.equal(game.supplies.length,0);assert.equal(game.events.length,2);
});
test('landing as the player leaves uses drop coordinates, ordinary items still wait for arrival',()=>{
 const {game,p}=round();
 game.lightning=[drop(6,8)];
 game.items=[{...drop(6,8),type:'shoes'}];
 game.supplies=[{...drop(5,8),landAt:.025}];
 game.move(0,1);game.step(.03);
 assert.equal(p.ammo,1);assert.equal(p.balloonPickup.x,5);assert.equal(p.x,6);
 assert.equal(p.charged,false);assert.equal(p.speedUntil,0);
 game.step(.09);assert.equal(p.charged,true);assert.ok(p.speedUntil>game.elapsed);
});

test('a pickup advances the host snapshot without waiting for another 33 ms',async t=>{
 const {CloudSocket}=await import('../cloud-socket.mjs');
 let tick,clock=0;
 t.mock.method(globalThis,'setInterval',fn=>{tick=fn;return 0;});
 t.mock.method(performance,'now',()=>clock);
 class LocalBus{
  constructor(open){open();}
  join(code,done){done(true);}
  leave(){}
  close(){}
 }
 const socket=new CloudSocket(LocalBus),updates=[];
 t.after(()=>socket.close());
 socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='state')updates.push(m.state);};
 const send=(type,extra={})=>socket.send(JSON.stringify({type,version:APP_VERSION,...extra}));
 send('create',{map:'glacier',name:'Tester'});send('ready',{value:true});send('start',{fillBots:true});
 const g=socket.host.room.game;
 g.state='running';g.supplies=[drop(3,8)];
 const count=updates.length;
 clock=8;tick();
 assert.equal(updates.length,count+1);
 assert.equal(updates.at(-1).players[0].ammo,1);
 assert.equal(updates.at(-1).supplies.length,0);
 clock=34;tick();assert.equal(updates.length,count+1);
 clock=42;tick();assert.equal(updates.length,count+2);
});
