import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,ARENA_MAPS,canPlayerStep} from '../zodiac-engine.mjs';

function fixture(difficulty='hard',map='glacier',size=1){
 const g=new ZodiacGame({map,teamSize:size,difficulty,random:()=>.4});
 g.start();g.elapsed=2;g.supplies=[];g.items=[];g.lightning=[];
 g.nextSupply=[1000,1000];g.nextLightning=g.nextMonster=g.nextSanta=g.nextCastleShot=1000;
 const p=g.players[0],q=g.players[6];Object.assign(p,{x:3,y:8});Object.assign(q,{x:17,y:8});
 return {g,p,q};
}
function setWater(g,x,y){g.water.set(x+','+y,{x,y,expires:12,electricUntil:10,electric:true})}
for(const difficulty of ['normal','hard']){
 test(difficulty+' avoids electric tile on path to ammunition',()=>{
  const {g,p}=fixture(difficulty);
  setWater(g,4,8);g.supplies=[{x:5,y:8,team:0,at:0,landAt:0,expires:10}];
  g.ai(p);assert.notDeepEqual([p.x,p.y],[4,8]);assert.notDeepEqual([p.x,p.y],[3,8]);
  assert.ok(canPlayerStep(g.map,0,3,8,p.x,p.y,g.elapsed));
 });
 test(difficulty+' escapes a cannon warning before impact',()=>{
  const {g,p}=fixture(difficulty);Object.assign(p,{x:5,y:8});
  g.castleShots=[{team:1,start:1,target:{x:2,y:5,size:6},landed:false}];
  for(let i=0;i<23;i++)g.step(.02,{multiplayer:true,bots:[0],players:{}});
  assert.equal(p.hp,700);
  assert.ok(p.x<2||p.x>=8||p.y<5||p.y>=11);
 });
}
test('hard predicts running enemy, without inventing landing tiles',()=>{
 const {g,p,q}=fixture();p.ammo=1;p.charged=true;
 q.motion={x0:16,y0:8,x1:17,y1:8,at:1.95,duration:.11};
 g.ai(p);assert.equal(g.shots.length,1);
 const shot=g.shots[0];assert.ok(shot.targetX>17);
 assert.ok(g.splashCells(shot,shot.targetX,shot.targetY).some(([x,y])=>x===20&&y===8));
 assert.ok(g.throwTargets(0).some(t=>t.x===shot.targetX&&t.y===shot.targetY));
});
test('hard selects valuable item over nearby undesirable blue item',()=>{
 const {g,p}=fixture();
 g.items=[{x:4,y:8,type:'blue',team:0,at:0,landAt:0,expires:20},{x:3,y:5,type:'cannon',team:0,at:0,landAt:0,expires:20}];
 g.ai(p);assert.equal(p.x,3);assert.equal(p.y,7);
});
test('hard teammates choose separate nearby supplies',()=>{
 const {g,p}=fixture('hard','glacier',2),b=g.players[1];
 Object.assign(b,{x:3,y:8});
 g.supplies=[{x:4,y:8,team:0,at:0,landAt:0,expires:10},{x:2,y:8,team:0,at:0,landAt:0,expires:10}];
 g.ai(p);g.ai(b);
 assert.notEqual(p.x,b.x);assert.equal(p.y,b.y);
});
test('reversed controls still use legal planned movement',()=>{
 const {g,p}=fixture();p.reverseUntil=8;
 g.supplies=[{x:4,y:8,team:0,at:0,landAt:0,expires:10}];
 g.ai(p);assert.equal(p.x,4);
});
test('all nine maps, 12 bots, legal motion and bounded HP',()=>{
 for(const map of ARENA_MAPS){
  let seed=92;const g=new ZodiacGame({map,teamSize:6,difficulty:'hard',random:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)});
  g.start();
  for(let i=0;i<400&&g.state==='running';i++){
   const previous=g.players.map(p=>({x:p.x,y:p.y}));
   g.step(.025,{multiplayer:true,bots:g.players.map(p=>p.id),players:{}});
   for(const p of g.players){
    assert.ok(Number.isFinite(p.hp)&&p.hp>=0&&p.hp<=700);
    assert.ok(g.canOccupy(p.team,p.x,p.y),map+' '+p.id);
    const last=previous[p.id];if(last.x!==p.x||last.y!==p.y)assert.ok(canPlayerStep(map,p.team,last.x,last.y,p.x,p.y,g.elapsed));
   }
  }
 }
});
test('hard allies spread same-charge attacks across distinct targets',()=>{
 const {g,p,q}=fixture('hard','glacier',2),b=g.players[1],r=g.players[7];
 Object.assign(p,{ammo:1,charged:true});Object.assign(b,{x:3,y:8,ammo:1,charged:true});
 Object.assign(q,{x:17,y:8});Object.assign(r,{x:20,y:8});
 g.ai(p);g.ai(b);
 assert.equal(g.shots.length,2);
 const areas=g.shots.map(s=>g.splashCells(s,s.targetX,s.targetY).map(([x,y])=>x+','+y));
 assert.ok(!areas[0].some(i=>areas[1].includes(i)));
});
