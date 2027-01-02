import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms,RESULTS_RETRY_MS} from '../cloud-rooms.mjs';
import {session} from '../cloud-session.mjs';
import {ARENA_MAPS} from '../zodiac-engine.mjs';
import {simulateRound,profiles} from '../network59-bench.mjs';
import {createQaMetrics} from '../qa-metrics.mjs';
const peer=()=>({readyState:1,bufferedAmount:0,messages:[],send(raw){this.messages.push(JSON.parse(raw));}});
test('final retries are throttled, pending-only, skip congested peers and stop after lobby',()=>{
 const rooms=new Rooms(),a=peer(),b=peer(),room=rooms.create(a,{name:'host',size:1,map:'sky'});
 rooms.add(room,b,{name:'guest'});for(const m of room.members)rooms.ready(room,m,true);rooms.start(room,room.members[0],false);
 room.game.state='running';room.game.elapsed=room.game.duration-.025;rooms.tick(.025);
 const at=room.lastResultRetry,id=room.matchId;
 assert.equal(room.phase,'ended');rooms.resultsClosed(room,room.members[0],id);
 a.messages=[];b.messages=[];assert.equal(rooms.retryResults(room,at+RESULTS_RETRY_MS-1),false);
 b.bufferedAmount=8192;assert.equal(rooms.retryResults(room,at+RESULTS_RETRY_MS),false);
 b.bufferedAmount=0;assert.equal(rooms.retryResults(room,at+2*RESULTS_RETRY_MS),true);
 assert.deepEqual(b.messages.map(x=>x.type),['lobby','state']);assert.equal(a.messages.length,0);
 assert.equal(b.messages[1].state.state,'ended');rooms.resultsClosed(room,room.members[1],id);
 assert.equal(room.phase,'lobby');assert.equal(rooms.retryResults(room,at+3*RESULTS_RETRY_MS),false);
});
test('ping repairs missed start/return lobby messages without adding messages for matching phase',async()=>{
 const rooms=new Rooms(),ws=peer(),room=rooms.create(ws,{name:'host',size:1,map:'space'}),m=room.members[0];
 const c=session(rooms,ws,true,{room,member:m});ws.messages=[];
 await c.receive(JSON.stringify({type:'ping',id:1,lobbyPhase:'ended',lobbyMatchId:'old'}));
 assert.deepEqual(ws.messages.map(x=>x.type),['pong','lobby']);assert.equal(ws.messages[1].phase,'lobby');
 ws.messages=[];await c.receive(JSON.stringify({type:'ping',id:2,lobbyPhase:'lobby',lobbyMatchId:null}));
 assert.deepEqual(ws.messages.map(x=>x.type),['pong']);
});
for(const map of ARENA_MAPS)test(map+' — full 12-player impairment trials with authoritative ending',()=>{
 for(const profile of profiles){const r=simulateRound(map,profile);assert.equal(r.finalAgreement,12);assert.ok(r.returnMs<15000);
  if(profile.lossEvery){assert.ok(r.stateDropped>0);assert.equal(r.terminalDropped,3);assert.equal(r.ackDropped,1);}
  if(profile.outage){assert.ok(r.staleObserved>0);}
 }
});
test('QA counts each real guest ping once and reports stale time without identifying information',()=>{
 const q=createQaMetrics(),s={map:'space',mode:'multi',state:'running',duration:70,elapsed:1,drawn:true,paintMs:4};
 q.sample({...s,now:0,network:{transport:'host-local',status:'live',rtt:null}});
 for(let i=1;i<=4;i++)q.sample({...s,now:i*100,network:{transport:'relay',status:i>=3?'stale':'live',rtt:{seq:i<3?1:2,at:i<3?100:300,ms:i<3?70:150},token:'secret'}});
 q.sample({...s,state:'ended',now:500,elapsed:2});
 const report=q.report(),net=report.rounds[0].network;
 assert.equal(net.rttSamples,2);assert.equal(net.rttP50Ms,70);assert.equal(net.rttP95Ms,150);assert.equal(net.staleOrWaitingSeconds,.2);
 assert.deepEqual(net.transports,['host-local','relay']);assert.ok(!JSON.stringify(report).includes('secret'));
});

import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {createResultsAcknowledgment} from '../results-navigation.mjs';
import {setTimeout as wait} from 'node:timers/promises';
async function until(fn,ms=12000){const end=performance.now()+ms;while(!fn()){assert.ok(performance.now()<end,'local relay timeout');await wait(10);}}
test('12 encrypted local relay clients recover a discarded final and a discarded return lobby',async t=>{
 const sockets=Array.from({length:12},(_,i)=>{
  const s=new CloudSocket(TabBus,null),ack=createResultsAcknowledgment();
  s.post=(type,data={})=>s.send(JSON.stringify({type,...data}));
  s.phase=null;s.mid=null;s.final=null;s.lostFinal=false;s.lostLobby=false;
  s.onmessage=e=>{
   const m=JSON.parse(e.data);
   if(m.type==='welcome')s.welcome=m;
   if(m.type==='lobby'){
    if(i===8&&m.phase==='lobby'&&s.final&&!s.lostLobby){s.lostLobby=true;return;}
    s.phase=m.phase;s.mid=m.matchId;ack.onLobby(m.phase,m.matchId,m.results?.closed?.includes(s.welcome?.id));
   }
   if(m.type==='state'&&m.state.state==='ended'){
    if([2,8,11].includes(i)&&!s.lostFinal){s.lostFinal=true;return;}
    if(ack.onSnapshot('ended',m.matchId,x=>s.post(x.type,x)))return;
    s.final=m.state;ack.close(x=>s.post(x.type,x));
   }
  };t.after(()=>s.close());return s;
 });
 await until(()=>sockets.every(s=>s.readyState===1));
 const host=sockets[0];host.post('create',{name:'host',size:6,map:'volcano'});await until(()=>host.welcome);
 for(let i=1;i<12;i++){sockets[i].post('join',{name:'p'+i,code:host.welcome.code});await until(()=>sockets[i].welcome);}
 const room=host.host.room;clearInterval(host.tick);
 for(const m of room.members)host.rooms.ready(room,m,true);
 host.rooms.start(room,room.members[0],false);
 await until(()=>sockets.every(s=>s.phase==='playing'));
 const g=room.game;g.state='running';g.elapsed=g.duration-.025;host.rooms.tick(.025);
 await until(()=>sockets.filter(s=>s.final).length===9&&sockets.filter(s=>s.lostFinal).length===3);
 await until(()=>room.resultsSeen.size===9);
 await until(()=>room.members.filter(m=>!room.resultsSeen.has(m.id)).every(m=>m.ws.bufferedAmount<8192));
 assert.ok(host.rooms.retryResults(room,room.lastResultRetry+RESULTS_RETRY_MS));
 await until(()=>sockets.every(s=>s.final)&&room.phase==='lobby'&&sockets[8].lostLobby);
 assert.ok(sockets.every(s=>s.final.elapsed===g.duration&&s.final.winner===g.winner));
 assert.equal(sockets[8].phase,'ended');
 sockets[8].post('ping',{id:123,lobbyPhase:sockets[8].phase,lobbyMatchId:sockets[8].mid});
 await until(()=>sockets.every(s=>s.phase==='lobby'));
});
