import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createTouchDirections} from '../touch-controls.mjs';
import {joystickVector} from '../mobile-joystick.mjs';
import {createTouchKick} from '../touch-anywhere-kick.mjs';
import {createChargeInput} from '../charge-input.mjs';

function fixture(){
 const source=readFileSync(new URL('../zodiac-game.mjs',import.meta.url),'utf8');
 const events=new Map(),moves=[],shots=[],qaEvents=[],touch=new Set(),stick={style:{}};
 const joystick={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){}};
 const button={setPointerCapture(){}},doc={hidden:false,addEventListener:(name,fn)=>events.set(name,fn)};
 let now=1000,team=0,ready=true;
 const chargeInput=createChargeInput({now:()=>now,eligible:()=>ready?team:null,fire:(c,t)=>shots.push({id:c.id,t})});
 const ctx={qa:{input:e=>qaEvents.push(e)},document:doc,window:{innerWidth:800,addEventListener:(n,f)=>events.set(n,f)},game:{state:'running',spectating:false},
  $:id=>({mobileJoystick:joystick,joystickStick:stick,touchKick:button,landscapeButton:{}}[id]),
  touch,sendDirection:()=>moves.push([...touch][0]),createTouchDirections,joystickVector,createTouchKick,
  chargeInput,beginCharge:o=>chargeInput.begin(o),releaseCharge:o=>chargeInput.release(o),matchMedia:()=>({matches:true})};
 // The same initialization and event handlers used by the game.
 const start=source.indexOf('const touchDirections=createTouchDirections');
 const end=source.indexOf("$('rosterToggle').onclick",start);
 ctx.tryLandscape=()=>{};ctx.screen={orientation:{}};
 vm.runInNewContext(source.slice(start,end).replace('mobileKick=createTouchKick','let mobileKick=createTouchKick'),ctx);
 const event=(id,x=650,y=50,excluded=false)=>({pointerType:'touch',pointerId:id,clientX:x,clientY:y,
  target:{closest:()=>excluded},preventDefault(){}});
 return {game:ctx.game,events,qaEvents,doc,joystick,button,chargeInput,moves,shots,stick,event,advance:n=>now+=n,
  setTeam:n=>team=n,setReady:v=>ready=v,dir:()=>[...touch][0]};
}
for(const team of [0,1]){
 test(`team ${team}: move while charging, release kick, then stop joystick`,()=>{
  const f=fixture();f.setTeam(team);
  f.joystick.onpointerdown(f.event(1,team?10:90,50));
  assert.equal(f.dir(),team?3:1);
  f.events.get('pointerdown')(f.event(1,50,50,true));
  f.events.get('pointerdown')(f.event(2));
  f.joystick.onpointermove(f.event(1,50,10));assert.equal(f.dir(),0);
  f.events.get('pointerup')(f.event(3));assert.equal(f.shots.length,0);
  f.advance(575);f.events.get('pointerup')(f.event(2));
  assert.deepEqual(f.shots,[{id:team,t:.575}]);assert.equal(f.dir(),0);
  f.joystick.onpointerup(f.event(1));assert.equal(f.dir(),undefined);
 });
}
test('joystick release preserves charge; pointer cancellation never fires',()=>{
 const f=fixture();f.joystick.onpointerdown(f.event(1,90,50));
 f.events.get('pointerdown')(f.event(2));f.joystick.onpointercancel(f.event(1));
 assert.equal(f.dir(),undefined);assert.ok(f.chargeInput.current);
 f.events.get('pointercancel')(f.event(2));f.events.get('pointerup')(f.event(2));
 assert.equal(f.shots.length,0);assert.equal(f.chargeInput.current,null);
});
test('unavailable kick does not prevent movement or later charging',()=>{
 const f=fixture();f.setReady(false);f.joystick.onpointerdown(f.event(1,90,50));
 f.events.get('pointerdown')(f.event(2));assert.equal(f.chargeInput.current,null);
 assert.equal(f.dir(),1);f.setReady(true);f.events.get('pointerdown')(f.event(3));
 f.events.get('pointerup')(f.event(3));assert.equal(f.shots.length,1);
});
test('blur and hidden page cancel charging without a shot',()=>{
 for(const type of ['blur','visibilitychange']){
  const f=fixture();f.events.get('pointerdown')(f.event(2));
  if(type==='visibilitychange')f.doc.hidden=true;
  f.events.get(type)();assert.equal(f.chargeInput.current,null);assert.equal(f.shots.length,0);
 }
});

