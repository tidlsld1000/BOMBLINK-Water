import test from 'node:test';
import assert from 'node:assert/strict';
import {createInputFeedback} from '../public/input-feedback.mjs';
import {ZodiacGame,ARENA_MAPS,DIRECTIONS,canPlayerStep} from '../public/zodiac-engine.mjs';
import {kickMotion} from '../public/guardian-rig.mjs';
for(const map of ARENA_MAPS)test(map+' first frame response, legal direction and no state changes',()=>{
 const g=new ZodiacGame({map,teamSize:6});g.start();g.state='running';
 let time=0,allowed=0,blocked=0;
 const fx=createInputFeedback(()=>time);
 for(const p of g.players){
  const before=JSON.stringify(p);
  DIRECTIONS.forEach(([dx,dy],dir)=>{
   const valid=canPlayerStep(map,p.team,p.x,p.y,p.x+dx,p.y+dy,0);
   fx.direction(p,dir,map,0);
   const visual={moving:false,x:p.x,y:p.y};
   assert.equal(fx.gait(p,visual).moving,valid);
   if(valid){
    allowed++;
    assert.equal(fx.gait(p,visual).dir,dir);
    fx.direction({...p,reverseUntil:1},(dir+2)%4,map,0);
    assert.equal(fx.gait(p,visual).dir,dir);
    time+=161;assert.equal(fx.gait(p,visual),visual);
    fx.direction(p,dir,map,0);fx.direction(p,undefined,map,0);
    assert.equal(fx.gait(p,visual),visual);
    fx.direction(p,dir,map,0);fx.gait(p,{moving:true});
    assert.equal(fx.gait(p,visual),visual);
   }else blocked++;
  });
  assert.equal(JSON.stringify(p),before)
 }
 assert.ok(allowed>0);
});
test('release feedback never repeats on delayed server action and expires',()=>{
 let now=0;const f=createInputFeedback(()=>now),p={id:0,hp:700,ammo:1,throwCd:0};
 f.release(p,2);
 assert.equal(kickMotion(f.phase([],p,2)).active,true);
 const actions=[{owner:0,at:2.2}];
 now=260;assert.equal(f.phase(actions,p,2.21),260/700);
 now=715;assert.equal(f.phase(actions,p,2.7),null);
 now=760;assert.equal(f.phase(actions,p,2.75),null);
 assert.equal(f.phase(actions,p,2.95),null);
 f.release(p,3);assert.equal(f.phase([],p,3),0);
 assert.equal(f.phase([{owner:6,at:3}],{id:6,hp:500},3),0);
 f.clear();assert.equal(f.phase([],p,3),null);
});
test('no kick on cooldown, death or empty ammo; charged throw works',()=>{
 const f=createInputFeedback(()=>1),p={id:0,hp:700,ammo:1,throwCd:0};
 for(const extra of [{throwCd:.2},{hp:0},{ammo:0}]){
  f.release({...p,...extra},0);assert.equal(f.phase([],p,0),null);
 }
 f.release({...p,ammo:0,charged:true},0);assert.equal(f.phase([],p,0),0);
 assert.equal(f.phase([],{...p,hp:0},0),null);
});
