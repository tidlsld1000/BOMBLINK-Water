import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ZodiacGame,ARENA_MAPS,durationForMap,canPlayerOccupy} from '../zodiac-engine.mjs';
import {bindSoloMaps,setupSolo} from '../solo-mobile.mjs';
import {arenaFit,soloArenaFit} from '../mobile-arena-fit.mjs';
import {REF_WIDTH,REF_HEIGHT,VILLAGE_ART_RECTS,referencePoint} from '../reference-arena.mjs';
import {guardianHeight,balloonRadius} from '../balloon-contact.mjs';
function fixture(){
 const game=new ZodiacGame({teamSize:2,difficulty:'hard'});
 const buttons=ARENA_MAPS.map(soloMap=>({dataset:{soloMap},duration:{},querySelector(){return this.duration;},
  setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}}));
 const select=new EventTarget();
 select.addEventListener('change',()=>game.setMap(select.value));
 return {game,buttons,select};
}
for(const [map,seconds] of Object.entries({glacier:116,blossom:70,candy:50,beach:80,space:70,aqua:60,desert:60,sky:50,volcano:60})){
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
test('both entry points contain all map tiles with unique control IDs',()=>{
 for(const name of ['index.html','water.html']){
  const html=readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.deepEqual([...html.matchAll(/data-solo-map="(.*?)"/g)].map(m=>m[1]),[...ARENA_MAPS]);
  const ids=[...html.matchAll(/ id="(.*?)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);
  for(const id of ['soloRotate','soloPause','soloBack','soloFull','soloSettings','start','arenaMap'])assert.ok(ids.includes(id));
 }
});
test('solo pause and results return to selection without redirecting',t=>{
 const {game,buttons,select}=fixture();let resultButton,closed=0;
 const invite={href:'file:///game.html?online=1',addEventListener(type,fn){this[type]=fn}};
 const controls={arenaMap:select};
 for(const id of ['soloRotate','soloSettings','soloPause','soloBack','soloFull','pause'])controls[id]={setAttribute(){}};
 const classes=new Set();
 globalThis.matchMedia=()=>({matches:true});
 globalThis.document={body:{dataset:{},classList:{add:k=>classes.add(k),contains:k=>classes.has(k),toggle:(k,b)=>b?classes.add(k):classes.delete(k)}},
  getElementById:id=>controls[id],querySelectorAll:s=>s==='[data-solo-map]'?buttons:s.startsWith('a[')?[invite]:[],createElement:()=>({}),documentElement:{},
  addEventListener(){},querySelector:()=>({append:b=>resultButton=b})};
 t.after(()=>{delete globalThis.document;delete globalThis.matchMedia;});
 controls.pause.click=()=>game.pause();
 const ui=setupSolo(game,durationForMap,()=>game.reset(),{dismiss(){closed++;return true}});
 for(const map of ['sky','volcano']){
  game.setMap(map);ui.sync();invite.click();
  assert.equal(new URL(invite.href).searchParams.get('map'),map);
  assert.equal(new URL(invite.href).searchParams.get('online'),'1');
 }
 ui.sync();assert.ok(controls.soloFull.hidden);controls.soloSettings.onclick();assert.ok(classes.has('solo-settings-open'));
 game.startCountdown();ui.sync();assert.ok(!classes.has('solo-settings-open'));
 game.state='running';ui.sync();assert.ok(!controls.soloPause.hidden);
 controls.soloPause.onclick();ui.sync();assert.equal(game.state,'paused');controls.soloBack.onclick();ui.sync();assert.equal(game.state,'ready');
 game.state='ended';ui.sync();resultButton.onclick();ui.sync();assert.equal(game.state,'ready');assert.equal(closed,1);
});
test('seven solo rounds can finish and change map without a page reload',()=>{
 const game=new ZodiacGame({random:()=>.42});
 for(const map of ['blossom','candy','beach','glacier','space','aqua','desert','sky','volcano']){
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

test('solo landscape fills the screen without losing a player, balloon or gauge on any tile',()=>{
 for(const map of ARENA_MAPS)for(const [w,h] of [[568,320],[640,360],[740,360],[844,390],[932,430],[1024,768],[1366,1024]]){
  const art=VILLAGE_ART_RECTS[map]??{x:0,y:0,w:REF_WIDTH,h:REF_HEIGHT};
  const {x,y,scaleX,scaleY}=soloArenaFit(w,h,art);
  const X=n=>n*scaleX+x,Y=n=>n*scaleY+y;
  assert.ok(X(art.x)<=1e-6&&X(art.x+art.w)>=w-1e-6);
  assert.ok(Y(art.y)<=1e-6&&Y(art.y+art.h)>=h-1e-6);
  for(let col=0;col<24;col++)for(let row=0;row<16;row++){
   if(!canPlayerOccupy(map,col<11?0:1,col,row))continue;
   const foot=referencePoint(col+.5,row+.75,map),tall=guardianHeight(1,foot);
   const ball=referencePoint(col+.5,row+.5,map),r=balloonRadius(ball);
   assert.ok(Y(foot.y-tall-74)>28&&Y(foot.y+6)<h);
   assert.ok(X(foot.x-tall*.43)>0&&X(foot.x+tall*.43)<w);
   assert.ok(X(ball.x-r)>0&&X(ball.x+r)<w&&Y(ball.y-r)>0&&Y(ball.y+r)<h);
  }
 }
});

test('portrait selection survives rotation and a declined fullscreen request',t=>{
 const {game,buttons,select}=fixture(),classes=new Set(),landscape={matches:false};
 let attempts=0,rotations=0;
 const controls={arenaMap:select,landscapeButton:{click:()=>rotations++}};
 for(const id of ['soloSettings','soloPause','soloBack','soloFull','soloRotate'])controls[id]={setAttribute(){},click(){this.onclick()}};
 globalThis.matchMedia=q=>q.includes('orientation')?landscape:{matches:true};
 globalThis.document={body:{dataset:{},classList:{add:k=>classes.add(k),contains:k=>classes.has(k),toggle:(k,b)=>b?classes.add(k):classes.delete(k)}},
  getElementById:id=>controls[id],querySelectorAll:s=>s==='[data-solo-map]'?buttons:[],createElement:()=>({}),
  documentElement:{requestFullscreen:async()=>{attempts++;throw Error('unsupported')}},
  addEventListener(){},querySelector:()=>({append(){}})};
 t.after(()=>{delete globalThis.document;delete globalThis.matchMedia;});
 const ui=setupSolo(game,durationForMap,()=>game.reset(),{});
 ui.sync();assert.ok(classes.has('solo-phone'));assert.equal(ui.wide,false);
 buttons[3].onclick();ui.sync();assert.equal(game.map,'beach');
 assert.equal(ui.prepareStart(),false);assert.equal(rotations,1);assert.equal(game.state,'ready');
 landscape.matches=true;
 assert.equal(ui.wide,true);assert.equal(ui.prepareStart(),true);
 assert.equal(attempts,1);assert.equal(game.map,'beach');assert.ok(game.startCountdown());
 assert.equal(game.duration,80);
});