function split(){
 const f=fixture();
 const fire=(type,id,x,y=150,excluded=false)=>f.events.get(type)(f.event(id,x,y,excluded));
 return {...f,fire,down:(...args)=>fire('pointerdown',...args),move:(...args)=>fire('pointermove',...args),up:(...args)=>fire('pointerup',...args)};
}
test('left tap and jitter do nothing; reversing uses most recent point',()=>{
 const f=split();f.down(1,100);f.move(1,104);assert.equal(f.dir(),undefined);
 f.move(1,340);assert.equal(f.dir(),1);f.move(1,334);assert.equal(f.dir(),3);
 f.move(1,334,121);assert.equal(f.dir(),0);f.move(1,334,130);assert.equal(f.dir(),2);
 f.up(1,340);assert.equal(f.dir(),undefined);assert.equal(f.shots.length,0);
});
test('crossing the center never switches hands and either finger may lift first',()=>{
 for(const leftFirst of [true,false]){
  const f=split();f.down(2,700);f.down(1,220);f.move(1,520);f.move(2,190);
  assert.equal(f.dir(),1);assert.ok(f.chargeInput.current);f.advance(1150);
  if(leftFirst){f.up(1,520);assert.equal(f.dir(),undefined);assert.ok(f.chargeInput.current);}
  f.up(2,190);assert.deepEqual(f.shots,[{id:0,t:1.15}]);
  if(!leftFirst){assert.equal(f.dir(),1);f.up(1,520);}
  assert.equal(f.dir(),undefined);
 }
});
test('extra touches cannot steal either owner or cause repeated launches',()=>{
 const f=split();f.down(1,120);f.move(1,130);f.down(2,400);
 f.down(3,50);f.move(3,20);f.down(4,700);f.up(4,700);f.up(3,20);
 assert.equal(f.dir(),1);assert.equal(f.shots.length,0);
 f.up(2,400);f.up(2,400);assert.equal(f.shots.length,1);
});
test('lost capture cancels just one owner, rotation clears both',()=>{
 const f=split();f.down(1,200);f.move(1,230);f.down(2,480);
 f.fire('lostpointercapture',2,480);assert.equal(f.dir(),1);
 f.up(2,480);assert.equal(f.shots.length,0);f.down(3,490);
 f.events.get('orientationchange')();assert.equal(f.dir(),undefined);
 f.up(3,490);assert.equal(f.shots.length,0);
});
test('interactive UI, spectators and lobby do not take gameplay touches',()=>{
 for(const mode of ['ui','spectator','ready']){
  const f=split();if(mode==='spectator')f.game.spectating=true;
  if(mode==='ready')f.game.state='ready';
  f.down(1,150,120,mode==='ui');f.move(1,200);f.down(2,550,120,mode==='ui');
  assert.equal(f.dir(),undefined);assert.equal(f.chargeInput.current,null);
 }
});
test('countdown accepts left drag only; no ammunition cannot turn right touch into movement',()=>{
 const f=split();f.game.state='countdown';f.down(1,120);f.move(1,90);f.down(2,700);
 assert.equal(f.dir(),3);assert.equal(f.chargeInput.current,null);f.up(1,90);
 f.game.state='running';f.setReady(false);f.down(3,500);f.move(3,20);f.up(3,20);
 assert.equal(f.dir(),undefined);assert.equal(f.shots.length,0);
});
test('visible stick hands off to relative drag outside its ring',()=>{
 const f=split();f.joystick.onpointerdown(f.event(1,90,50));
 f.move(1,300,50);assert.equal(f.dir(),1);
 f.move(1,292,50);assert.equal(f.dir(),3);
 f.up(1,292,50);assert.equal(f.dir(),undefined);assert.equal(f.shots.length,0);
});
test('diagonal jitter keeps direction but a deliberate turn changes it immediately',()=>{
 const f=split();f.joystick.onpointerdown(f.event(1,90,50));
 for(let i=0;i<100;i++){
  f.move(1,80+(i%2),80+(1-i%2));
  assert.equal(f.dir(),1);
 }
 f.move(1,75,86);assert.equal(f.dir(),2);
 f.move(1,48,14);assert.equal(f.dir(),0);
 f.up(1,48,14);assert.equal(f.dir(),undefined);
});
test('dead-zone boundary does not repeatedly turn movement on and off',()=>{
 const f=split();f.joystick.onpointerdown(f.event(1,60,50));
 for(const x of [56,57,56,57,56]){f.move(1,x,50);assert.equal(f.dir(),1)}
 f.move(1,53,50);assert.equal(f.dir(),undefined);
 f.move(1,56,50);assert.equal(f.dir(),undefined);
 f.move(1,57,50);assert.equal(f.dir(),1);
});
test('rotation or hidden page cancels the dedicated kick button even while moving',()=>{
 for(const event of ['orientationchange','visibilitychange']){
  const f=split();f.joystick.onpointerdown(f.event(1,90,50));
  f.button.onpointerdown(f.event(2,700));assert.ok(f.chargeInput.current);
  if(event==='visibilitychange')f.doc.hidden=true;
  f.events.get(event)();
  assert.equal(f.dir(),undefined);assert.equal(f.chargeInput.current,null);
  f.button.onpointerup(f.event(2,700));assert.equal(f.shots.length,0);
 }
});
test('dedicated kick release reaches the document if pointer capture fails',()=>{
 const f=split();f.button.setPointerCapture=()=>{throw Error('capture lost')};
 f.button.onpointerdown(f.event(2,700));f.advance(575);
 f.up(2,700);f.button.onpointerup(f.event(2,700));
 assert.deepEqual(f.shots,[{id:0,t:.575}]);
});

