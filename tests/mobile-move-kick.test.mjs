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
 const events=new Map(),moves=[],shots=[],touch=new Set(),stick={style:{}};
 const joystick={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){}};
 const button={setPointerCapture(){}},doc={hidden:false,addEventListener:(name,fn)=>events.set(name,fn)};
 let now=1000,team=0,ready=true;
 const chargeInput=createChargeInput({now:()=>now,eligible:()=>ready?team:null,fire:(c,t)=>shots.push({id:c.id,t})});
 const ctx={document:doc,window:{addEventListener:(n,f)=>events.set(n,f)},game:{state:'running',spectating:false},
  $:id=>({mobileJoystick:joystick,joystickStick:stick,touchKick:button,landscapeButton:{}}[id]),
  touch,sendDirection:()=>moves.push([...touch][0]),createTouchDirections,joystickVector,createTouchKick,
  chargeInput,beginCharge:o=>chargeInput.begin(o),releaseCharge:o=>chargeInput.release(o),matchMedia:()=>({matches:true})};
 // The same initialization and event handlers used by the game.
 const start=source.indexOf('const touchDirections=createTouchDirections');
 const end=source.indexOf("$('rosterToggle').onclick",start);
 ctx.tryLandscape=()=>{};ctx.screen={orientation:{}};
 vm.runInNewContext(source.slice(start,end).replace('mobileKick=createTouchKick','let mobileKick=createTouchKick'),ctx);
 const event=(id,x=50,y=50,excluded=false)=>({pointerType:'touch',pointerId:id,clientX:x,clientY:y,
  target:{closest:()=>excluded},preventDefault(){}});
 return {events,doc,joystick,button,chargeInput,moves,shots,stick,event,advance:n=>now+=n,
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
