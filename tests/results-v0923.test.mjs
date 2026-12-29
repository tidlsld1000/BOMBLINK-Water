import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms,RESULTS_WAIT_MS} from '../server/rooms.mjs';
import {createServer} from '../server/index.mjs';
import {createResultsAcknowledgment} from '../public/results-navigation.mjs';
import {createResultsUI} from '../public/results-ui.mjs';
import {saveResult,historySummary} from '../public/player-history.mjs';
import {ZodiacGame,durationForMap} from '../public/zodiac-engine.mjs';
import WebSocket from '../vendor/ws/wrapper.mjs';
const fake=()=>({readyState:1,bufferedAmount:0,messages:[],send(s){this.messages.push(JSON.parse(s));}});
function start(rooms,room){
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members.find(m=>m.id===room.host),false);
}
function finish(rooms,room){
 room.game.start();for(let i=0;i<61;i++)rooms.tick(.05);
 room.game.elapsed=durationForMap(room.map);rooms.tick(.05);
 assert.equal(room.phase,'ended');return room.matchId;
}
test('round identifiers protect the next match against stale or missing result acknowledgments',()=>{
 const rooms=new Rooms(),a=fake(),b=fake(),room=rooms.create(a,{name:'A'});
 rooms.join(b,{code:room.code,name:'B'});start(rooms,room);
 const one=finish(rooms,room);
 assert.equal(a.messages.find(m=>m.type==='state').matchId,one);
 assert.equal(rooms.resultsClosed(room,room.members[0],one),true);
 assert.equal(rooms.resultsClosed(room,room.members[0],one),true);
 assert.equal(room.resultsSeen.size,1);
 assert.equal(rooms.resultsClosed(room,room.members[1],undefined),false);
 assert.equal(rooms.resultsClosed(room,room.members[1],one),true);assert.equal(room.phase,'lobby');
 start(rooms,room);const two=finish(rooms,room);assert.notEqual(two,one);
 assert.equal(rooms.resultsClosed(room,room.members[0],one),false);
 assert.equal(rooms.rematch(room,room.members[0],one),false);
 assert.equal(room.resultsSeen.size,0);assert.equal(room.phase,'ended');
 for(const m of room.members)rooms.resultsClosed(room,m,two);
 assert.equal(room.phase,'lobby');assert.equal(room.matchId,null);
});
test('unresponsive result viewers cannot indefinitely block the same room; 60s deadline is enforced once',()=>{
 const rooms=new Rooms(),a=fake(),b=fake(),room=rooms.create(a,{name:'A'});
 rooms.join(b,{code:room.code,name:'B'});start(rooms,room);
 const before=Date.now(),id=finish(rooms,room);
 assert.ok(room.resultsDeadline>=before+RESULTS_WAIT_MS);
 assert.ok(room.resultsDeadline<=Date.now()+RESULTS_WAIT_MS);
 const deadline=room.resultsDeadline;
 rooms.resultsClosed(room,room.members[0],id);
 assert.equal(rooms.finishResultsIfReady(room,deadline-1),false);
 b.bufferedAmount=300000;
 assert.equal(rooms.finishResultsIfReady(room,deadline),true);
 assert.equal(b.messages.at(-1).phase,'lobby');assert.equal(b.messages.at(-1).matchId,null);
 assert.equal(rooms.finishResultsIfReady(room,deadline+1),false);
 assert.equal(room.game,null);assert.ok(room.members.every(m=>!m.ready&&m.dir===null));
 assert.equal(room.members.length,2);
});
test('persisted dismissal across refresh and authoritative confirmation prevent duplicate results',()=>{
 const saved=[];const first=createResultsAcknowledgment({persist:id=>saved.push(id)});
 first.onLobby('playing','one');first.close(()=>false);assert.equal(saved.at(-1),'one');
 const refresh=createResultsAcknowledgment({closedMatchId:saved.at(-1),persist:id=>saved.push(id)});
 refresh.onLobby('ended','one');
 const sent=[];assert.equal(refresh.onSnapshot('ended','one',m=>{sent.push(m);return true;}),true);
 assert.deepEqual(sent,[{type:'resultsClosed',matchId:'one'}]);
 const noStorage=createResultsAcknowledgment();
 noStorage.onLobby('ended','one',true);assert.equal(noStorage.closed,true);
 refresh.onLobby('lobby',null);assert.equal(saved.at(-1),null);
 refresh.onLobby('playing','two');
 assert.equal(refresh.onSnapshot('ended','one',()=>assert.fail('stale acknowledgment')),true);
 assert.equal(refresh.onSnapshot('countdown','two',()=>true),false);
 assert.equal(refresh.onSnapshot('ended','two',()=>true),false);
});
test('result history is idempotent per server-issued match ID even across page reload',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const game=new ZodiacGame();game.start();game.state='ended';game.winner=0;
 assert.equal(historySummary(saveResult(storage,game,'online1')).matches,1);
 assert.equal(historySummary(saveResult(storage,game,'online1')).matches,1);
 assert.equal(historySummary(saveResult(storage,game,'online2')).matches,2);
});
test('server-driven result dialog dismissal does not echo a stale close or affect next result',()=>{
 const fakeNode=()=>({textContent:'',append(){},replaceChildren(){},setAttribute(){},addEventListener(){}});
 const button=fakeNode(),canvas={getContext:()=>({})},nodes={canvas,tbody:fakeNode(),button,h1:fakeNode(),'.results-reason':fakeNode(),'.results-mvp':fakeNode(),'.results-content':fakeNode()};
 let closed=0,callbacks=0;
 const dialog={...fakeNode(),querySelector:k=>nodes[k],showModal(){},close(){closed++;}};
 const globals=['document','matchMedia','cancelAnimationFrame'];
 const prior=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 try{
  globalThis.document={body:fakeNode(),createElement:t=>t==='dialog'?dialog:fakeNode(),addEventListener(){}};
  globalThis.matchMedia=()=>({matches:true});globalThis.cancelAnimationFrame=()=>{};
  const game=new ZodiacGame();game.start();game.state='ended';game.winner=0;
  const ui=createResultsUI({onClose:()=>callbacks++,isSoundEnabled:()=>false,online:true});
  ui.show(game,'one');assert.equal(ui.open,true);ui.dismiss();ui.dismiss();button.onclick();
  assert.equal(callbacks,0);assert.equal(closed,1);assert.equal(ui.open,false);
  ui.show(game,'two');button.onclick();assert.equal(callbacks,1);assert.equal(closed,2);
 }finally{for(const k of globals){if(prior[k])Object.defineProperty(globalThis,k,prior[k]);else delete globalThis[k];}}
});
test('twelve real sockets, reconnect during results, stale confirmation, and two rounds in same room',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port,clients=[];
 async function open(){
  const ws=new WebSocket(origin.replace('http:','ws:')+'/socket',{origin}),inbox=[];clients.push(ws);
  ws.on('message',raw=>inbox.push(JSON.parse(raw)));ws.on('error',()=>{});
  await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});
  return {ws,send:msg=>ws.send(JSON.stringify(msg)),wait:async predicate=>{
   const until=Date.now()+6000;while(Date.now()<until){const i=inbox.findIndex(predicate);if(i>=0)return inbox.splice(0,i+1).at(-1);await new Promise(r=>setTimeout(r,5));}
   throw Error('timed out waiting for room message');
  }};
 }
 try{
  const players=await Promise.all(Array.from({length:12},open));
  players[0].send({type:'create',name:'P0',size:6,character:0,map:'beach'});
  const host=await players[0].wait(m=>m.type==='welcome'),code=host.code;
  const identities=[host];
  for(let i=1;i<12;i++){players[i].send({type:'join',name:'P'+i,code,team:i<6?0:1,character:i});identities.push(await players[i].wait(m=>m.type==='welcome'));}
  const room=app.rooms.rooms.get(code);assert.equal(room.members.length,12);
  async function next(){
   for(const c of players)c.send({type:'ready',value:true});
   await players[0].wait(m=>m.type==='lobby'&&m.phase==='lobby'&&m.members.length===12&&m.members.every(x=>x.ready));
   players[0].send({type:'start'});
   const first=await players[0].wait(m=>m.type==='state'&&m.state.state==='countdown');
   const id=first.matchId;
   await Promise.all(players.slice(1).map(c=>c.wait(m=>m.type==='state'&&m.matchId===id&&m.state.state==='countdown')));
   assert.equal(first.state.players.filter(x=>x.active).length,12);
   assert.equal(finish(app.rooms,room),id);
   await Promise.all(players.map(c=>c.wait(m=>m.type==='state'&&m.matchId===id&&m.state.state==='ended')));
   return id;
  }
  const one=await next();
  players[1].send({type:'resultsClosed',matchId:one});
  await players[0].wait(m=>m.type==='lobby'&&m.matchId===one&&m.results?.closed.includes(identities[1].id));
  // Replace a live socket, as a reload can do. Server remembers the previous dismissal.
  const old=players[1].ws,replacement=await open(),closed=new Promise(r=>old.once('close',r));
  replacement.send({type:'resume',code,token:identities[1].token});
  assert.equal((await replacement.wait(m=>m.type==='welcome')).id,identities[1].id);assert.equal(await closed,4001);
  const resumed=await replacement.wait(m=>m.type==='lobby'&&m.matchId===one&&m.phase==='ended');
  assert.ok(resumed.results.closed.includes(identities[1].id));players[1]=replacement;
  // A genuine transport drop before confirmation still resumes the same round.
  const dropped=players[2].ws;
  dropped.terminate();
  await players[0].wait(m=>m.type==='lobby'&&m.phase==='ended'&&m.matchId===one&&m.members.some(x=>x.id===identities[2].id&&!x.online));
  const returning=await open();
  returning.send({type:'resume',code,token:identities[2].token});
  assert.equal((await returning.wait(m=>m.type==='welcome')).id,identities[2].id);
  const restored=await returning.wait(m=>m.type==='lobby'&&m.matchId===one&&m.phase==='ended');
  assert.ok(!restored.results.closed.includes(identities[2].id));
  await returning.wait(m=>m.type==='state'&&m.matchId===one&&m.state.state==='ended');
  players[2]=returning;
  // An acknowledged old round cannot accidentally dismiss a later one.
  for(const c of players)c.send({type:'resultsClosed',matchId:one});
  await Promise.all(players.map(c=>c.wait(m=>m.type==='lobby'&&m.phase==='lobby'&&m.members.length===12&&m.members.every(x=>!x.ready))));
  assert.equal(room.code,code);assert.equal(room.host,host.id);
  const two=await next();assert.notEqual(two,one);
  for(const c of players)c.send({type:'resultsClosed',matchId:one});
  // A ping on each same WebSocket establishes that all stale commands were processed.
  for(const c of players)c.send({type:'ping',id:800});
  await Promise.all(players.map(c=>c.wait(m=>m.type==='pong'&&m.id===800)));
  assert.equal(room.phase,'ended');assert.equal(room.resultsSeen.size,0);
  for(const c of players.slice(0,11))c.send({type:'resultsClosed',matchId:two});
  await players[0].wait(m=>m.type==='lobby'&&m.matchId===two&&m.results?.pending===1);
  // Advance only the result deadline, not the actual wall clock; same production tick handles it.
  room.resultsDeadline=Date.now()-1;app.rooms.tick(.05);
  const final=await Promise.all(players.map(c=>c.wait(m=>m.type==='lobby'&&m.phase==='lobby'&&m.members.length===12&&m.members.every(x=>!x.ready))));
  assert.ok(final.every(m=>m.code===code&&m.matchId===null&&m.map==='beach'));
  assert.equal(room.members.length,12);assert.equal(room.game,null);
 }finally{for(const ws of clients)ws.terminate();app.close();}
});

