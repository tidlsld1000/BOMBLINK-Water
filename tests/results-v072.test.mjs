import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,DURATION} from '../public/zodiac-engine.mjs';
import {createResultsUI} from '../public/results-ui.mjs';
import {onlineLobbyURL,returnFromResults,createResultsAcknowledgment} from '../public/results-navigation.mjs';
import {createServer} from '../server/index.mjs';
import {WebSocket} from '../vendor/ws/wrapper.mjs';

test('local result dismissal navigates to online lobby, keeping host and entry path',()=>{
 assert.equal(onlineLobbyURL('https://bomblink-water.onrender.com/'),'https://bomblink-water.onrender.com/?online=1');
 assert.equal(onlineLobbyURL('https://example.test/BOMBLINK-Water/water.html?room=AAAAAA#old'),'https://example.test/BOMBLINK-Water/water.html?online=1');
 assert.equal(onlineLobbyURL('http://127.0.0.1:3000/?local=1'),'http://127.0.0.1:3000/?online=1');
 let resets=0,stops=0;const urls=[];
 assert.equal(returnFromResults({online:null,reset:()=>resets++,stop:()=>stops++,location:{href:'https://example.test/',assign:url=>urls.push(url)}}),'lobby');
 assert.deepEqual(urls,['https://example.test/?online=1']);assert.equal(stops,1);assert.equal(resets,0);
});

test('results dialog actual close button invokes navigation once, not the game preparation reset',()=>{
 const fakeNode=()=>({textContent:'',append(){},replaceChildren(){},setAttribute(){},addEventListener(){}});
 const button=fakeNode(),rows=fakeNode(),canvas={getContext:()=>({})};
 let opened=false,closeCount=0;
 const bySelector={canvas,tbody:rows,button,h1:fakeNode(),'.results-reason':fakeNode(),'.results-mvp':fakeNode()};
 const dialog={...fakeNode(),querySelector:k=>bySelector[k],showModal(){opened=true;},close(){opened=false;closeCount++;}};
 const globals=['document','matchMedia','cancelAnimationFrame'];
 const before=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const urls=[];let resetCount=0,stopCount=0;
 try{
  globalThis.document={body:fakeNode(),createElement:tag=>tag==='dialog'?dialog:fakeNode(),addEventListener(){}};
  globalThis.matchMedia=()=>({matches:true});globalThis.cancelAnimationFrame=()=>{};
  const g=new ZodiacGame();g.start();g.state='ended';g.winner=0;g.reason='snowfall';
  const result=createResultsUI({closeLabel:'온라인 대기실로 돌아가기',isSoundEnabled:()=>false,onClose:()=>returnFromResults({
   online:null,reset:()=>resetCount++,stop:()=>stopCount++,location:{href:'https://example.test/',assign:url=>urls.push(url)}
  })});
  result.show(g);assert.equal(result.open,true);assert.equal(opened,true);
  assert.equal(button.textContent,'온라인 대기실로 돌아가기');
  button.onclick();button.onclick();
  assert.equal(result.open,false);assert.equal(opened,false);assert.equal(closeCount,1);
  assert.equal(resetCount,0);assert.equal(stopCount,1);assert.deepEqual(urls,['https://example.test/?online=1']);
 }finally{for(const k of globals){const d=before[k];if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}}
});

test('online result dismissal keeps the same room and resets the local match preview',()=>{
 const calls=[];
 const result=returnFromResults({online:{closeResults:()=>calls.push('ack')},reset:()=>calls.push('reset'),stop:()=>calls.push('stop'),location:{assign:()=>calls.push('navigate')}});
 assert.equal(result,'room');assert.deepEqual(calls,['ack','reset']);
});

test('dismissed end snapshots never reopen ranking after reconnect and next round is independent',()=>{
 const state=createResultsAcknowledgment(),messages=[];
 const send=m=>{messages.push(m);return true;};
 state.onLobby('playing','match1');
 assert.equal(state.onSnapshot('ended','match1',send),false);
 assert.equal(state.close(()=>false),false);assert.equal(state.closed,true);
 state.onLobby('ended','match1');assert.equal(state.closed,true);
 assert.equal(state.onSnapshot('ended','match1',send),true);
 assert.deepEqual(messages,[{type:'resultsClosed',matchId:'match1'}]);
 state.onLobby('lobby',null);assert.equal(state.closed,false);
 assert.equal(state.onSnapshot('ended','match1',send),true);
 state.onLobby('playing','match2');assert.equal(state.onSnapshot('countdown','match2',send),false);
 assert.equal(state.closed,false);assert.equal(state.onSnapshot('ended','match2',send),false);
});

test('one human and eleven AI return to their original room after results, and repeat without reconnecting',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port;
 const ws=new WebSocket(origin.replace('http:','ws:')+'/socket',{origin});
 const inbox=[];
 ws.on('message',raw=>inbox.push(JSON.parse(raw)));
 async function wait(predicate,timeout=3000){
  const start=Date.now();while(Date.now()-start<timeout){
   const index=inbox.findIndex(predicate);
   if(index>=0)return inbox.splice(index,1)[0];
   await new Promise(r=>setTimeout(r,10));
  }throw Error('websocket receive timeout');
 }
 const send=msg=>ws.send(JSON.stringify(msg));
 try{
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  send({type:'create',name:'QA',size:6,team:0});
  const welcome=await wait(m=>m.type==='welcome'),code=welcome.code;
  await wait(m=>m.type==='lobby');
  send({type:'fillBots',value:true});await wait(m=>m.type==='lobby'&&m.ai.length===11);
  for(let round=0;round<2;round++){
   send({type:'ready',value:true});await wait(m=>m.type==='lobby'&&m.members[0].ready);
   send({type:'start'});await wait(m=>m.type==='lobby'&&m.phase==='playing');
   const start=await wait(m=>m.type==='state'&&m.state.state==='countdown');
   assert.equal(start.state.players.filter(p=>p.active).length,12);
   const room=app.rooms.rooms.get(code);assert.equal(room.bots.length,11);
   for(let i=0;i<60;i++)app.rooms.tick(.05);
   assert.equal(room.game.state,'running');
   room.game.elapsed=DURATION;app.rooms.tick(.05);
   const end=await wait(m=>m.type==='state'&&m.state.state==='ended');
   assert.equal(end.state.elapsed,DURATION);
   await wait(m=>m.type==='lobby'&&m.phase==='ended');
   send({type:'resultsClosed',matchId:end.matchId});
   const lobby=await wait(m=>m.type==='lobby'&&m.phase==='lobby');
   assert.equal(lobby.code,code);assert.equal(lobby.members.length,1);
   assert.equal(lobby.ai.length,11);assert.equal(lobby.members[0].ready,false);
   assert.equal(room.game,null);
  }
 }finally{ws.terminate();app.close();}
});
