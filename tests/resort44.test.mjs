import test from 'node:test';
import assert from 'node:assert/strict';
import {stormPhase,RESORT_END} from '../resort-finale.mjs';
import {ZodiacGame} from '../zodiac-engine.mjs';
test('resort: 0.8s approach, 3s discharge including 2s shock',()=>{
 assert.equal(RESORT_END,3.8);
 for(const [age,bolt,shock] of [[-1,false,false],[0,false,false],[.799,false,false],[.8,true,false],[1.799,true,false],[1.8,true,true],[3.799,true,true],[3.8,false,false]]){
  const phase=stormPhase(.5,age);
  assert.equal(phase.bolt,bolt);assert.equal(phase.shock,shock);
 }
 assert.equal(stormPhase(0,-1).water,0);
 assert.equal(stormPhase(1,3.8).water,1);
});
for(const mode of ['solo','multi'])test('resort: '+mode+' preserves result and water through finale',()=>{
 const g=new ZodiacGame({map:'beach',teamSize:6,random:()=>.32});
 g.start();g.elapsed=79.98;
 g.step(.05,mode==='solo'?{}:{multiplayer:true,players:{},bots:[]});
 assert.equal(g.state,'ended');
 const state=()=>JSON.stringify([g.players,g.winner,g.reason,g.elapsed,[...g.water],g.totals()]);
 const original=state();
 for(let n=0;n<=240;n++){stormPhase(1,n/60);g.step(1/60,{})}
 assert.equal(state(),original);
});