test('multiplayer client handlers honor confirmed lobby, refresh dismissal and stale state (simulated DOM and transport)',async()=>{
 // Real client module, deterministic host messages; no browser/asset rendering dependency.
 const fields=new Map(),globals=['document','window','location','sessionStorage','Image','WebSocket','setInterval','clearInterval','setTimeout','clearTimeout'];
 const prior=Object.fromEntries(globals.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const record=()=>({textContent:'',hidden:false,disabled:false,value:'',checked:false,style:{},dataset:{},options:[],selectedOptions:[],
  classList:{add(){}},append(){},replaceChildren(){},setAttribute(){},getAttribute(){return null;},addEventListener(){},insertAdjacentElement(){},contains(){return false;},
  getContext(){return {clearRect(){}};},querySelector(sel){return field(sel.slice(1));},querySelectorAll(){return [];}});
 function field(key){if(!fields.has(key))fields.set(key,record());return fields.get(key);}
 const storage=new Map(),callbacks={},sockets=[];
 const session={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 class FakeSocket {
  static CONNECTING=0;static OPEN=1;
  constructor(){this.readyState=0;this.out=[];sockets.push(this);}
  send(value){this.out.push(JSON.parse(value));}
  open(){this.readyState=1;this.onopen?.();}
  receive(value){this.onmessage?.({data:JSON.stringify(value)});}
  close(code=1000){this.readyState=3;this.onclose?.({code});}
 }
 try{
  Object.assign(globalThis,{document:{body:record(),hidden:false,createElement:()=>record(),addEventListener(){}},
   window:{localStorage:{getItem:()=>null},addEventListener:(k,v)=>{callbacks[k]=v;}},
   location:{search:'?online=1',hostname:'example.test',host:'example.test',protocol:'https:',href:'https://example.test/?online=1'},
   sessionStorage:session,Image:class{constructor(){this.complete=false;}addEventListener(){}},WebSocket:FakeSocket,
   setInterval:()=>1,clearInterval:()=>{},setTimeout:()=>1,clearTimeout:()=>{}});
  const {createMultiplayer}=await import('../public/multiplayer.mjs');
  const notice=(phase,matchId,closed=[],pending=0)=>({type:'lobby',version:'0.9.23',code:'ABCDEF',phase,matchId,results:phase==='ended'?{closed,pending,deadline:500}:null,host:0,size:1,map:'glacier',difficulty:'normal',fillBots:false,members:[{id:0,team:0,name:'P0',character:1,ready:false,online:true},{id:6,team:1,name:'P1',character:2,ready:false,online:true}],ai:[]});
  const welcome={type:'welcome',code:'ABCDEF',id:0,token:'token'};
  const snapshot=(id,state)=>{const g=new ZodiacGame();g.state=state;g.winner=state==='ended'?0:null;return {type:'state',matchId:id,state:{...g,water:[],waterFormat:1}};};
  const game=new ZodiacGame();let resets=0;
  let net=createMultiplayer(game,{onRoomReset:()=>{resets++;game.reset();}});
  let ws=sockets.at(-1);ws.open();ws.receive(welcome);ws.receive(notice('playing','one'));
  ws.receive(snapshot('one','ended'));ws.receive(notice('ended','one',[],2));
  assert.equal(game.state,'ended');
  net.closeResults();game.reset();
  assert.equal(ws.out.at(-1).matchId,'one');
  assert.equal(JSON.parse(storage.get('bomblink-room')).closedMatchId,'one');
  // Simulate the actual reload: preserve sessionStorage, reconstruct the client.
  callbacks.beforeunload();fields.clear();
  net=createMultiplayer(game,{onRoomReset:()=>{resets++;game.reset();}});
  ws=sockets.at(-1);ws.open();assert.equal(ws.out.at(-1).type,'resume');
  ws.receive(welcome);ws.receive(notice('ended','one',[0],1));
  ws.receive(snapshot('one','ended'));
  assert.equal(game.state,'ready');assert.equal(ws.out.at(-1).matchId,'one');
  ws.receive(notice('lobby',null));assert.equal(game.state,'ready');assert.equal(net.matchId,null);
  ws.receive(notice('playing','two'));ws.receive(snapshot('two','countdown'));assert.equal(game.state,'countdown');
  ws.receive(snapshot('one','ended'));assert.equal(game.state,'countdown');
  ws.receive(snapshot('two','ended'));ws.receive(notice('ended','two',[],2));assert.equal(game.state,'ended');
  const before=resets;ws.receive(notice('lobby',null));assert.equal(resets,before+1);assert.equal(game.state,'ready');assert.equal(net.active,false);
  assert.equal(field('netRoomCode').textContent,'ABCDEF');assert.equal(field('netReady').disabled,false);
  callbacks.beforeunload();
 }finally{for(const k of globals){if(prior[k])Object.defineProperty(globalThis,k,prior[k]);else delete globalThis[k];}}
});
