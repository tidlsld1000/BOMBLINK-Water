// Offline 6v6 presentation benchmark. Simulated clock, no network access.
import {Rooms} from './cloud-rooms.mjs';
import {ZodiacGame} from './zodiac-engine.mjs?v=0932';
import {createSnapshotPlayback} from './network-playback.mjs';
import {decodeRoster} from './roster-wire.mjs';
export function benchmark(relay){
 let ms=0,bytes=0,frames=0,stalls=0,checks=0,old=null;
 const playback=createSnapshotPlayback(),pending=[],requests=new Map(),seen=new Set(),delays=[];
 const rooms=new Rooms(),game=new ZodiacGame({map:'aqua',teamSize:6,random:()=>.3});
 game.start();game.supplies=[];game.nextSupply=[100,100];game.nextLightning=100;game.nextMonster=100;
 const members=game.players.map((p,id)=>{
  Object.assign(p,{x:p.team?20-id%6:3+id%6,y:[2,4,5,8,9,11][id%6]});
  return {id,ws:{readyState:1,bufferedAmount:0,fastPlay:true,send(raw){
   if(id!==0)return;
   bytes+=Buffer.byteLength(raw);
   const m=JSON.parse(raw);
   decodeRoster(m);
   const jitter=[0,12,-6,25,4,-8,8,0,18,-4][Math.floor(ms/32)%10];
   const due=Math.max(pending.at(-1)?.due??0,ms+35+jitter);
   pending.push({m,due});
  }}};
 });
 const room={code:'local',game,phase:'playing',members,spectators:[],matchId:'offline',bots:[]};
 rooms.rooms.set('local',room);
 for(ms=0;ms<12000;ms+=4){
  if(ms%8===0){
   for(const m of members){
    const p=game.players[m.id];
    if(p.x<=(p.team?13:2))m.dir=1;
    else if(p.x>=(p.team?21:9))m.dir=3;
    else m.dir??=p.team?3:1;
    m.lastInput=Date.now();
   }
   rooms.tick(.008);
   if(ms>=800&&ms<11000&&(ms-800)%1000===0){
    for(const m of members){
     game.players[m.id].ammo=1;
     rooms.input(room,m,{type:'throw',power:.7});
     if(game.shots.at(-1)?.owner!==m.id)throw Error("launch failed");if(!m.id)requests.set(game.shots.at(-1).id,ms-35);
    }
   }
   if(ms%(relay?96:32)===0)rooms.snapshot(room);
  }
  while(pending.length&&pending[0].due<=ms){
   const {m}=pending.shift();
   if(m.type==='state')playback.push(m.state,ms);
   if(m.type==='motion')playback.pushLocalMotion(m,0);
   if(m.type==='launch')playback.pushLaunch(m,0,ms);
  }
  if(ms%16===0){
   const s=playback.sample(ms,0,null);
   if(!s)continue;
   for(const shot of s.shots??s.state.shots)if(shot.owner===0&&!seen.has(shot.id)){
    delays.push(ms-requests.get(shot.id));seen.add(shot.id);
   }
   if(ms>1000)for(const [id,pos] of s.positions)if(id!==0){
    checks++;
    if(Math.abs(pos.x-old.get(id).x)<1e-7)stalls++;
   }
   frames++;old=s.positions;
  }
 }
 return {route:relay?'96ms':'32ms',shots:seen.size,meanMs:+(delays.reduce((a,b)=>a+b,0)/delays.length).toFixed(1),maxMs:Math.max(...delays),stalls,checks,kBps:+(bytes/12000).toFixed(1)};
}
if(process.argv[1]?.endsWith('six-bench.mjs'))for(const slow of [false,true])console.log(benchmark(slow));
