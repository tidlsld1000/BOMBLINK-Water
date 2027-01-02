import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {CloudSocket} from '../cloud-socket.mjs';
import {TabBus} from '../tab-bus.mjs';
import {RECOVERY,RoomRecovery} from '../room-recovery.mjs';

async function until(fn,ms=3000){
 const until=performance.now()+ms;
 while(!fn()){if(performance.now()>until)assert.fail('timeout '+fn);await wait(10)}
}
function client(t){
 const s=new CloudSocket(TabBus,null);
 s.onmessage=e=>{const m=JSON.parse(e.data);s[m.type+'Msg']=m};
 s.post=(type,data={})=>s.send(JSON.stringify({type,...data}));
 t.after(()=>s.close());return s
}
async function setup(t){
 const a=client(t),b=client(t),c=client(t);
 await until(()=>a.readyState===1);a.post('create',{name:'A',size:2,map:'volcano'});
 await until(()=>a.welcomeMsg);const code=a.welcomeMsg.code;
 b.post('join',{name:'B',code});await until(()=>b.welcomeMsg);
 c.post('join',{name:'C',code});await until(()=>c.welcomeMsg);
 await until(()=>b.recovery.backup?.data.members.length===3&&c.recovery.plan);
 return {a,b,c,code,room:a.host.room};
}
test('host crash during a live game restores the previous winner; returning host takes back only its player',async t=>{
 const {a,b,c,room,code}=await setup(t);
 room.members[2].previousScore=81;
 room.members.forEach(m=>a.rooms.ready(room,m,true));a.rooms.start(room,room.members[0],true);
 clearInterval(a.tick);room.game.state='running';room.game.countdown=0;room.game.elapsed=23;
 const slot=b.identity.id,old=a.identity;
 room.game.players[slot].hp=456;room.game.players[slot].ammo=1;
 room.game.water.set(8,{x:8,y:0,expires:42});
 await until(()=>c.recovery.backup?.data.game?.elapsed===23&&b.recovery.plan?.slot===c.identity.id);
 assert.equal(b.recovery.backup,null);
 for(const m of room.members)assert.ok(!JSON.stringify(c.recovery.backup).includes(m.token));
 a.close();
 // Reload the old host immediately, before the replacement is ready.
 const d=client(t);await until(()=>d.readyState===1);d.post('resume',{code,token:old.token});
 await until(()=>c.host?.room?.members.find(m=>m.id===slot)?.ws,11500);
 const r=c.host.room;
 assert.equal(r.code,code);assert.equal(r.matchId,room.matchId);assert.equal(r.host,c.identity.id);
 assert.equal(r.game.players[slot].hp,456);assert.equal(r.game.players[slot].ammo,1);
 assert.equal(r.game.water.get(8).expires,42);assert.ok(r.game.elapsed>=23&&r.game.elapsed<24);
 assert.ok(r.bots.includes(old.id));assert.ok(!b.host);
 await until(()=>d.lobbyMsg);
 assert.equal(d.identity.id,old.id);assert.equal(d.lobbyMsg.host,c.identity.id);assert.ok(!r.bots.includes(old.id));
 assert.equal(r.members.length,3);
});
test('live host vetoes a takeover when only the guest route stalls',async t=>{
 const {a,b}=await setup(t);
 b.recovery.poll(b.recovery.lastSeen+RECOVERY.probe+1);
 await until(()=>b.readyState===3);assert.ok(a.host);assert.ok(!b.host);
});
test('unknown takeover notices cannot redirect a participant and expiry forbids stale copies',async t=>{
 const {b,c}=await setup(t);
 await c.signal({kind:'takeover',id:crypto.randomUUID()});
 assert.ok(c.peer);assert.ok(!c.migratingMsg);
 b.recovery.poll(b.recovery.backup.at+RECOVERY.expiry+1);
 assert.ok(!b.host);assert.equal(b.readyState,3);
});
test('signalling loss retires the old host before the standby deadline',async t=>{
 const {a}=await setup(t);
 a.bus.post=()=>{};
 a.recovery.poll(a.recovery.lastReceipt+RECOVERY.hostLimit+1);
 assert.equal(a.readyState,3);assert.ok(!a.host);
});

import {Rooms} from '../cloud-rooms.mjs';
test('pending standby copy is discarded after a match transition',async t=>{
 const sent=[],packetSocket={readyState:1,bufferedAmount:0,send:m=>sent.push(m)};
 const rooms=new Rooms(),room=rooms.create(packetSocket,{name:'A',size:2,map:'sky'});
 const next=rooms.add(room,packetSocket,{name:'B',team:1});
 const recovery=new RoomRecovery({});t.after(()=>recovery.stop());
 let release;
 const d=recovery.designation={next,ws:next.ws,slot:next.id,proof:'proof',tag:new Promise(r=>release=r)};
 const pending=recovery.copy(room,d,'old',0);
 room.members.forEach(m=>rooms.ready(room,m,true));rooms.start(room,room.members[0],true);
 assert.equal(room.phase,'playing');
 sent.length=0;
 release('tag');await pending;
 assert.equal(sent.length,0);
});
