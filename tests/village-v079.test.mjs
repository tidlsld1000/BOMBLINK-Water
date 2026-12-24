import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ZodiacGame,DURATION,supplyCarrierForMap,flightPoint} from '../public/zodiac-engine.mjs';
import {CANDY_FOREST,CANDY_FOREST_ORIGIN,CANDY_ITEM_TRAVEL,candySupplyPose,itemHasLanded,itemTravelTime} from '../public/candy-supply.mjs';
import {candySugarSurface} from '../public/village-arenas.mjs';
import {referencePoint} from '../public/reference-arena.mjs';

test('candy forest stays clear of the sugar bank',()=>{
 const target=referencePoint(5,5,'candy'),item={at:0,from:CANDY_FOREST_ORIGIN};
 const start=candySupplyPose(item,0,target),mid=candySupplyPose(item,.6,target),end=candySupplyPose(item,CANDY_ITEM_TRAVEL,target);
 assert.equal(start.x,CANDY_FOREST_ORIGIN.x);assert.ok(start.scale<mid.scale&&mid.scale<end.scale);
 assert.equal(itemHasLanded(item,.8),false);assert.equal(itemHasLanded(item,CANDY_ITEM_TRAVEL),true);
});
test('grove stays outside sugar bank for entire 116 seconds; front house still covered',()=>{
 for(let t=0;t<=DURATION;t++)for(let x=CANDY_FOREST.x;x<=CANDY_FOREST.x+CANDY_FOREST.w;x++){
  assert.ok(candySugarSurface(x,t/DURATION)>CANDY_FOREST.y+CANDY_FOREST.h);
 }
 assert.ok(candySugarSurface(1000,1)<90);
});
test('candy airborne snowfall off and no candy Santa render in either rendering path',async()=>{
 const source=await readFile(new URL('../public/zodiac-game.mjs',import.meta.url),'utf8');
 assert.ok(!source.includes('drawCandySugarFall'));
 assert.match(source,/if\(!isVillageMap\(game.map\)\).*drawSceneSnowfall/);
 assert.match(source,/game\.flight&&supplyCarrierForMap\(game\.map\)!=='candy-forest'/);
 assert.match(source,/drawCandyForest\(c,candyForestImage\)/);
 const asset=await readFile(new URL('../public/candy-forest-v079.png',import.meta.url));assert.equal(asset.subarray(1,4).toString(),'PNG');
});
