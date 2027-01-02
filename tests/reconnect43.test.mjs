import test from 'node:test';
import assert from 'node:assert/strict';
import {Rooms} from '../cloud-rooms.mjs';
import {session} from '../cloud-session.mjs';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {createMatchHealth,resumeErrorTerminal,MEMBER_TIMEOUT_MS,RESUME_GRACE_MS} from '../connection-health.mjs';
import {setTimeout as wait} from 'node:timers/promises';

const ws=()=>({readyState:1,bufferedAmount:0,messages:[],send(raw){this.messages.push(JSON.parse(raw))},close(){this.readyState=3}});
function setup(size=1){
 const rooms=new Rooms(),room=rooms.create(ws(),{name:'host',size,map:'sky'});
 for(let i=1;i<size*2;i++)rooms.add(room,ws(),{name:'player '+i,team:i<size?0:1});
 for(const m of room.members)rooms.ready(room,m,true);
 rooms.start(room,room.members[0],false);room.game.start();room.game.state='running';room.game.countdown=0;
 return {rooms,room,m:room.members[1]};
}
test('guest disconnect hands off to AI immediately, resume preserves the live player',()=>{
 const {rooms,room,m}=setup(),p=room.game.players[m.id],token=m.token;
 p.hp=483;p.ammo=1;p.charged=true;m.dir=3;
 rooms.disconnect(room,m);rooms.disconnect(room,m);
 assert.equal(room.bots.filter(x=>x===m.id).length,1);
 assert.equal(m.dir,null);assert.equal(rooms.lobby(room).members.find(x=>x.id===m.id).temporaryAI,true);
 let ticks=0;const ai=room.game.ai.bind(room.game);
 room.game.ai=q=>{if(q.id===m.id)ticks++;ai(q)};
 rooms.tick(.025);assert.ok(ticks>0);
 const before={...p},next=ws(),id=room.matchId;
 rooms.resume(next,{code:room.code,token});
 assert.equal(room.game.players[m.id],p);assert.deepEqual(p,before);
 assert.equal(room.matchId,id);assert.ok(!room.bots.includes(m.id));assert.equal(m.lastInput,0);
 rooms.input(room,m,{type:'input',dir:1});assert.equal(m.dir,1);
});
test('silent guest times out; live host and other guest stay connected',()=>{
 const {rooms,room,m}=setup(2);
 const old=m.ws;m.lastContact=Date.now()-MEMBER_TIMEOUT_MS-1;
 room.members[0].lastContact=m.lastContact;
 rooms.tick(.025);
 assert.equal(m.ws,null);assert.equal(old.readyState,3);assert.ok(room.bots.includes(m.id));
 assert.ok(room.members[0].ws);assert.ok(room.members[2].ws);
});
test('valid ping refreshes last contact; disconnected token expires only after grace',async()=>{
 const {rooms,room,m}=setup();
 m.lastContact=Date.now()-7000;
 const s=session(rooms,m.ws,false,{room,member:m});
 await s.receive(JSON.stringify({type:'ping',id:3}));assert.ok(Date.now()-m.lastContact<100);
 rooms.tick(.025);assert.ok(m.ws);
 rooms.disconnect(room,m);m.disconnected=Date.now()-RESUME_GRACE_MS-10;
 assert.throws(()=>rooms.resume(ws(),{code:room.code,token:m.token}),{code:'RESUME_EXPIRED'});
 rooms.tick(.025);assert.ok(!room.members.includes(m));assert.ok(room.bots.includes(m.id));
});
test('replaced socket cannot send movement or disconnect the current member',async()=>{
 const {rooms,room,m}=setup(),old=m.ws,oldSession=session(rooms,old,false,{room,member:m});
 const next=ws();rooms.resume(next,{code:room.code,token:m.token});
 assert.equal(old.messages.at(-1).code,'SESSION_REPLACED');
 await oldSession.receive(JSON.stringify({type:'input',dir:1}));oldSession.disconnect();
 assert.equal(m.dir,null);assert.equal(m.ws,next);assert.ok(!room.bots.includes(m.id));
});
test('stale or wrong round does not allow input, fresh state restores immediately',()=>{
 const h=createMatchHealth();assert.equal(h.status('a',0),'waiting');
 h.receive('a',100);assert.ok(h.allows('a',100));assert.equal(h.status('a',1100),'slow');
 assert.ok(!h.allows('a',2100));assert.ok(!h.allows('b',2100));
 h.receive('a',3000);assert.ok(h.allows('a',3000));h.reset();assert.ok(!h.allows('a',3000));
 assert.equal(resumeErrorTerminal('CONNECT_FAILED'),false);assert.equal(resumeErrorTerminal('RESUME_EXPIRED'),true);
});
async function until(fn,ms=5000){const deadline=performance.now()+ms;while(!fn()){if(performance.now()>deadline)assert.fail('timeout '+fn);await wait(10)}}
function client(t){
 const s=new CloudSocket(TabBus,null);
 s.onmessage=e=>{const m=JSON.parse(e.data);s[m.type+'Msg']=m};
 s.post=(type,data={})=>s.send(JSON.stringify({type,...data}));
 t.after(()=>s.close());return s;
}
test('encrypted local channels: reconnect twice without changing room, round, HP or inventory',async t=>{
 const a=client(t);let b=client(t);await until(()=>a.readyState===1&&b.readyState===1);
 a.post('create',{name:'host',size:1,map:'aqua'});await until(()=>a.welcomeMsg);
 b.post('join',{name:'guest',code:a.welcomeMsg.code});await until(()=>b.welcomeMsg);
 const room=a.host.room,identity=b.identity;
 for(const m of room.members)a.rooms.ready(room,m,true);
 a.rooms.start(room,room.members[0],false);clearInterval(a.tick);room.game.state='running';room.game.countdown=0;
 const m=room.members[1],p=room.game.players[m.id],matchId=room.matchId;
 for(let i=0;i<2;i++){
  p.hp=500-i*20;p.ammo=1;p.charged=true;
  b.close();m.lastContact=Date.now()-MEMBER_TIMEOUT_MS-1;
  a.rooms.tick(.008);
  assert.ok(room.bots.includes(m.id));
  const before={...p};
  b=client(t);await until(()=>b.readyState===1);
  b.post('resume',{code:identity.code,token:identity.token});
  await until(()=>b.stateMsg?.state.state==='running');
  assert.equal(b.identity.id,identity.id);assert.equal(b.stateMsg.matchId,matchId);
  assert.equal(b.stateMsg.state.players[m.id].hp,before.hp);
  assert.equal(b.stateMsg.state.players[m.id].ammo,before.ammo);
  assert.ok(!room.bots.includes(m.id));
 }
});
test('12 players complete repeated rounds with an AI handoff and return to lobby each time',()=>{
 const {rooms,room,m}=setup(6),token=m.token;
 const ids=new Set();
 for(let round=0;round<3;round++){
  ids.add(room.matchId);rooms.disconnect(room,m);
  for(let i=0;i<40;i++)rooms.tick(.025);
  assert.ok(room.bots.includes(m.id));
  rooms.resume(ws(),{code:room.code,token});
  assert.ok(!room.bots.includes(m.id));
  // Full remaining simulation at 25 ms logical engine steps.
  for(let i=0;i<500&&room.phase==='playing';i++)rooms.tick(.25);
  assert.equal(room.phase,'ended');
  for(const x of room.members)rooms.resultsClosed(room,x,room.matchId);
  assert.equal(room.phase,'lobby');assert.equal(room.members.length,12);
  if(round<2){for(const x of room.members)rooms.ready(room,x,true);rooms.start(room,room.members[0],false);}
 }
 assert.equal(ids.size,3);
});
