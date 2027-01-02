import {ZodiacGame,ARENA_MAPS} from './zodiac-engine.mjs?v=0960';
import {performance} from 'node:perf_hooks';
const quiet={multiplayer:true,bots:Array.from({length:12},(_,i)=>i),players:{}};
function run(map,difficulty){
 let seed=42;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const g=new ZodiacGame({map,difficulty,teamSize:6,random});g.start();
 let shots=0,electric=0,items=0,previous=0;const start=performance.now();
 for(let i=0;i<800&&g.state==='running';i++){
  g.step(.025,quiet);
  for(const e of g.events)if(e.at>previous&&e.at<=g.elapsed){if(e.type==='throw')shots++;if(e.type==='item')items++}
  for(const p of g.players)if(p.hp>0&&g.water.get(p.x+','+p.y)?.electric)electric+=.025;
  previous=g.elapsed;
 }
 return {map,difficulty,shots,items,electric:+electric.toFixed(2),ms:Math.round(performance.now()-start)};
}
for(const map of ['aqua','space','glacier','sky'])for(const difficulty of ['easy','normal','hard'])console.log(JSON.stringify(run(map,difficulty)));
