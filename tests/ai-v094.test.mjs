import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame} from '../public/zodiac-engine.mjs';
import {Rooms} from '../server/rooms.mjs';
test('AI difficulty is validated and locked while playing',()=>{
 const g=new ZodiacGame();assert.equal(g.difficulty,'normal');
 assert.equal(g.setDifficulty('easy'),true);assert.equal(g.setDifficulty('unknown'),false);
 g.start();assert.equal(g.setDifficulty('hard'),false);
});
test('host changes room AI difficulty and cancels readiness',()=>{
 const r=new Rooms(),ws={readyState:1,bufferedAmount:0,send(){}},room=r.create(ws,{name:'host',size:1}),host=room.members[0];
 host.ready=true;r.setDifficulty(room,host,'hard');assert.equal(room.difficulty,'hard');assert.equal(host.ready,false);
 assert.throws(()=>r.setDifficulty(room,{id:99},'easy'));assert.throws(()=>r.setDifficulty(room,host,'unknown'));
});
