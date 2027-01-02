// 12 independent playback clients. No external services or wall-clock sleeps.
import {Rooms} from './cloud-rooms.mjs?v=0963';
import {ZodiacGame,canPlayerStep} from './zodiac-engine.mjs?v=0963';
import {decodeRoster} from './roster-wire.mjs';
import {createSnapshotPlayback} from './network-playback.mjs?v=0963';
function stats(a){
 a.sort((x,y)=>x-y);
 return {n:a.length,median:a[Math.floor(a.length/2)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)};
}
export function movementBench(interval=32,loss=false,preview=true){
 const rooms=new Rooms(),game=new ZodiacGame({map:'aqua',teamSize:6,random:()=>.3});
 game.start();game.supplies=[];game.nextSupply=[100,100];game.nextLightning=100;game.nextMonster=100;
 let ms=0,bytes=0,round=-1,start=-1,wrong=0;
 const own=[],remote=[],jitter=[0,12,-6,25,4,-8,8,0,18,-4];
 const members=game.players.map((p,id)=>{
  const x=p.team?20:3,y=[2,4,5,8,9,11][id%6],dir=p.team?3:1;
  if(!canPlayerStep(game.map,p.team,x,y,x+(p.team?-1:1),y,0))throw Error('blocked lane');
  Object.assign(p,{x,y});
  const pending=[],play=createSnapshotPlayback(),seen=new Map();
  let seq=0;
  return {id,x,initial:dir,dir:null,play,pending,seen,ws:{readyState:1,bufferedAmount:0,fastPlay:true,volleyTables:true,send(raw){
   bytes+=Buffer.byteLength(raw);
   const m=JSON.parse(raw);
   if(loss&&m.type==='state'&&++seq%11===0)return;
   const due=Math.max(pending.at(-1)?.due??0,ms+35+jitter[(Math.floor(ms/32)+id)%10]);
   pending.push({m,due});
  }}};
 });
 const room={code:'trial',game,phase:'playing',members,spectators:[],matchId:'trial',bots:[]};
 rooms.rooms.set(room.code,room);
 for(ms=0;ms<9100;ms+=4){
  if(ms>=800&&(ms-800)%520===0){round++;start=ms}
  if(round>=0)for(const m of members){
   const dir=(m.initial+2*(round%2))%4;
   if(preview&&(ms===start||ms===start+56))m.play.direction(m.id,ms===start?dir:null,ms);
   const age=ms-start-(28+4*(m.id%5));
   if(age===0||age===56)rooms.input(room,m,{type:'input',dir:age===56?null:dir});
  }
  if(ms%8===0)rooms.tick(.008);
  if(ms%interval===0)rooms.snapshot(room);
  for(const m of members){
   while(m.pending.length&&m.pending[0].due<=ms){
    const {m:msg}=m.pending.shift();
    if(msg.type==='state'){decodeRoster(msg);m.play.push(msg.state,ms)}
    if(msg.type==='motion')m.play.pushLocalMotion(msg,m.id);
   }
   if(ms%16)continue;
   const sample=m.play.sample(ms,m.id);
   if(!sample||round<0)continue;
   for(const actor of members){
    const pos=sample.positions.get(actor.id);
    const step=actor.initial===1?1:-1,from=actor.x+step*(round%2);
    if(ms-start>=448&&Math.abs(pos.x-(actor.x+step*(1-round%2)))>.001)wrong++;
    if(m.seen.get(actor.id)===round||Math.abs(pos.x-from)<.001)continue;
    m.seen.set(actor.id,round);
    (actor===m?own:remote).push(ms-start);
   }
  }
 }
 return {interval,loss,rounds:round+1,own:stats(own),remote:stats(remote),wrong,bytes};
}
if(process.argv[1]?.endsWith('movement-bench.mjs'))for(const args of [[32],[96],[96,true]])console.log(JSON.stringify(movementBench(...args)));
