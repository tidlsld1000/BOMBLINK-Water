import {seoulSignals} from '../public/seoul-signals.mjs';
import {createSnapshotPlayback} from '../public/network-playback.mjs';
import {ZodiacGame,ARENA_MAPS} from '../public/zodiac-engine.mjs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
const lobby={phase:'playing',matchId:randomBytes(16).toString('hex'),members:[{id:0},{id:6}]};
class Fake {
 static clients=new Set();
 constructor(){this.readyState=1;this.bufferedAmount=0;Fake.clients.add(this);queueMicrotask(()=>this.onopen())}
 send(raw){
  const m=JSON.parse(raw);this.topic=m.topic;
  if(m.event==='phx_join')this.onmessage({data:JSON.stringify({...m,event:'phx_reply',payload:{status:'ok'}})});
  if(m.event==='broadcast')for(const c of Fake.clients)if(c!==this&&c.topic===this.topic)c.onmessage({data:raw});
 }
 close(){Fake.clients.delete(this)}
}
test('two clients: isolation, cooldown, timeout, disconnect and rematch',async t=>{
 let now=0,n=0;
 const opts={Socket:Fake,clock:()=>now};
 const a=seoulSignals(opts),b=seoulSignals({...opts,notify:s=>{if(s.includes('·'))n++}});
 t.after(()=>{a.close();b.close()});
 a.sync(lobby,0);b.sync(lobby,6);await Promise.resolve();
 a.stride();a.stride();assert.equal(n,1);assert.equal(b.early(0,0),true);assert.equal(a.early(0,0),false);
 assert.equal(b.early(0,600),false);
 now=610;b.sync({...lobby,matchId:'b'.repeat(32)},6);await Promise.resolve();a.stride();assert.equal(n,1);
 b.sync(lobby,6);await Promise.resolve();now+=610;a.stride();assert.equal(n,2);
 [...Fake.clients].at(-1).onclose();assert.equal(b.early(0,now),false);
 a.sync({...lobby,phase:'ended'},0);b.close();assert.equal(Fake.clients.size,0);
});
test('AI-only opponents and spectators need no Realtime socket',()=>{
 const s=seoulSignals({Socket:Fake});s.sync({...lobby,members:[{id:0}]},0);s.sync(lobby,null);assert.equal(Fake.clients.size,0)
});
for(const map of ARENA_MAPS)test(map+' earlier presentation only after an accepted stride',()=>{
 const g=new ZodiacGame({teamSize:1,map});g.start();g.state='running';
 const p=g.players[0],snap=()=>({state:'running',map,elapsed:g.elapsed,players:[structuredClone(p)]});
 const a=createSnapshotPlayback(),b=createSnapshotPlayback();
 for(const now of [0,50,100,150]){
  g.elapsed=now/1000;
  for(const c of [a,b]){c.push(snap(),now);c.sample(now,6)}
 }
 const x=p.x,y=p.y;
 g.elapsed=.2;assert.ok([0,1,2,3].some(d=>g.move(0,d)));
 const state=snap(),before=JSON.stringify(state);
 for(const c of [a,b])c.push(state,200);
 const early=a.sample(200,6,()=>true).positions.get(0),base=b.sample(200,6).positions.get(0);
 const dist=q=>Math.hypot(q.x-x,q.y-y);
 assert.ok(dist(early)>dist(base)&&dist(early)<=.42);
 assert.equal(JSON.stringify(state),before);
});
