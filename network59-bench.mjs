// Deterministic host-to-client impairment harness; NO real Internet RTT.
// Actual game engine, roster encoding, result acknowledgement and lobby repair.
import {Rooms,RESULTS_RETRY_MS} from './cloud-rooms.mjs';
import {ARENA_MAPS} from './zodiac-engine.mjs';
import {createResultsAcknowledgment} from './results-navigation.mjs';
import {createMatchHealth} from './connection-health.mjs';
import {decodeRoster} from './roster-wire.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export const profiles=[
 {name:'normal',delay:35,jitter:20,lossEvery:0,outage:false},
 {name:'jitter-loss',delay:90,jitter:100,lossEvery:10,outage:false},
 {name:'severe',delay:160,jitter:90,lossEvery:4,outage:true}
];
export function simulateRound(map,profile){
 let now=0,serial=0,seed=981,room,expected=null,roundId,endVirtual=null,epoch=null;
 let stateDropped=0,terminalDropped=0,ackDropped=0,staleObserved=0,oldFrames=0;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rooms=new Rooms(),peers=Array.from({length:12},(_,id)=>{
  const peer={id,seq:0,last:0,queue:[],phase:null,mid:null,received:null,closed:false,firstTerminal:true,firstAck:true,
   runningFrames:0,ack:createResultsAcknowledgment(),health:createMatchHealth()};
  peer.ws={readyState:1,bufferedAmount:0,fastPlay:true,sharedTables:true,relay:true,send(raw){
   const m=JSON.parse(raw);
   if(!['state','lobby'].includes(m.type))return;
   const n=++peer.seq;
   if(m.type==='state'&&m.state.state==='running'){
    if(profile.lossEvery&&++peer.runningFrames%profile.lossEvery===0 || profile.outage&&id===9&&now>=10000&&now<13000){stateDropped++;return;}
   }
   if(m.type==='state'&&m.state.state==='ended'&&profile.lossEvery&&[2,8,11].includes(id)&&peer.firstTerminal){
    peer.firstTerminal=false;terminalDropped++;return;
   }
   peer.queue.push({at:now+profile.delay+Math.floor(rand()*profile.jitter),n,m,serial:++serial});
  }};
  return peer;
 });
 room=rooms.create(peers[0].ws,{name:'host',size:6,map});
 for(let i=1;i<12;i++)rooms.add(room,peers[i].ws,{name:'p'+i,team:i<6?0:1});
 const members=room.members;
 function deliver(){
  for(const p of peers){
   p.queue.sort((a,b)=>a.at-b.at||a.serial-b.serial);
   while(p.queue.length&&p.queue[0].at<=now){
    const {m,n}=p.queue.shift();if(n<=p.last){oldFrames++;continue;}p.last=n;
    if(m.type==='lobby'){p.phase=m.phase;p.mid=m.matchId;p.ack.onLobby(m.phase,m.matchId,m.results?.closed?.includes(p.id));continue;}
    const ack=()=>{
     if(profile.lossEvery&&p.id===4&&p.firstAck){p.firstAck=false;ackDropped++;return false;}
     return rooms.resultsClosed(room,members[p.id],m.matchId);
    };
    if(p.ack.onSnapshot(m.state.state,m.matchId,ack))continue;
    const fresh=p.health.receiveFrame(m.matchId,now,m.state);
    if(fresh==='old')continue;
    if(m.state.state==='ended'){
     decodeRoster(m);p.received=m.state;p.ack.close(ack);p.closed=true;
    }
   }
   if(p.phase==='playing'&&p.health.status(p.mid,now)==='stale')staleObserved++;
  }
 }
 for(const m of members)rooms.ready(room,m,true);
 rooms.start(room,members[0],false);roundId=room.matchId;
 const game=room.game;game.state='running';game.countdown=0;
 game.random=rand;
 for(let tick=0;tick<Math.ceil((game.duration+1)*4)&&room.phase==='playing';tick++){
  now=tick*250;deliver();
  if(tick%8===0)for(const p of peers){const member=members[p.id];member.lastContact=Date.now();rooms.repairLobby(room,member,p.phase,p.mid);}
  if(tick===20){game.players[0].ammo=1;rooms.input(room,members[0],{type:'throw',power:.65,matchId:roundId});}
  rooms.tick(.25);
  if(room.phase==='playing')rooms.snapshot(room,{periodic:true,now});
 }
 assert.equal(room.phase,'ended');assert.equal(game.elapsed,game.duration);
 endVirtual=now;epoch=room.lastResultRetry;
 expected={winner:game.winner,reason:game.reason,elapsed:game.elapsed,hp:game.players.map(p=>p.hp),damage:game.players.map(p=>p.damageDealt)};
 for(let i=0;i<60;i++){
  now=endVirtual+i*250;deliver();
  if(room.phase==='ended')rooms.retryResults(room,epoch+i*250);
  if(i%8===0)for(const p of peers)rooms.repairLobby(room,members[p.id],p.phase,p.mid);
  if(room.phase==='lobby'&&peers.every(p=>p.phase==='lobby'))break;
 }
 assert.equal(room.phase,'lobby');assert.ok(peers.every(p=>p.phase==='lobby'&&p.received));
 for(const {received:s} of peers){
  assert.deepEqual({winner:s.winner,reason:s.reason,elapsed:s.elapsed,hp:s.players.map(p=>p.hp),damage:s.players.map(p=>p.damageDealt)},expected);
 }
 return {map,profile:profile.name,players:12,duration:game.duration,stateDropped,terminalDropped,ackDropped,reorderedDiscarded:oldFrames,staleObserved,finalAgreement:12,returnMs:now-endVirtual};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const results=[];
 for(const map of ARENA_MAPS)for(const profile of profiles)results.push(simulateRound(map,profile));
 console.log(JSON.stringify({simulated:true,stepMs:250,rounds:results.length,players:results.length*12,results},null,2));
}
