import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createChargeInput} from '../public/charge-input.mjs';
import {createTouchKick} from '../public/touch-anywhere-kick.mjs';

// Exercise the production event handlers with a simulated event target.
function fixture(){
 const source=readFileSync(new URL('../public/zodiac-game.mjs',import.meta.url),'utf8');
 const handlers=new Map(),button={setPointerCapture(){}},fired=[];
 const document={hidden:false,addEventListener(type,fn){handlers.set(type,fn)}};
 const game={state:'running',spectating:false,selected:0,players:[{id:0,hp:700,ammo:1,throwCd:0}]};
 let now=1000,mobileKick=null;
 const chargeInput=createChargeInput({now:()=>now,eligible:()=>0,fire:(c,t)=>fired.push(t)});
 const context={window:{addEventListener(){}},document,game,chargeInput,createTouchKick,matchMedia:()=>({matches:true}),
  $:()=>button,beginCharge:o=>chargeInput.begin(o),releaseCharge:o=>chargeInput.release(o)};
 const start=source.indexOf('mobileKick=createTouchKick({');
 const end=source.indexOf("$('rosterToggle').onclick",start);
 vm.runInNewContext(source.slice(start,end),context);
 const dispatch=(type,id,excluded=false)=>handlers.get(type)?.({pointerType:'touch',pointerId:id,
  target:{closest:()=>excluded},preventDefault(){}});
 return {dispatch,button,fired,chargeInput,document,advance:n=>now+=n,handlers};
}
test('production touch handlers preserve a charge when another finger releases',()=>{
 const f=fixture();
 f.dispatch('pointerdown',1,true); // joystick
 f.dispatch('pointerdown',2);
 f.dispatch('pointerdown',3);
 f.dispatch('pointerup',3);
 f.advance(500);f.dispatch('pointerup',2);
 assert.deepEqual(f.fired,[.5]);
});
test('production button and capture handlers do not cancel another input',()=>{
 const f=fixture();f.dispatch('pointerdown',1);
 f.button.onpointerdown({pointerId:2,preventDefault(){}});
 f.button.onpointerup({pointerId:2,preventDefault(){}});
 f.button.onlostpointercapture({pointerId:2});
 f.dispatch('pointerup',1);assert.equal(f.fired.length,1);
});
test('lost capture and hidden document cancel surface without firing',()=>{
 const f=fixture();f.dispatch('pointerdown',1);f.dispatch('lostpointercapture',1);
 f.dispatch('pointerup',1);assert.equal(f.fired.length,0);
 f.dispatch('pointerdown',2);f.handlers.get('visibilitychange')(); // visible: still held
 assert.ok(f.chargeInput.current);f.document.hidden=true;f.handlers.get('visibilitychange')();
 assert.equal(f.chargeInput.current,null);
});
