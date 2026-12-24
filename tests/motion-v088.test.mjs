import test from 'node:test';
import assert from 'node:assert/strict';
import {ZodiacGame,ARENA_MAPS,DIRECTIONS,BASE_MOVE_SECONDS,wall} from '../public/zodiac-engine.mjs';
import {createSnapshotPlayback,sampleConfirmedMotion} from '../public/network-playback.mjs';
import {predictLocalPosition,createLocalMotion} from '../public/local-motion.mjs';
import {createRenderBudget} from '../public/render-budget.mjs';
const frame=(g)=>({state:g.state,map:g.map,elapsed:g.elapsed,players:structuredClone(g.players)});
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);
function getOpen(map){
 for(let y=2;y<14;y++)for(let x=2;x<9;x++)if(!wall(x,y,0,map)&&!wall(x+1,y,0,map)&&!wall(x+1,y+1,0,map))return {x,y};
 throw Error(map);
}
function snapshot(map,p={}){
 const {x,y}=getOpen(map);
 return {map,state:'running',elapsed:1,players:[{id:0,character:0,hp:700,x,y,dir:1,moveCd:0,speedUntil:0,reverseUntil:0,slowUntil:0,...p}]};
}
test('actual motion segments preserve an orthogonal corner rather than interpolating across it',()=>{
 const p={id:0,character:0,hp:700,x:5,y:3,dir:1,motion:{x0:4,y0:3,x1:5,y1:3,at:0,duration:.11}};
 const q={...p,x:5,y:4,dir:2,motion:{x0:5,y0:3,x1:5,y1:4,at:.11,duration:.11}};
 const before=sampleConfirmedMotion(p,q,.10,.05,.15);
 near(before.x,4+.10/.11);near(before.y,3);assert.equal(before.dir,1);
 const after=sampleConfirmedMotion(p,q,.12,.05,.15);
 near(after.x,5);near(after.y,3+.01/.11);assert.equal(after.dir,2);
});
for(const map of ARENA_MAPS){
 test(`${map}: local response within one screen refresh, wall-safe, only one speculative cell`,()=>{
  const s=snapshot(map),p=s.players[0],old=JSON.stringify(s),arrival=1000;
  const start=predictLocalPosition(s,0,arrival,arrival,1,arrival,90);
  near(start.x,p.x);
  const first=predictLocalPosition(s,0,arrival+1000/60,arrival,1,arrival,90);
  assert.ok(first.x>p.x);near(first.y,p.y);
  const limit=predictLocalPosition(s,0,arrival+200,arrival,1,arrival,90);
  near(limit.x,p.x+1);
  const stale=predictLocalPosition(s,0,arrival+350,arrival,1,arrival,90);
  assert.equal(stale.predicted,false);
  const blocked=snapshot(map,{x:10,y:8});
  assert.ok(wall(11,8,1,map));
  near(predictLocalPosition(blocked,0,1100,1000,1,1000,0).x,10);
  const reverse=snapshot(map,{reverseUntil:9});
  const r=predictLocalPosition(reverse,0,1050,1000,3,1000);
  assert.ok(r.x>p.x);assert.equal(r.dir,1);
  const slow=snapshot(map,{slowUntil:9});
  const sl=predictLocalPosition(slow,0,1050,1000,1,1000);
  const normal=predictLocalPosition(s,0,1050,1000,1,1000);
  assert.ok(sl.x<normal.x);assert.equal(JSON.stringify(s),old);
 });
 test(`${map}: real 6v6 engine snapshots under jitter and packet loss never leave legal terrain`,()=>{
  const game=new ZodiacGame({teamSize:6,map});
  game.setMap(map);game.setTeamSize?.(6);
  game.start();game.state='running';
  // All 12 actors use actual deterministic movement commands.
  const states=[],playback=createSnapshotPlayback();
  for(let i=0;i<105;i++){
   const control={multiplayer:true,players:{},bots:[]};
   for(const p of game.players){
    const dirs=[Math.floor(i/7+p.id)%4,1,0,2,3];
    control.players[p.id]={dir:dirs.find(d=>!wall(p.x+DIRECTIONS[d][0],p.y+DIRECTIONS[d][1],game.elapsed,map))};
   }
   game.step(.05,control);
   if(i%13!==7)states.push({state:frame(game),at:i*50+[0,8,18,5,23,2][i%6]});
  }
  let index=0,lastTime=-1,precise=0,last=null;
  for(let now=0;now<5300;now+=1000/60){
   while(index<states.length&&states[index].at<=now){playback.push(states[index].state,states[index].at);index++;}
   const s=playback.sample(now);if(!s)continue;
   assert.ok(s.time>=lastTime-1e-8);assert.ok(s.time<=states[index-1].state.elapsed+1e-8);
   assert.equal(s.positions.size,12);
   for(const pos of s.positions.values()){
    assert.ok(!wall(Math.round(pos.x),Math.round(pos.y),s.time,map),JSON.stringify(pos));
    if(Math.abs(pos.x-Math.round(pos.x))>.001||Math.abs(pos.y-Math.round(pos.y))>.001)precise++;
   }
   if(last&&s.time-lastTime<.04){
    const a=last.positions.get(0),b=s.positions.get(0);
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1.05,'no repeated large position jumps');
   }
   last=s;lastTime=s.time;
  }
  assert.ok(precise>1000);
 });
}
test('local visual reconciliation is bounded while a server rejects a predicted step',()=>{
 const s=snapshot('glacier'),p=s.players[0],motion=createLocalMotion();
 motion.input(1,1000);
 motion.sample(s,0,1000,1000,80);
 const a=motion.sample(s,0,1017,1000,80);
 assert.ok(a.x>p.x);
 const b=motion.sample(s,0,1084,1000,80);
 assert.ok(b.x<=p.x+1);
 motion.input(null,1085);
 const c=motion.sample(s,0,1101,1100,80);
 assert.ok(c.x>=p.x&&c.x<b.x);
 assert.ok(b.x-c.x<.3);
 for(let t=1117;t<1300;t+=16)motion.sample(s,0,t,1100,80);
 near(motion.sample(s,0,1300,1100,80).x,p.x);
});
test('low graphics mode keeps presenting every display refresh and recovers after sustained stable rendering',()=>{
 const budget=createRenderBudget();
 for(let i=0;i<10;i++){assert.equal(budget.begin(i*40,true),true);budget.record(31);}
 assert.equal(budget.low,true);
 let now=400;
 for(let i=0;i<185;i++){assert.equal(budget.begin(now,true),true);budget.record(5);now+=1000/60;}
 assert.equal(budget.low,false);
});
test('solo 6v6 simulation keeps match time and movement with irregular frame durations on all maps',()=>{
 for(const map of ARENA_MAPS){
  const g=new ZodiacGame({teamSize:6,map});g.setMap(map);g.setTeamSize(6);g.start();g.state='running';
  const p=g.players[g.selected];const start=g.elapsed;
  let sum=0,steps=0;
  for(let i=0;i<160;i++){
   const dt=[.016,.019,.014,.11,.017,.05,.20,.016][i%8];
   const dir=[1,0,2,3].find(d=>!wall(p.x+DIRECTIONS[d][0],p.y+DIRECTIONS[d][1],g.elapsed,map));
   const x=p.x,y=p.y;g.step(dt,{dir});sum+=dt;
   if(p.x!==x||p.y!==y)steps++;
   assert.ok(!wall(p.x,p.y,g.elapsed,map));
  }
  near(g.elapsed-start,sum);assert.ok(steps>20,map);assert.equal(g.players.filter(p=>p.active).length,12);
 }
});
