import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,chargePower,targetForPower} from '../zodiac-engine.mjs';
import {Rooms} from '../cloud-rooms.mjs';
import {createLedger,mountProbe} from '../touch-diagnostics.mjs';

for(const id of [0,6])test('10 shots through host and repeated snapshots, player '+id,()=>{
 const game=new ZodiacGame(),ledger=createLedger(),host=new Rooms();
 game.state='running';
 const m={id,ws:{readyState:1,send(raw){
  const snap={...JSON.parse(raw).state,selected:id};
  ledger.observe(snap);ledger.observe(snap);
 }}};
 const room={phase:'playing',game,members:[m],spectators:[]};
 for(let i=1;i<=10;i++){
  const power=chargePower([0,.5,1.15,1.7,2.3][i%5]);
  game.players[id].ammo=1;game.players[id].charged=i%2===0;
  ledger.request(i,targetForPower(game.throwTargets(id),power));
  host.input(room,m,{type:'throw',power,probe:i});
  for(let j=0;j<35;j++){
   host.snapshot(room);
   game.step(.05,{multiplayer:true,players:{},bots:[]});
  }
  const s=ledger.stats();
  assert.deepEqual([s.requests,s.launched,s.landed],[i,i,i]);
  assert.match(s.last,/오차 0\.0칸/);
 }
});
test('unsuccessful input, unrelated shots and event-only recovery',()=>{
 const l=createLedger();l.request(1,{x:12,y:3});
 l.observe({selected:0,shots:[{owner:6,probe:1,id:2},{owner:0,id:3}]});
 assert.equal(l.stats().launched,0);
 const e={owner:0,probe:1,id:5,type:'splash',x:15,y:7};
 l.observe({selected:0,events:[e,e]});
 assert.deepEqual(l.stats(),{requests:1,launched:1,landed:1,last:'(12,3) → (15,7)  오차 5.0칸'});
});
test('ordinary shots and malformed tags do not carry a probe',()=>{
 for(const probe of [undefined,null,-1,'1',{},1.1]){
  const game=new ZodiacGame();game.state='running';game.players[0].ammo=1;
  assert.ok(game.throwBall(0,.5,probe));assert.ok(!('probe' in game.shots[0]));
 }
});
test('panel records release order and resets on rematch',()=>{
 const listeners={},panel={style:{}};
 globalThis.window={addEventListener:(k,v)=>listeners[k]=v};
 globalThis.document={...window,createElement:()=>panel,body:{append(){}}};
 try{
  const hud=mountProbe(chargePower),g={state:'running'};
  const draw=()=>hud.draw(g,null,true);draw();
  const finger=id=>({pointerId:id,pointerType:'touch',target:{closest:s=>id===1&&s==='#mobileJoystick'}});
  listeners.pointerdown(finger(1));listeners.pointerdown(finger(2));draw();
  assert.match(panel.textContent,/터치 2 +이동 ON/);
  listeners.pointerup(finger(2));listeners.pointerup(finger(1));hud.request(1.15,{x:14,y:3});draw();
  assert.match(panel.textContent,/화면↑1 +이동↑0/);assert.match(panel.textContent,/100%/);
  assert.match(panel.textContent,/요청 1 +발사 0/);
  hud.draw({state:'ended'},null,false);assert.ok(panel.hidden);draw();
  assert.match(panel.textContent,/요청 0/);assert.equal(panel.style.cssText.includes('pointer-events:none'),true);
 }finally{delete globalThis.window;delete globalThis.document;}
});
