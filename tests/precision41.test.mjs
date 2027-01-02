import test from 'node:test';
import assert from 'node:assert/strict';
import {createChargeInput} from '../charge-input.mjs';
import {joystickVector} from '../mobile-joystick.mjs';
import {ZodiacGame,ARENA_MAPS,chargePower,targetForPower} from '../zodiac-engine.mjs';

function charge(){
 let now=0,result;
 const c=createChargeInput({now:()=>now,eligible:()=>0,fire:(charge,seconds)=>{result=seconds}});
 const set=t=>{now=t};
 return {c,set,result:()=>result};
}

test('charge uses one displayed value per rendered frame, without changing keyboard timing',()=>{
 const {c,set,result}=charge();c.begin('surface');
 set(1130);assert.equal(c.present(),1.13);
 set(1160);assert.equal(c.displayed(),1.13);
 c.release('surface',true);assert.equal(result(),1.13);
 c.begin('keyboard');set(1700);c.present();set(1720);
 c.release('keyboard');assert.equal(result(),.56);
});
test('stale frame, short tap and canceled charge cannot reuse an old shown value',()=>{
 const {c,set,result}=charge();
 c.begin('surface');set(200);c.present();set(290);c.release('surface',true);assert.equal(result(),.29);
 c.begin('surface');set(310);c.release('surface',true);assert.equal(result(),.02);
 c.begin('surface');set(500);c.present();c.cancel();c.begin('surface');set(520);c.release('surface',true);assert.equal(result(),.02);
});
test('mobile release matches last visible landing tile on every map and both teams',()=>{
 for(const map of ARENA_MAPS) {
  const game=new ZodiacGame({map,teamSize:6});game.start();
  for(const p of game.players){
   let targets=game.throwTargets(p.id);
   if(targets.length<2)continue;
   for(let shown=0;shown<2300;shown+=11){
    const {c,set,result}=charge();c.begin('surface');set(shown);c.present();
    const expected=targetForPower(targets,chargePower(c.displayed()));
    set(shown+40);c.release('surface',true);
    assert.deepEqual(targetForPower(targets,chargePower(result())),expected);
   }
  }
 }
});
test('100 diagonal samples produce zero unintended turns after initial direction',()=>{
 let dir=1,changes=0;
 for(let i=0;i<100;i++){
  const next=joystickVector(30+(i%2),30+(1-i%2),36,dir).direction;
  changes+=Number(next!==dir);dir=next;
 }
 assert.equal(changes,0);assert.equal(joystickVector(-40,0,36,dir).direction,3);
});
