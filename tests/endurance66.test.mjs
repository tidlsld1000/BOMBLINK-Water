import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {releaseRaster,pruneArenaRasters} from '../render-budget.mjs';
import {createSnapshotPlayback} from '../network-playback.mjs';
import {ARENA_MAPS} from '../zodiac-engine.mjs';

function canvas(w=1672,h=941){
 let width=w,height=h,writes=0;
 return {get width(){return width},set width(v){width=v;writes++},
 get height(){return height},set height(v){height=v;writes++},get writes(){return writes}};
}
test('release is idempotent and supports rebuilding the same full size canvas',()=>{
 const c=canvas();
 assert.equal(releaseRaster(c),true);assert.equal(c.width*c.height,1);
 assert.equal(releaseRaster(c),false);assert.equal(c.writes,2);
 c.width=1672;c.height=941;assert.ok(releaseRaster(c));assert.equal(c.width*c.height,1);
});
test('90 map changes maintain only active accumulation rasters; reset releases all',()=>{
 const cache={snow:canvas(1,1),sideSnow:canvas(1,1),sugar:canvas(1,1),themed:canvas(1,1)};
 const sizes={snow:[1672,310],sideSnow:[1672,941],sugar:[1672,941],themed:[1672,310]};
 const active={glacier:['snow','sideSnow'],candy:['sugar'],blossom:['themed']};
 for(let i=0;i<90;i++){
  const map=ARENA_MAPS[i%9],keep=active[map]??[];
  pruneArenaRasters(map,cache);
  for(const k of Object.keys(cache))if(!keep.includes(k))assert.equal(cache[k].width*cache[k].height,1);
  for(const k of keep){cache[k].width=sizes[k][0];cache[k].height=sizes[k][1];}
  assert.ok(Object.values(cache).reduce((n,c)=>n+c.width*c.height,0)<=1672*(941+310)+2);
 }
 pruneArenaRasters(null,cache);
 assert.deepEqual(Object.values(cache).map(c=>c.width*c.height),[1,1,1,1]);
});
test('both glacier layers are released and cache invalidation is reported only once',()=>{
 const cache={snow:canvas(),sideSnow:canvas(),sugar:canvas(),themed:canvas()};
 assert.deepEqual(pruneArenaRasters('space',cache),{snow:true,sugar:true,themed:true});
 assert.deepEqual(pruneArenaRasters('aqua',cache),{snow:false,sugar:false,themed:false});
 assert.equal(cache.sideSnow.width,1);
});
test('hidden 30 seconds of fresh online snapshots without visual sampling, resume latest authoritative state',()=>{
 const play=createSnapshotPlayback();
 const state=t=>({map:'sky',state:'running',elapsed:t,players:[{id:0,character:0,active:true,hp:700-Math.floor(t),x:3,y:8,team:0,dir:0}],shots:[],actions:[]});
 play.push(state(0),0);play.sample(0,0);
 for(let i=1;i<=900;i++)play.push(state(i/30),i/30*1000);
 assert.equal(play.latestElapsed,30);
 play.resume(30000);
 const frame=play.sample(30000,0);
 assert.equal(frame.time,30);assert.equal(frame.localPlayer.hp,670);
});
test('browser wiring skips only hidden visual sampling and resets map layers lazily',()=>{
 const ui=readFileSync(new URL('../zodiac-game.mjs',import.meta.url),'utf8');
 const net=readFileSync(new URL('../multiplayer.mjs',import.meta.url),'utf8');
 assert.match(ui,/if\(online&&document\.hidden\)\{\s*online\.advance\(now,false\)/);
 assert.match(net,/function advance\(now,visible=true\)\{[\s\S]*?if\(!visible\)return;\s*const sample=playback\.sample/);
 assert.match(ui,/recycleArenaRasters\(null\)/);
 assert.match(ui,/if\(rasterMap!==game\.map\)recycleArenaRasters\(game\.map\)/);
 for(const token of ['referenceSnowStep=-1','candySugarStep=-1',"themedKey=''"])assert.ok(ui.includes(token));
});