test('rapid turn during charge uses the final drag, not the net displacement',()=>{
 for(const id of [0,1]){
  const f=split();f.setTeam(id);f.down(1,100);f.move(1,120);f.down(2,700);
  const e=f.event(1,121,150);
  e.getCoalescedEvents=()=>[f.event(1,150,150),f.event(1,121,150)];
  f.events.get('pointermove')(e);
  assert.equal(f.dir(),3);f.advance(360);f.up(2,700);
  assert.deepEqual(f.shots,[{id,t:.36}]);assert.equal(f.dir(),3);
  f.up(1,121);assert.equal(f.dir(),undefined);
 }
});
test('one bundled event emits only the final direction and ignores other fingers',()=>{
 const f=split();f.down(1,100);f.down(2,710);
 const e=f.event(1,150,100);
 e.getCoalescedEvents=()=>[f.event(1,150,150),f.event(1,150,100),f.event(2,710,100)];
 f.events.get('pointermove')(e);assert.deepEqual(f.moves,[0]);
 f.up(1,150);assert.ok(f.chargeInput.current);f.up(2,710);assert.equal(f.shots.length,1);
});
test('free drag accepts five pixels, rejects smaller jitter and handles an empty sample list',()=>{
 const f=split();f.down(1,120);f.move(1,124);assert.equal(f.dir(),undefined);
 const e=f.event(1,125,150);e.getCoalescedEvents=()=>[];
 f.events.get('pointermove')(e);assert.equal(f.dir(),1);
 f.move(1,121);assert.equal(f.dir(),1);f.move(1,120);assert.equal(f.dir(),3);
});

import {ZodiacGame,chargePower} from '../zodiac-engine.mjs';
for(const multi of [false,true])test('6v6 '+(multi?'multiplayer':'solo')+' engine continues moving after one release',()=>{
 const f=split(),g=new ZodiacGame({map:'beach',teamSize:6,random:()=>.34});
 g.start();g.supplies=[];g.selected=0;
 const p=g.players[0];Object.assign(p,{x:5,y:7,ammo:1});
 function step(){const dir=f.dir();g.step(.025,multi?{multiplayer:true,players:{0:{dir}},bots:[]}:{dir});f.advance(25)}
 f.down(1,100);f.move(1,105);f.down(2,700);step();assert.equal(p.x,6);
 const e=f.event(1,106,150);
 e.getCoalescedEvents=()=>[f.event(1,124,150),f.event(1,106,150)];f.events.get('pointermove')(e);
 for(let j=0;j<5;j++)step();
 assert.equal(p.x,5);
 f.up(2,700);f.up(2,700);assert.equal(f.shots.length,1);
 assert.ok(g.throwBall(0,chargePower(f.shots[0].t)));
 for(let j=0;j<5;j++)step();
 assert.equal(p.x,4);assert.equal(p.ammo,0);
 assert.equal(g.shots.filter(s=>s.owner===0).length,1);f.up(1,106);assert.equal(f.dir(),undefined);
});

 test('QA records accepted joystick turns and one pointer release without duplicates',()=>{
 const f=split();f.down(1,100);f.move(1,120);f.move(1,130);f.move(1,110);f.up(1,110);f.up(1,110);
 assert.deepEqual(f.qaEvents,['touchMove','touchMove','touchEnd']);
});
