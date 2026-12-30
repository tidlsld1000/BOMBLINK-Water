import test from 'node:test';
import assert from 'node:assert/strict';
import {createGaitPresenter,guardianMotion,GUARDIAN_GAITS,gaitProfile} from '../public/arena-motion-v057.mjs';
import {GUARDIAN_RIGS,kickMotion,limbAngles,paintRiggedFrame} from '../public/guardian-rig.mjs';
import {actionPhase} from '../public/zodiac-animation.mjs';
import {ZodiacGame,ARENA_MAPS,BASE_MOVE_SECONDS,MAX_HP} from '../public/zodiac-engine.mjs';
import {APP_VERSION} from '../public/version.mjs';
import {readFile} from 'node:fs/promises';
const close=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const actor=(id=6,team=0)=>({id,character:id,team,dir:team?3:1,x:2,y:2,active:true,hp:700,speedUntil:0});
const frame={sheet:{},sx:0,sy:0,sw:92,sh:120};
const canvas=()=>({save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},transform(){}});
test('all twelve original guardians have distinct visual profiles; horse strides and snake has no leg lift',()=>{
 assert.equal(GUARDIAN_GAITS.length,12);
 assert.equal(new Set(GUARDIAN_GAITS.map(x=>x.join(','))).size,12);
 assert.ok(Object.isFrozen(GUARDIAN_GAITS)&&GUARDIAN_GAITS.every(Object.isFrozen));
 assert.ok(gaitProfile(6)[1]>gaitProfile(1)[1]);
 assert.equal(gaitProfile(5)[2],0);
 assert.ok(gaitProfile(3)[3]>gaitProfile(1)[3]);
 assert.equal(GUARDIAN_RIGS.length,12);
});
test('gait cadence for each animal follows cumulative distance, not monitor refresh rate',()=>{
 for(let id=0;id<12;id++){
  const simulate=hz=>{const g=createGaitPresenter(),p=actor(id);g.sample([p],p=>p,0,1/hz,'glacier',true);
   let state;for(let i=1;i<=hz;i++){p.x=2+5*i/hz;state=g.sample([p],p=>p,i/hz,1/hz,'glacier',true).get(id);}return state;};
  const a=simulate(30),b=simulate(60),c=simulate(120);
  close(a.gaitPhase,b.gaitPhase);close(b.gaitPhase,c.gaitPhase);
  close(a.gaitPhase,(5/gaitProfile(id)[0]+id*.193)%1);
  assert.ok(a.gaitWeight>.99&&c.gaitWeight>.99);
 }
});
test('vertical turns preserve last horizontal facing for both teams, without changing movement direction',()=>{
 for(let team=0;team<2;team++){
  const g=createGaitPresenter(),p=actor(6,team);p.dir=team?1:3;
  const v0=g.sample([p],p=>p,0,.016,'glacier',true).get(p.id);
  p.dir=0;p.y-=.12;
  const v1=g.sample([p],p=>p,.016,.016,'glacier',true).get(p.id);
  assert.equal(v1.dir,0);assert.equal(v1.facingDir,v0.facingDir);
  assert.equal(guardianMotion(p,.016,false,false,v1).flip,true);
  p.dir=2;p.y+=.12;
  assert.equal(g.sample([p],p=>p,.032,.016,'glacier',true).get(p.id).facingDir,v0.facingDir);
  p.dir=team?3:1;p.x+=team?-.12:.12;
  const v2=g.sample([p],p=>p,.048,.016,'glacier',true).get(p.id);
  assert.equal(guardianMotion(p,.048,false,false,v2).flip,false);
 }
});
test('realistic short rendering hitch preserves walking, and multi-tile correction reanchors',()=>{
 const g=createGaitPresenter(),p=actor();
 g.sample([p],p=>p,0,.016,'glacier',true);p.x+=1;
 let v=g.sample([p],p=>p,.1,.1,'glacier',true).get(p.id);assert.ok(v.moving);
 p.x+=3;v=g.sample([p],p=>p,.116,.016,'glacier',true).get(p.id);
 assert.equal(v.gaitWeight,0);assert.equal(v.moving,false);
 p.x+=.1;v=g.sample([p],p=>p,.132,.016,'glacier',true).get(p.id);assert.ok(v.moving);
 p.x+=.2;v=g.sample([p],p=>p,.5,.25,'glacier',true).get(p.id);assert.equal(v.gaitWeight,0);
});
test('a stopped or blocked actor settles into idle at 30/60/120 Hz, no phantom steps',()=>{
 for(const hz of [30,60,120]){
  const g=createGaitPresenter(),p=actor();g.sample([p],p=>p,0,1/hz,'glacier',true);
  for(let i=1;i<=hz;i++){p.x+=3/hz;g.sample([p],p=>p,i/hz,1/hz,'glacier',true);}
  for(let i=1;i<=Math.ceil(.45*hz);i++)g.sample([p],p=>p,1+i/hz,1/hz,'glacier',true);
  const v=g.sample([p],p=>p,1.5,1/hz,'glacier',true).get(p.id);
  assert.equal(v.moving,false);assert.equal(guardianMotion(p,1.5,false,false,v).state,'idle');
 }
});
test('map change, new match, death, absent slot, character change and invalid coordinates reset tracks',()=>{
 const g=createGaitPresenter(),p=actor();
 g.sample([p],p=>p,0,.02,'glacier',true);p.x+=.2;
 const sample=(time,map='glacier',active=true)=>g.sample([p],p=>p,time,.02,map,active).get(p.id);
 assert.ok(sample(.02).moving);assert.equal(sample(.04,'beach').gaitWeight,0);
 p.x+=.2;assert.ok(sample(.06,'beach').moving);assert.equal(sample(0,'beach').gaitWeight,0);
 p.x+=.2;assert.ok(sample(.02,'beach').moving);p.hp=0;assert.equal(sample(.03,'beach'),undefined);
 p.hp=700;p.x+=1;assert.equal(sample(.04,'beach').gaitWeight,0);
 g.sample([],p=>p,.05,.02,'beach',true);p.x+=.2;assert.equal(sample(.06,'beach').gaitWeight,0);
 p.x+=.2;assert.ok(sample(.08,'beach').moving);p.character=4;assert.equal(sample(.10,'beach').gaitWeight,0);
 p.x=NaN;assert.equal(sample(.12,'beach'),undefined);p.x=2;assert.equal(sample(.14,'beach').gaitWeight,0);
 p.x+=.2;assert.ok(sample(.16,'beach').moving);assert.equal(sample(.18,'beach',false).gaitWeight,0);
});
test('speed items and abilities use stronger visual run, not changed gameplay speed',()=>{
 const p=actor(),v={moving:true,dir:1,facingDir:1,gaitWeight:1,gaitPhase:.25};
 const walk=guardianMotion(p,1,false,false,v);
 p.speedUntil=2;const run=guardianMotion(p,1,false,false,v);
 assert.equal(walk.state,'walk');assert.equal(run.state,'run');assert.ok(run.bob>walk.bob);
 p.speedUntil=0;p.abilitySpeedUntil=2;assert.equal(guardianMotion(p,1,false,false,v).state,'run');
 assert.equal(BASE_MOVE_SECONDS,.11);assert.equal(MAX_HP,700);
});
test('reduced motion disables kick, charge and run animation while shock stays identifiable',()=>{
 const p=actor(),v={moving:true,dir:1,gaitPhase:.25,gaitWeight:1};
 const reduced=guardianMotion(p,1,false,true,v);
 assert.equal(reduced.state,'idle');assert.equal(reduced.bob,0);assert.equal(reduced.angle,0);
 const shock=guardianMotion(p,1,true,true,v);
 assert.equal(shock.state,'shock');assert.equal(shock.shake,0);assert.equal(shock.bob,0);
 for(const phase of [0,.12,.5,.9,null])for(const charge of [true,false])assert.deepEqual(kickMotion(phase,charge,true),{active:false,extension:0,windup:0,lean:0});
});
test('water and electric action poses use server time, ignore future timestamps, and recover naturally',()=>{
 const actions=[{owner:1,at:1},{owner:2,at:1.1},{owner:1,at:1.5}];
 close(actionPhase(actions,1,1.2),.2/.7);
 assert.equal(actionPhase(actions,1,.99),null);assert.equal(actionPhase(actions,1,2.21),null);
 assert.ok(kickMotion(0).extension>.7);assert.ok(kickMotion(.12).extension>.99);
 assert.equal(kickMotion(.9).active,false);assert.equal(kickMotion(null,true).windup,.48);
 const pose={state:'run',leg:1};
 const mid=limbAngles(6,pose,kickMotion(.5));
 const run=limbAngles(6,pose,null);
 assert.ok(mid.foreLift>0&&mid.foreLift<run.foreLift);
 assert.deepEqual(limbAngles(6,pose,kickMotion(.9)),run);
});
test('snakes retain a coil-only mesh with a distinct tail stride and tail attack',()=>{
 const draws=pose=>{const entries=[],c=canvas();c.drawImage=(...a)=>entries.push(a);c.transform=()=>assert.fail('snake must not use leg/arm mesh');paintRiggedFrame(c,frame,5,100,pose,{kick:pose.kick});return entries;};
 const a=draws({state:'run',leg:1}),b=draws({state:'run',leg:-1}),k=draws({state:'idle',kick:kickMotion(.12)});
 assert.equal(a.length,9);assert.equal(b.length,9);assert.equal(k.length,9);assert.notDeepEqual(a,b);assert.notDeepEqual(a,k);
});
test('dense arm and leg mesh is finite and never folds across all characters, aspect ratios, directions and phases',()=>{
 let transforms=0;
 for(const ratio of [.66,.88,1.1])for(let id=0;id<12;id++)for(const nativeLeft of [true,false])for(let i=-8;i<=8;i++)for(const kick of [null,kickMotion(null,true),kickMotion(0),kickMotion(.12),kickMotion(.5)]){
  const c=canvas();c.transform=(a,b,c,d,e,f)=>{
   assert.ok([a,b,c,d,e,f].every(Number.isFinite));assert.ok(a*d-b*c>0,`fold: ${id} ${ratio} ${i}`);transforms++;
  };
  paintRiggedFrame(c,{...frame,sw:120*ratio},id,100,{state:'run',leg:i/8},{nativeLeft,kick});
 }
 assert.ok(transforms>100000);
});
test('both teams mirror the characters while shock overrides a kick pose',async()=>{
 const original=globalThis.Image;
 globalThis.Image=class {complete=true;naturalWidth=2172;naturalHeight=887;};
 try{
  const {paintCharacter}=await import('../public/character-art.mjs');
  for(const id of [1,2,5,6]){
   for(const team of [0,1]){
    const p=actor(id,team),signs=[],c=canvas();c.scale=x=>signs.push(Math.sign(x));
    const pose=guardianMotion(p,1,true,true,{dir:team?1:3,facingDir:team?1:3});
    assert.ok(paintCharacter(c,p,0,0,75,pose,kickMotion(.12)));
    const nativeLeft=[2,7].includes(id),left=!team;
    assert.equal(signs[0],nativeLeft!==left?-1:1);
   }
  }
 }finally{globalThis.Image=original;}
});
test('gait cache stays warm under twelve-player simultaneous kicks and stays within the original memory budget',async()=>{
 const oldImage=globalThis.Image,oldDocument=globalThis.document;
 globalThis.Image=class {complete=true;naturalWidth=2172;naturalHeight=887;};
 globalThis.document={createElement:()=>({getContext:()=>canvas()})};
 try{
  const {paintCharacter,guardianRigCacheStats}=await import('../public/character-art.mjs?cache-test');
  const c=canvas();
  for(let id=0;id<12;id++)for(let i=-8;i<=8;i++)assert.ok(paintCharacter(c,actor(id),0,0,90,{state:'run',leg:i/8,shake:0,bob:0,angle:0,sx:1,sy:1}));
  assert.equal(guardianRigCacheStats().gait,204);
  for(let id=0;id<12;id++)for(let i=0;i<12;i++)paintCharacter(c,actor(id),0,0,90,{state:'run',leg:(i%9-4)/4,shake:0,bob:0,angle:0,sx:1,sy:1},kickMotion(i/16));
  const stats=guardianRigCacheStats();assert.equal(stats.gait,204);assert.ok(stats.kick>0&&stats.kick<=84);assert.equal(stats.gaitLimit+stats.kickLimit,288);
 }finally{globalThis.Image=oldImage;globalThis.document=oldDocument;}
});
for(const map of ARENA_MAPS)test(map+': visual animation does not mutate authoritative player, movement mask, or damage score',()=>{
 const g=new ZodiacGame({map,teamSize:6});g.start();
 const before=JSON.stringify(g.players),gait=createGaitPresenter();
 const v=gait.sample(g.players,p=>p,0,.016,map,true);
 for(const p of g.players){const pose=guardianMotion(p,0,false,false,v.get(p.id));paintRiggedFrame(canvas(),frame,p.character,90,pose);}
 assert.equal(JSON.stringify(g.players),before);
});
test('both pages and every updated dependency point at one versioned animation path',async()=>{
 assert.equal(APP_VERSION,'0.9.28');
 for(const file of ['index.html','water.html','zodiac-game.mjs','character-art.mjs','character-picker.mjs','multiplayer.mjs','reference-arena.mjs','guardian-rig.mjs']){
  const source=await readFile(new URL('../public/'+file,import.meta.url),'utf8');
  const refs=[...source.matchAll(/(?:arena-motion-v057|guardian-rig|character-art|character-picker|reference-arena|zodiac-animation|multiplayer|version|zodiac-game)\.mjs\?v=(\d+)/g)];
  assert.ok(refs.length,file);for(const m of refs)assert.equal(m[1],/^(multiplayer|version|zodiac-game)\.mjs/.test(m[0])?'0928':'0926',file);
 }
});
