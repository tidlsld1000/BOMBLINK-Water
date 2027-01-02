import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../cloud-rooms.mjs';
import {session} from '../cloud-session.mjs';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {APP_VERSION} from '../version.mjs';
import {onlineLobbyURL,returnFromResults} from '../results-navigation.mjs';
import {arenaFit,soloArenaFit} from '../mobile-arena-fit.mjs';
import {renderDimensions} from '../render-budget.mjs';
import {createTouchDirections} from '../touch-controls.mjs';
import {createChargeInput} from '../charge-input.mjs';
import {createTouchKick} from '../touch-anywhere-kick.mjs';

function socket(){return {readyState:1,messages:[],send(raw){this.messages.push(JSON.parse(raw))},close(){this.readyState=3}}}
test('incorrect/missing release version cannot create, join, spectate or resume a room',async()=>{
 const rooms=new Rooms(),host=socket(),s=session(rooms,host,true);
 await s.receive(JSON.stringify({type:'create',name:'host',size:1,version:'0.9.56'}));
 assert.equal(host.messages.at(-1).code,'VERSION_MISMATCH');assert.equal(rooms.rooms.size,0);
 await s.receive(JSON.stringify({type:'create',name:'host',size:1,version:APP_VERSION}));
 assert.equal(rooms.rooms.size,1);
 const room=s.room,token=room.members[0].token;
 for(const type of ['join','resume','spectate']){
  for(const version of [undefined,'0.9.56']){
   const ws=socket(),guest=session(rooms,ws);
   await guest.receive(JSON.stringify({type,code:room.code,name:'guest',token,version}));
   assert.equal(ws.messages.at(-1).code,'VERSION_MISMATCH');assert.equal(guest.room,null);
   assert.equal(room.members.length,1);assert.equal(room.members[0].ws,host);assert.equal(room.spectators.length,0);
  }
 }
 const guest=session(rooms,socket());
 await guest.receive(JSON.stringify({type:'join',code:room.code,name:'guest',version:APP_VERSION}));
 assert.equal(room.members.length,2);
});
test('new client refuses an old host lobby before accepting any match state',async t=>{
 const cloud=new CloudSocket(TabBus,null);t.after(()=>cloud.close());
 await new Promise(resolve=>cloud.onopen=resolve);
 const messages=[],sent=[];cloud.onmessage=e=>messages.push(JSON.parse(e.data));
 cloud.peer={send:raw=>sent.push(JSON.parse(raw))};cloud.identity={code:'ABCDEF',id:0};
 cloud.deliver(JSON.stringify({type:'lobby',code:'ABCDEF',version:'0.9.56',phase:'playing',matchId:'old'}));
 assert.equal(messages.at(-1).code,'VERSION_MISMATCH');
 assert.deepEqual(sent,[{type:'leave'}]);assert.equal(cloud.identity,null);assert.equal(cloud.peer,null);
});
test('result return retains new version, drops stale room, local preview never navigates',()=>{
 const start='https://example.test/BOMBLINK-Water/?online=1&room=ABCDEF&v=0.9.56#old';
 const url=new URL(onlineLobbyURL(start));assert.equal(url.searchParams.get('v'),APP_VERSION);assert.equal(url.searchParams.get('online'),'1');assert.ok(!url.searchParams.has('room'));assert.equal(url.hash,'');
 let stopped=0,reset=0,closed=0,nav=[];
 const common={reset:()=>reset++,stop:()=>stopped++,location:{href:start,assign:u=>nav.push(u)}};
 assert.equal(returnFromResults({...common,localPreview:true}),'local');assert.equal(nav.length,0);assert.equal(reset,1);
 assert.equal(returnFromResults({...common,online:{closeResults:()=>closed++}}),'room');assert.equal(closed,1);assert.equal(reset,2);
 assert.equal(returnFromResults(common),'lobby');assert.equal(stopped,2);assert.deepEqual(nav,[url.href]);
});
test('24 mobile/desktop sizes retain full arena width, finite positive projection, bounded raster',()=>{
 const dimensions=[[320,568],[568,320],[360,800],[800,360],[390,844],[844,390],[412,915],[915,412],[768,1024],[1024,768],[1280,720],[1920,1080]];
 for(const [w,h] of dimensions)for(const dpr of [1,3]){
  const fit=soloArenaFit(w,h,{x:0,y:0,w:1672,h:941});
  assert.ok(Object.values(fit).every(Number.isFinite));assert.ok(fit.scaleX>0&&fit.scaleY>0);
  assert.ok(Math.abs(fit.scaleX*1672-w)<1e-8);
  const contained=arenaFit(w,h,1672,941,false);
  assert.ok(contained.x>=-1e-8&&contained.y>=-1e-8);
  for(const low of [false,true]){
   const r=renderDimensions(w,h,dpr,low);
   assert.ok(r.width>=1&&r.height>=1&&r.width*r.height<=(low?650000:1350000));
  }
 }
});
test('cancelled two-finger input cannot leak into a new match or send a delayed kick',()=>{
 const directions=[];const moves=createTouchDirections(d=>directions.push(d));
 let time=0,shots=0;
 const charge=createChargeInput({now:()=>time,eligible:()=>1,fire:()=>shots++});
 const kick=createTouchKick({canStart:()=>!charge.current,begin:()=>charge.begin('surface'),release:()=>charge.release('surface'),cancel:()=>charge.cancel('surface')});
 for(let i=0;i<30;i++){
  moves.down(1,1);assert.ok(kick.down({pointerType:'touch',pointerId:2}));time+=250;
  moves.clear();kick.clear();charge.cancel();assert.equal(kick.up({pointerId:2}),false);
  assert.equal(charge.current,null);assert.equal(directions.at(-1),undefined);assert.equal(shots,0);
 }
});
