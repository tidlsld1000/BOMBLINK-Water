// Offline 6v6 presentation benchmark. Simulated clock, no network access.
import {Rooms} from './cloud-rooms.mjs?v=0960';
import {ZodiacGame} from './zodiac-engine.mjs?v=0960';
import {createSnapshotPlayback} from './network-playback.mjs?v=0960';
import {decodeRoster} from './roster-wire.mjs';
export function benchmark(relay,loss=false,preview=false){
 const first=new Map();
 let local=null,origin=null;
 const remote=new Map(),remoteDelay=[],shown=new Set();let sent=0;
 let ms=0,bytes=0,frames=0,stalls=0,checks=0,old=null;
 const playback=createSnapshotPlayback(),pending=[],requests=new Map(),seen=new Set(),delays=[];
 const rooms=new Rooms(),game=new ZodiacGame({map:'aqua',teamSize:6,random:()=>.3});
 game.start();game.supplies=[];game.nextSupply=[100,100];game.nextLightning=100;game.nextMonster=100;
 const members=game.players.map((p,id)=>{
  Object.assign(p,{x:p.team?20-id%6:3+id%6,y:[2,4,5,8,9,11][id%6]});
  return {id,ws:{readyState:1,bufferedAmount:0,fastPlay:true,volleyTables:true,send(raw){
   if(id!==0)return;
   bytes+=Buffer.byteLength(raw);
   const m=JSON.parse(raw);
   if(loss&&m.type==="state"&&++sent%11===0)return;
   decodeRoster(m);
   const jitter=[0,12,-6,25,4,-8,8,0,18,-4][Math.floor(ms/32)%10];
   const due=Math.max(pending.at(-1)?.due??0,ms+35+jitter);
   pending.push({m,due});
  }}};
 });
 const room={code:'local',game,phase:'playing',members,spectators:[],matchId:'offline',bots:[]};
 rooms.rooms.set('local',room);
 for(ms=0;ms<12000;ms+=4){
  // Equip everyone before input so the client must actually have ammunition.
  if(ms%1000===400)for(const p of game.players)p.ammo=1;
  if(ms%1000===768&&ms<11000&&preview){
   const launch=ms+32;
   playback.previewKick(local,game.throwTargets(0,local),.7,undefined,launch-35,origin);
  }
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
     if(game.shots.at(-1)?.owner!==m.id)throw Error("launch failed");if(m.id)remote.set(game.shots.at(-1).id,ms);else requests.set(game.shots.at(-1).id,ms-35);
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
   local=s.localPlayer;origin=s.positions.get(0);
   const own=s.shots.filter(shot=>shot.owner===0);
   if(new Set(own.map(o=>o.preview?o.requested:requests.get(o.id))).size!==own.length)throw Error('duplicate kick');
   for(const shot of own){
    const request=shot.preview?shot.requested:requests.get(shot.id);
    if(!first.has(request))first.set(request,ms-request);
   }
   for(const shot of own)if(!shot.preview&&!seen.has(shot.id)){
    delays.push(ms-requests.get(shot.id));seen.add(shot.id);
   }
   for(const shot of s.shots)if(shot.owner!==0&&!shown.has(shot.id)){
    remoteDelay.push(ms-remote.get(shot.id));shown.add(shot.id)
   }
   if(ms>1000)for(const [id,pos] of s.positions)if(id!==0){
    checks++;
    if(Math.abs(pos.x-old.get(id).x)<1e-7)stalls++;
   }
   frames++;old=s.positions;
  }
 }
 return {visible:first.size,firstMs:+([...first.values()].reduce((a,b)=>a+b,0)/first.size).toFixed(1),remoteShots:shown.size,remoteMs:+(remoteDelay.reduce((a,b)=>a+b,0)/remoteDelay.length).toFixed(1),route:relay?'96ms':'32ms',shots:seen.size,meanMs:+(delays.reduce((a,b)=>a+b,0)/delays.length).toFixed(1),maxMs:Math.max(...delays),stalls,checks,kBps:+(bytes/12000).toFixed(1)};
}
if(process.argv[1]?.endsWith('six-bench.mjs'))for(const slow of [false,true])console.log(benchmark(slow),benchmark(slow,false,true));
