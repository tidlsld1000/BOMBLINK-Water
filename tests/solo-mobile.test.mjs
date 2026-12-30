import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ZodiacGame,ARENA_MAPS,durationForMap} from '../zodiac-engine.mjs';
import {bindSoloMaps,setupSolo} from '../solo-mobile.mjs';
import {arenaFit} from '../mobile-arena-fit.mjs';
function fixture(){
 const game=new ZodiacGame({teamSize:2,difficulty:'hard'});
 const buttons=ARENA_MAPS.map(soloMap=>({dataset:{soloMap},duration:{},querySelector(){return this.duration;},
  setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}}));
 const select=new EventTarget();
 select.addEventListener('change',()=>game.setMap(select.value));
 return {game,buttons,select};
}
for(const [map,seconds] of Object.entries({glacier:116,blossom:70,candy:50,beach:80})){
 test('solo selection, countdown and match lock on '+map,()=>{
  const {game,buttons,select}=fixture();game.setCharacter(4);
  const sync=bindSoloMaps(select,buttons,game,durationForMap);
  const b=buttons.find(b=>b.dataset.soloMap===map);
  game.setMap(map==='glacier'?'beach':'glacier');sync();b.onclick();sync();
  assert.equal(game.map,map);assert.equal(game.duration,seconds);assert.equal(b.duration.textContent,seconds+'초');
  assert.equal(game.teamSize,2);assert.equal(game.difficulty,'hard');assert.equal(game.players[0].character,4);
  assert.equal(b['aria-pressed'],'true');assert.equal(buttons.filter(x=>x['aria-pressed']==='true').length,1);
  assert.ok(game.startCountdown());sync();assert.ok(buttons.every(x=>x.disabled));
  for(let i=0;i<20;i++)game.step(.2);
  assert.equal(game.state,'running');buttons.find(x=>x!==b).onclick();assert.equal(game.map,map);
  game.pause();sync();assert.ok(buttons.every(x=>x.disabled));game.reset();sync();assert.equal(game.map,map);
 });
}
test('phone and tablet fill all corners at each landscape size',()=>{
 for(const [w,h] of [[568,320],[844,390],[932,430],[1024,768],[1366,1024]]){
  const f=arenaFit(w,h,1672,941,true);
  assert.equal(f.x,0);assert.equal(f.y,0);
  assert.ok(Math.abs(f.scaleX*1672-w)<1e-6&&Math.abs(f.scaleY*941-h)<1e-6);
 }
});
test('both entry points contain the four tiles with unique control IDs',()=>{
 for(const name of ['index.html','water.html']){
  const html=readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.deepEqual([...html.matchAll(/data-solo-map="(.*?)"/g)].map(m=>m[1]),[...ARENA_MAPS]);
  const ids=[...html.matchAll(/ id="(.*?)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
  for(const id of ['soloPause','soloBack','soloFull','soloSettings','start','arenaMap'])assert.ok(ids.includes(id));
 }
});
test('solo pause and results return to selection without redirecting',t=>{
 const {game,buttons,select}=fixture();let resultButton,closed=0;
 const controls={arenaMap:select};
 for(const id of ['soloSettings','soloPause','soloBack','soloFull','pause'])controls[id]={setAttribute(){}};
 const classes=new Set();
 globalThis.matchMedia=()=>({matches:true});
 globalThis.document={body:{dataset:{},classList:{add:k=>classes.add(k),contains:k=>classes.has(k),toggle:(k,b)=>b?classes.add(k):classes.delete(k)}},
  getElementById:id=>controls[id],querySelectorAll:()=>buttons,createElement:()=>({}),documentElement:{},
  addEventListener(){},querySelector:()=>({append:b=>resultButton=b})};
 t.after(()=>{delete globalThis.document;delete globalThis.matchMedia;});
 controls.pause.click=()=>game.pause();
 const ui=setupSolo(game,durationForMap,()=>game.reset(),{dismiss(){closed++;return true}});
 ui.sync();assert.ok(controls.soloFull.hidden);controls.soloSettings.onclick();assert.ok(classes.has('solo-settings-open'));
 game.startCountdown();ui.sync();assert.ok(!classes.has('solo-settings-open'));
 game.state='running';ui.sync();assert.ok(!controls.soloPause.hidden);
 controls.soloPause.onclick();ui.sync();assert.equal(game.state,'paused');controls.soloBack.onclick();ui.sync();assert.equal(game.state,'ready');
 game.state='ended';ui.sync();resultButton.onclick();ui.sync();assert.equal(game.state,'ready');assert.equal(closed,1);
});
test('four solo rounds can finish and change map without a page reload',()=>{
 const game=new ZodiacGame({random:()=>.42});
 for(const map of ['blossom','candy','beach','glacier']){
  assert.ok(game.setMap(map));assert.equal(game.elapsed,0);assert.ok(game.startCountdown());
  for(let i=0;i<1300&&game.state!=='ended';i++){
   game.step(.1,{dir:Math.floor(i/15)%4,throw:i%14===0,power:.75});
  }
  assert.equal(game.state,'ended',map);
  assert.ok(game.elapsed<=durationForMap(map)+1e-5);
  assert.ok(game.players.every(p=>Number.isFinite(p.hp)));
  game.reset();assert.equal(game.state,'ready');assert.equal(game.map,map);
 }
});
