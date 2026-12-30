import test from 'node:test';
import assert from 'node:assert/strict';
import {mountProbe} from '../touch-diagnostics.mjs';
function fixture(t){
 const events={},panel={style:{}};
 globalThis.window={addEventListener:(n,f)=>events[n]=f};
 globalThis.document={...window,createElement:()=>panel,body:{append(){}}};
 t.after(()=>{delete globalThis.window;delete globalThis.document;});
 const hud=mountProbe(s=>s);
 const fire=(name,id)=>events[name]({pointerType:'touch',pointerId:id,target:{closest:q=>id===1&&q==='#mobileJoystick'}});
 const draw=(state='running')=>{hud.draw({state},null,true);return panel.textContent;};
 return {fire,draw,panel};
}
test('held joystick counts across countdown, second touch and release',t=>{
 const {fire,draw,panel}=fixture(t);draw('countdown');fire('pointerdown',1);draw('countdown');
 assert.ok(panel.hidden);assert.match(draw(),/터치 1/);
 fire('pointerdown',2);assert.match(draw(),/터치 2/);
 fire('pointerup',2);assert.match(draw(),/화면↑1/);
 fire('pointerup',1);assert.match(draw(),/이동↑0/);
});
test('cancelled countdown touch never survives into game',t=>{
 const {fire,draw}=fixture(t);draw('countdown');fire('pointerdown',1);fire('pointercancel',1);
 assert.match(draw(),/터치 0/);
});
test('lobby and blur discard old fingers',t=>{
 const {fire,draw}=fixture(t);draw('countdown');fire('pointerdown',1);draw('ready');draw('countdown');
 assert.match(draw(),/터치 0/);fire('pointerdown',1);fire('blur');assert.match(draw(),/터치 0/);
});
