import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { ZodiacGame, ARENA_MAPS } from '../public/zodiac-engine.mjs';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const token=()=>randomBytes(24).toString('hex');
const cleanName=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,16):'';
const send=(ws,data)=>{if(ws?.readyState===1&&ws.bufferedAmount<256000)ws.send(JSON.stringify(data));};
export class Rooms {
 constructor(){this.rooms=new Map();}
 code(){let c;do{c=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(this.rooms.has(c));return c;}
 create(ws,msg){
  if(this.rooms.size>=100)throw Error('서버의 방 수가 가득 찼습니다.');
  const size=Number(msg.size??1),map=msg.map??'glacier';
  if(!Number.isInteger(size)||size<1||size>6||!ARENA_MAPS.includes(map))throw Error('경기 설정을 확인하세요.');
  const room={code:this.code(),size,map,phase:'lobby',members:[],host:null,created:Date.now(),game:null,bots:[]};
  this.add(room,ws,msg,0);this.rooms.set(room.code,room);return room;
 }
 add(room,ws,msg,team){
  if(room.phase!=='lobby')throw Error('이미 시작한 방입니다.');
  const name=cleanName(msg.name);if(!name)throw Error('닉네임을 입력하세요.');
  if(team===undefined){const counts=[0,1].map(t=>room.members.filter(m=>m.team===t).length);team=counts[0]<=counts[1]?0:1;if(counts[team]>=room.size)team=1-team;}
  const slot=Array.from({length:room.size},(_,i)=>i).find(i=>!room.members.some(m=>m.id===team*6+i));
  if(slot===undefined)throw Error('방이 가득 찼습니다.');
  const m={id:team*6+slot,team,name,token:token(),ws,ready:false,dir:null,lastInput:0,disconnected:0};
  room.members.push(m);if(room.host===null)room.host=m.id;
  this.welcome(room,m);return m;
 }
 join(ws,msg){
  const room=this.rooms.get(String(msg.code??'').trim().toUpperCase());
  if(!room)throw Error('방을 찾을 수 없습니다.');
  if(room.members.length>=room.size*2)throw Error('방이 가득 찼습니다.');
  this.add(room,ws,msg);return room;
 }
 resume(ws,msg){
  const room=this.rooms.get(String(msg.code??'').toUpperCase());
  const candidate=typeof msg.token==='string'&&/^[a-f0-9]{48}$/.test(msg.token)?msg.token:'';
  const m=room?.members.find(m=>candidate&&timingSafeEqual(Buffer.from(m.token),Buffer.from(candidate)));
  if(!m||m.ws||(!m.disconnected)||Date.now()-m.disconnected>30000)throw Error('재접속 시간이 지났습니다.');
  m.ws=ws;m.disconnected=0;m.dir=null;this.welcome(room,m);if(room.game)this.snapshot(room);return room;
 }
 welcome(room,m){send(m.ws,{type:'welcome',code:room.code,id:m.id,token:m.token});this.broadcastLobby(room);}
 lobby(room){return {type:'lobby',code:room.code,phase:room.phase,host:room.host,size:room.size,map:room.map,
  members:room.members.map(({id,team,name,ready,ws})=>({id,team,name,ready,online:!!ws}))};}
 broadcastLobby(room){this.broadcast(room,this.lobby(room));}
 broadcast(room,data){for(const m of room.members)send(m.ws,data);}
 ready(room,m,value){if(room.phase!=='lobby')return;m.ready=value===true;this.broadcastLobby(room);}
 start(room,m,fillBots){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('방장만 시작할 수 있습니다.');
  if(room.members.some(x=>!x.ws||!x.ready))throw Error('모든 참가자가 준비해야 합니다.');
  if(!fillBots&&room.members.length!==room.size*2)throw Error('인원을 채우거나 AI 채우기를 선택하세요.');
  room.game=new ZodiacGame({teamSize:room.size,map:room.map});
  const ids=new Set(room.members.map(x=>x.id));
  room.bots=room.game.players.filter(p=>p.active&&!ids.has(p.id)).map(p=>p.id);
  room.phase='playing';room.game.start();
  for(const x of room.members){x.dir=null;x.lastInput=0;}
  this.broadcastLobby(room);this.snapshot(room);
 }
 input(room,m,msg){
  if(room.phase!=='playing'||room.game?.state!=='running')return;
  if(msg.type==='input'){m.dir=Number.isInteger(msg.dir)&&msg.dir>=0&&msg.dir<4?msg.dir:null;m.lastInput=Date.now();}
  if(msg.type==='throw'&&Number.isFinite(msg.power)&&msg.power>=0&&msg.power<=1)room.game.throwBall(m.id,msg.power);
 }
 snapshot(room){
  const g=room.game;if(!g)return;
  const {elapsed,state,reason,winner,teamSize,map,monsterRow,players,lightning,shots,supplies,items,flight,monster,nextSupply,actions,events}=g;
  this.broadcast(room,{type:'state',state:{elapsed,state,reason,winner,teamSize,map,monsterRow,players,lightning,shots,supplies,items,flight,monster,nextSupply,actions,events,water:[...g.water]}});
 }
 tick(dt){
  const now=Date.now();
  for(const room of this.rooms.values()){
   for(const m of [...room.members])if(!m.ws&&m.disconnected&&now-m.disconnected>30000)this.remove(room,m);
   if(!this.rooms.has(room.code))continue;
   if(room.phase==='playing'){
    const inputs={};for(const m of room.members)inputs[m.id]={dir:now-m.lastInput<300?m.dir:null};
    room.game.step(dt,{multiplayer:true,players:inputs,bots:room.bots});
    if(room.game.state==='ended'){room.phase='ended';this.snapshot(room);this.broadcastLobby(room);}
   }
  }
 }
 disconnect(room,m){if(!m||m.ws===null)return;m.ws=null;m.dir=null;m.disconnected=Date.now();this.broadcastLobby(room);}
 remove(room,m){
  room.members=room.members.filter(x=>x!==m);
  if(room.phase==='playing'&&!room.bots.includes(m.id))room.bots.push(m.id);
  if(room.host===m.id)room.host=room.members.find(x=>x.ws)?.id??room.members[0]?.id??null;
  if(!room.members.length)this.rooms.delete(room.code);else this.broadcastLobby(room);
 }
 leave(room,m){this.remove(room,m);}
 rematch(room,m){
  if(room.host!==m.id||room.phase!=='ended')throw Error('방장만 대기실로 돌아갈 수 있습니다.');
  room.phase='lobby';room.game=null;room.bots=[];for(const x of room.members)x.ready=false;this.broadcastLobby(room);
 }
}
