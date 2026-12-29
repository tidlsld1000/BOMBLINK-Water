import test from 'node:test';
import assert from 'node:assert/strict';
import {createHitFeedback,impactParticles} from '../public/combat-feedback.mjs';
test('hit feedback is per player, fades, and respects reduced motion',()=>{
 const h=createHitFeedback(),p=[{id:0,character:1,hp:700},{id:1,character:2,hp:700}];
 h.update(p,0,true);p[0].hp=550;h.update(p,1,true);
 assert.equal(h.pose(1,1.05).flash,0);
 assert.ok(h.pose(0,1.05).flash>0);
 assert.equal(h.pose(0,1.05,true).x,0);
 assert.equal(h.pose(0,1.3).flash,0);
 h.update(p,0,false);assert.equal(h.pose(0,0).flash,0);
});
test('splash particles are deterministic, bounded and respect reduced motion',()=>{
 const e={type:'splash',at:2};
 assert.equal(impactParticles(e,1).length,0);
 assert.equal(impactParticles(e,2.2).length,14);
 assert.equal(impactParticles(e,2.2,true).length,4);
 assert.deepEqual(impactParticles(e,2.2),impactParticles(e,2.2));
 assert.equal(impactParticles(e,2.65).length,0);
});
