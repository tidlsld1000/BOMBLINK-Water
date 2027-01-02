// Offline lossless wire benchmark with negotiated legacy and new recipients.
import {Rooms} from './cloud-rooms.mjs';
import {ZodiacGame,canPlayerStep} from './zodiac-engine.mjs';
import {decodeRoster} from './roster-wire.mjs';
import assert from 'node:assert/strict';

export function trafficBench(map='aqua',interval=32,duration=12000){
 const game=new ZodiacGame({map,teamSize:6,random:()=>.34});
 game.start();game.supplies=[];game.nextSupply=[100,100];game.nextLightning=100;game.nextMonster=100;
 let shots=0,charges=0,frames=0,maxWater=0,oldBytes=0,newBytes=0,plainBytes=0;
 const peers=game.players.map(p=>({id:p.id,dir:p.team?3:1,ws:{
  readyState:1,bufferedAmount:0,fastPlay:p.id!==11,volleyTables:p.id!==11,sharedTables:p.id<6,
  send(raw){const m=JSON.parse(raw);if(m.type==='state'){this.raw=raw;this.state=m;}}
 }}));
 const room={code:'traffic',game,phase:'playing',matchId:'traffic',members:peers,spectators:[],bots:[]};
 const rooms=new Rooms();rooms.rooms.set(room.code,room);
 // Keep all players in legal lanes; use the same simulation for all formats.
 for(let ms=0;ms<=duration;ms+=8){
  if(ms%1000===400){
   for(const p of game.players)if(p.hp>0){
    p.ammo=1;p.charged=p.id%2===0;p.fistUntil=game.elapsed+2;p.fistStacks=p.id%3;
    charges+=p.charged?1:0;
    if(game.throwBall(p.id,.7,p.id+ms+1))shots++;
   }
  }
  for(const m of peers){
   const p=game.players[m.id];
   if(!canPlayerStep(map,p.team,p.x,p.y,p.x+(m.dir===1?1:-1),p.y,game.elapsed))m.dir=(m.dir+2)%4;
   m.lastInput=Date.now();
  }
  rooms.tick(.008);
  if(room.phase!=='playing')break;
  if(ms%interval!==0)continue;
  rooms.snapshot(room);
  const [modern,legacy,plain]=[peers[0].ws,peers[6].ws,peers[11].ws];
  oldBytes+=Buffer.byteLength(legacy.raw);newBytes+=Buffer.byteLength(modern.raw);plainBytes+=Buffer.byteLength(plain.raw);
  for(const m of peers){
   decodeRoster(m.ws.state);assert.deepEqual(m.ws.state,plain.state);
  }
  frames++;maxWater=Math.max(maxWater,game.water.size);
 }
 return {map,interval,frames,shots,charges,maxWater,oldBytes,newBytes,plainBytes,savedPercent:(1-newBytes/oldBytes)*100};
}
if(process.argv[1]?.endsWith('traffic53-bench.mjs'))for(const map of ['aqua','space','volcano'])for(const interval of [32,96])console.log(JSON.stringify(trafficBench(map,interval)));
