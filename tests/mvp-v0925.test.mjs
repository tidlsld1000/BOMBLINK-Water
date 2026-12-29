import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,ARENA_MAPS,key,MAX_HP} from '../public/zodiac-engine.mjs';
import {rankResults,formatScore,scoreValue,winnerForTotals} from '../public/match-results.mjs';
import {createResultsUI} from '../public/results-ui.mjs';
import {saveResult,readHistory} from '../public/player-history.mjs';
import {Rooms} from '../server/rooms.mjs';
import {packWater,unpackWater} from '../public/snapshot-water.mjs';
const control={multiplayer:true,players:{},bots:[]};
const quiet=(map='glacier',size=2)=>{
 const g=new ZodiacGame({map,teamSize:size,random:()=>.5});g.start();
 g.nextCastleShot=g.nextSanta=g.nextMonster=g.nextLightning=Infinity;g.nextSupply=[Infinity,Infinity];g.supplies=[];return g;
};
const equalHP=(a,b)=>assert.equal(scoreValue(a),scoreValue(b));
for(const map of ARENA_MAPS)test(map+': overlapping normal water retains electric source and awards real damage to original owner',()=>{
 const g=quiet(map),victim=g.players[6];
 victim.x=15;victim.y=9;
 g.impact({team:0,owner:0,charge:true,size:2},15,9);
 g.elapsed=1;
 g.impact({team:0,owner:1,charge:false,size:2},15,9);
 assert.equal(g.water.get(key(15,9)).electricOwner,0);
 assert.equal(g.water.get(key(15,9)).electricUntil,5);
 // Extending ordinary water must carry the existing owner onto neighboring new cells.
 g.impact({team:0,owner:1,charge:false,size:2},17,9);
 assert.equal(g.water.get(key(18,9)).electricOwner,0);
 const wire=unpackWater(packWater(g.water),1);
 assert.equal(wire.get(key(18,9)).electricOwner,0);
 g.step(.025,control);equalHP(g.players[0].damageDealt,.75);equalHP(victim.hp,699.25);
 assert.equal(g.players[1].damageDealt,0);
});
test('a newly charged splash extends deadline and takes ownership; normal water never steals it',()=>{
 const g=quiet();
 g.impact({team:0,owner:0,charge:true,size:2},15,9);
 g.elapsed=2;
 g.impact({team:0,owner:1,charge:true,size:2},16,9);
 assert.equal(g.water.get(key(15,9)).electricUntil,7);
 assert.equal(g.water.get(key(15,9)).electricOwner,1);
 g.impact({team:0,owner:0,charge:false,size:2},16,9);
 assert.equal(g.water.get(key(15,9)).electricOwner,1);
 // Same-tick charged impact is a fresh application, preserving existing order rule.
 g.impact({team:0,owner:0,charge:true,size:2},15,9);
 assert.equal(g.water.get(key(15,9)).electricOwner,0);
});
test('joining separate equal-deadline pools with plain water is deterministic and does not propagate across dry gaps',()=>{
 const g=quiet();
 const add=(x,owner)=>g.water.set(key(x,9),{x,y:9,expires:15,electricUntil:5,electric:true,electricOwner:owner});
 add(14,1);add(17,0);add(21,0);
 const make=(x)=>g.water.set(key(x,9),{x,y:9,expires:15,electricUntil:0,electric:false});
 make(15);make(16);
 g.energize([[16,9],[15,9]],0,0);
 for(const x of [14,15,16,17])assert.equal(g.water.get(key(x,9)).electricOwner,1);
 assert.equal(g.water.get(key(21,9)).electricOwner,0);
});
test('expired electricity is not reactivated by plain water and dry cells have no new owner metadata',()=>{
 const g=quiet();g.impact({team:0,owner:0,charge:true,size:2},15,9);g.elapsed=6;
 g.impact({team:0,owner:1,charge:false,size:2},15,9);
 assert.equal(g.water.get(key(15,9)).electric,false);
 g.impact({team:0,owner:1,charge:false,size:2},18,2);
 assert.equal(g.water.get(key(18,2)).electricOwner,undefined);
 assert.equal(packWater(g.water).find(a=>a[0]===18&&a[1]===2).length,5);
});
test('rank fractional HP accurately, with real shared MVP, no false zero and stable ID order',()=>{
 const rows=rankResults([
 {id:0,active:true,damageDealt:10.2},{id:6,active:true,damageDealt:10.4},
 {id:1,active:true,damageDealt:10.400000000000002},{id:7,active:true,damageDealt:.225},
 {id:2,active:true,damageDealt:0},{id:3,active:false,damageDealt:999}]);
 assert.deepEqual(rows.map(r=>[r.id,r.damage,r.rank,r.mvp]),[[1,10.4,1,true],[6,10.4,1,true],[0,10.2,3,false],[7,.225,4,false],[2,0,5,false]]);
 assert.equal(rankResults([{id:0,active:true,damageDealt:.225}])[0].mvp,true);
 assert.equal(rankResults([{id:0,active:true,damageDealt:0}])[0].mvp,false);
 assert.equal(formatScore(.225),'0.225');assert.equal(formatScore(1000.14625),'1,000.14625');
});
test('invalid, negative or non-finite score values cannot earn MVP',()=>{
 assert.deepEqual(rankResults([NaN,Infinity,-100,undefined].map((damageDealt,id)=>({id,active:true,damageDealt}))).map(x=>[x.damage,x.rank,x.mvp]),Array(4).fill([0,1,false]));
});
test('actual HP removed accounts for mitigation, overkill, death, and inactive sources',()=>{
 const g=quiet(),v=g.players[6],a=g.players[0],inactive=g.players[2];
 v.electricGuardUntil=4;v.guardUntil=4;v.guardFactor=.65;
 equalHP(g.damage(v,.75,0,true),.14625);equalHP(a.damageDealt,.14625);
 v.hp=2;equalHP(g.damage(v,100,0),2);assert.equal(v.hp,0);
 assert.equal(g.damage(v,100,0),0);equalHP(a.damageDealt,2.14625);
 const other=g.players[7];g.damage(other,10,inactive.id);assert.equal(inactive.damageDealt,0);
 g.damage(other,10,6);g.damage(other,10,null);assert.equal(g.players[6].damageDealt,0);
 // A defeated active actor's already-launched charge remains credited.
 a.hp=0;g.damage(other,10,a.id);equalHP(a.damageDealt,12.14625);
});
test('healing allows additional actual damage without capping a score at starting HP',()=>{
 const g=quiet('glacier',1),a=g.players[0],v=g.players[6];v.character=7;
 g.damage(v,650,0);g.elapsed=5;assert.equal(g.useAbility(6),true);assert.equal(v.hp,150);
 g.damage(v,500,0);assert.equal(a.damageDealt,800);assert.equal(v.hp,0);
});
test('personal cannon credits actual HP of each enemy; automatic castle cannon credits no individual',()=>{
 const g=quiet(),a=g.players[0];g.players[6].hp=20;g.players[7].hp=700;
 g.applyItem(a,'cannon');assert.equal(a.damageDealt,170);
 const opponent=g.players[7];opponent.x=15;opponent.y=9;
 g.castleShots=[{team:0,start:0,target:{x:13,y:7,size:6},landed:false}];
 g.elapsed=1.49;g.step(.025,control);assert.equal(opponent.hp,400);
 assert.equal(a.damageDealt,170);
});
for(const map of ARENA_MAPS)test(map+': timeout uses precise team totals and eliminates floating point phantom winners',()=>{
 const g=quiet(map,1);g.damage(g.players[0],.1,6);g.damage(g.players[0],.2,6);g.damage(g.players[6],.3,0);
 assert.equal(winnerForTotals(...g.totals()),null);
 g.elapsed=g.duration-.025;g.step(.025,control);
 assert.equal(g.state,'ended');assert.equal(g.reason,'snowfall');assert.equal(g.winner,null);
 assert.equal(winnerForTotals(699.7,699.700001),1);
});
test('elimination ends with authoritative team winner independently of MVP and reset zeros statistics',()=>{
 const g=quiet('candy',1);g.players[0].hp=50;
 g.damage(g.players[6],650,0);g.damage(g.players[0],100,6);g.step(.025,control);
 assert.equal(g.reason,'elimination');assert.equal(g.winner,1);
 assert.equal(rankResults(g.players)[0].id,0); // losing side can still be highest damage.
 g.reset();assert.equal(g.winner,null);assert.ok(g.players.every(p=>p.damageDealt===0));assert.equal(rankResults(g.players).filter(p=>p.mvp).length,0);
});
test('history stores exactly the displayed fractional score and dedupes without changing prior records',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const g=quiet('beach',1);g.players[0].damageDealt=.225;g.winner=0;
 const h=saveResult(storage,g,'round-1');assert.equal(h.matches[0].damage,.225);
 g.players[0].damageDealt=10.4;saveResult(storage,g,'round-1');assert.equal(readHistory(storage).matches[0].damage,.225);
 saveResult(storage,g,'round-2');assert.deepEqual(readHistory(storage).matches.map(x=>x.damage),[10.4,.225]);
});
test('all twelve final snapshots share scores, include departed players, preserve them on resume and clear on rematch',()=>{
 const socket=()=>({readyState:1,bufferedAmount:0,messages:[],send(v){this.messages.push(JSON.parse(v));},close(){this.readyState=3;}});
 const rooms=new Rooms(),sockets=Array.from({length:12},socket);
 const room=rooms.create(sockets[0],{name:'P0',size:6,character:0});
 for(let i=1;i<12;i++)rooms.join(sockets[i],{code:room.code,name:'P'+i,team:i<6?0:1,character:i});
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],false);
 const g=room.game;g.start();g.state='running';g.nextCastleShot=g.nextSanta=g.nextMonster=g.nextLightning=Infinity;g.nextSupply=[Infinity,Infinity];g.supplies=[];
 g.damage(g.players[6],10.4,0);g.damage(g.players[0],10.4,6);g.damage(g.players[7],.225,1);
 const oldId=room.matchId,departed=room.members.find(m=>m.id===1);rooms.leave(room,departed);
 // Already-earned damage stays with the original active roster participant.
 g.elapsed=g.duration-.025;rooms.tick(.025);
 assert.equal(room.phase,'ended');
 const final=sockets.filter((_,i)=>i!==1).map(ws=>ws.messages.filter(m=>m.type==='state'&&m.matchId===oldId&&m.state.state==='ended').at(-1));
 assert.ok(final.every(Boolean));
 const expected=rankResults(final[0].state.players);
 assert.equal(expected.length,12);assert.equal(expected.find(r=>r.id===1).name,'P1');assert.ok(expected.find(r=>r.id===1).damage>0);
 for(const msg of final)assert.deepEqual(rankResults(msg.state.players),expected);
 const resume=socket(),member=room.members.find(m=>m.id===6);rooms.resume(resume,{code:room.code,token:member.token});
 assert.deepEqual(rankResults(resume.messages.filter(m=>m.type==='state'&&m.state.state==='ended').at(-1).state.players),expected);
 for(const m of [...room.members])rooms.resultsClosed(room,m,oldId);
 assert.equal(room.phase,'lobby');
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],true);assert.notEqual(room.matchId,oldId);
 assert.ok(room.game.players.every(p=>p.damageDealt===0));
});
test('actual results UI shows exact fractional joint MVP, names, competition ranks and zero-result message',()=>{
 const fields={},prior=Object.getOwnPropertyDescriptors(globalThis);
 const fake=()=>({textContent:'',children:[],className:'',append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},setAttribute(){},addEventListener(){}});
 const dialog={...fake(),showModal(){},close(){},querySelector(s){return fields[s]??=fake();}};
 fields.canvas={getContext:()=>({})};
 try{
  Object.defineProperty(globalThis,'document',{configurable:true,value:{body:fake(),createElement:t=>t==='dialog'?dialog:fake(),addEventListener(){}}});
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true})});
  Object.defineProperty(globalThis,'cancelAnimationFrame',{configurable:true,value:()=>{}});
  const g=quiet();g.winner=1;g.reason='snowfall';g.players[0].displayName='A';g.players[6].displayName='B';g.players[0].damageDealt=10.4;g.players[6].damageDealt=10.4;g.players[1].damageDealt=.225;
  const ui=createResultsUI({onClose:()=>{},isSoundEnabled:()=>false,online:true});ui.show(g,'m1');
  assert.equal(fields.h1.textContent,'그린 팀 승리');
  assert.equal(fields['.results-mvp'].textContent,'🏆 공동 MVP · A, B · 10.4 데미지');
  assert.deepEqual(fields.tbody.children.map(row=>row.children.map(c=>c.textContent)),[['1위','A ★','블루','10.4'],['1위','B ★','그린','10.4'],['3위',g.players[1].name,'블루','0.225'],['4위',g.players[7].name,'그린','0']]);
  ui.dismiss();g.reset();g.winner=null;ui.show(g,'m2');
  assert.equal(fields.h1.textContent,'무승부');assert.equal(fields['.results-mvp'].textContent,'이번 경기에는 기록된 데미지가 없습니다.');
  assert.equal(fields.tbody.children.filter(row=>row.className==='result-mvp-row').length,0);ui.dismiss();
 }finally{for(const k of ['document','matchMedia','cancelAnimationFrame']){if(prior[k])Object.defineProperty(globalThis,k,prior[k]);else delete globalThis[k];}}
});
