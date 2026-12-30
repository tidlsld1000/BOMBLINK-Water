import test from 'node:test';
import assert from 'node:assert/strict';
import {formatScore,rankResults,scoreValue,winnerForTotals} from '../public/match-results.mjs';
import {APP_VERSION} from '../public/version.mjs';

test('observed live fractional damage is readable',()=>{
 assert.equal(formatScore(450.377729),'450.38');
 assert.equal(formatScore(550),'550');
 assert.equal(formatScore(1234.5),'1,234.5');
});
test('tiny positive damage remains distinguishable from zero',()=>{
 assert.equal(formatScore(0),'0');
 assert.equal(formatScore(.000001),'<0.01');
 assert.equal(formatScore(.01),'0.01');
 for(const n of [NaN,Infinity,-1,undefined])assert.equal(formatScore(n),'0');
});
test('display rounding never changes ranking or winners',()=>{
 const rows=rankResults([{id:0,active:true,damageDealt:10.001},{id:1,active:true,damageDealt:10.004}]);
 assert.deepEqual(rows.map(x=>[x.id,x.rank,x.mvp]),[[1,1,true],[0,2,false]]);
 assert.equal(formatScore(rows[0].damage),formatScore(rows[1].damage));
 assert.equal(scoreValue(450.377729),450.377729);
 assert.equal(winnerForTotals(10.001,10.004),1);
});
test('release version identifies score display update',()=>assert.equal(APP_VERSION,'0.9.29'));
