import test from 'node:test';
import assert from 'node:assert/strict';
import {readHistory,saveResult,historySummary} from '../public/player-history.mjs';
test('a match is recorded once and local wins, draws and level are calculated',()=>{
 let data=null;const storage={getItem:()=>data,setItem:(k,v)=>{data=v;}};
 const game={selected:0,map:'beach',winner:0,players:[{id:0,active:true,team:0,character:1,damageDealt:20}]};
 saveResult(storage,game,'a');saveResult(storage,game,'a');
 assert.deepEqual(historySummary(readHistory(storage)),{matches:1,wins:1,losses:0,draws:0,xp:40,level:1});
 game.winner=null;saveResult(storage,game,'b');
 assert.equal(historySummary(readHistory(storage)).draws,1);
});
