import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame} from '../public/zodiac-engine.mjs';
import {ABILITIES,abilityReady,abilityDamage} from '../public/zodiac-abilities.mjs';
for(let character=0;character<12;character++)test('guardian '+character+' ability activation and cooldown',()=>{
 const g=new ZodiacGame({characterChoices:{0:character}});g.start();
 const p=g.players[0];g.elapsed=5;p.hp=500;
 assert.equal(abilityReady(p,4),false);assert.equal(g.useAbility(0),true);
 assert.equal(p.abilityReadyAt,30);assert.equal(g.useAbility(0),false);
 assert.equal(g.events.at(-1).type,'ability');
 if(character===0||character===3||character===6)assert.ok(p.abilitySpeedUntil>5);
 if(character===1||character===11)assert.ok(abilityDamage(p,100,5)<100);
 if(character===2)assert.equal(p.empowerNext,true);
 if(character===4)assert.equal(p.charged,true);
 if(character===5)assert.equal(abilityDamage(p,100,5,true),30);
 if(character===7)assert.equal(p.hp,600);
 if(character===8)assert.equal(p.ammo,3);
 if(character===9)assert.equal(p.scanUntil,10);
 if(character===10)assert.equal(p.guardFactor,.7);
 assert.equal(abilityReady(p,30),true);
});
test('abilities cannot activate outside running or for defeated players',()=>{
 const g=new ZodiacGame();g.elapsed=10;assert.equal(g.useAbility(0),false);
 g.start();g.players[0].hp=0;assert.equal(g.useAbility(0),false);
 assert.equal(ABILITIES.length,12);
});
