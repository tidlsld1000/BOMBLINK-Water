import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { ZodiacGame, ARENA_MAPS } from '../public/zodiac-engine.mjs';
import { validCharacter, DEFAULT_CHARACTERS } from '../public/characters.mjs';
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
  const room={code:this.code(),size,map,phase:'lobby',members:[],host:null,created:Date.now(),game:null,bots:[],lobbyBots:[]};
  this.add(room,ws,msg,msg.team??0);this.rooms.set(room.code,room);return room;
 }
 add(room,ws,msg,team){
  if(room.phase!=='lobby')throw Error('이미 시작한 방입니다.');
  const name=cleanName(msg.name);if(!name)throw Error('닉네임을 입력하세요.');
  if(team===undefined&&msg.team!==undefined)team=msg.team;
  if(team!==undefined&&team!==0&&team!==1)throw Error('팀을 확인하세요.');
  if(team===undefined){
   const counts=[0,1].map(t=>room.members.filter(m=>m.team===t).length);
   team=counts[0]<=counts[1]?0:1;if(counts[team]>=room.size)team=1-team;
  }
  const id=this.teamSlot(room,team);
  if(id===undefined)throw Error('선택한 팀이 가득 찼습니다. 다른 팀을 선택하세요.');
  if(msg.character!==undefined&&!validCharacter(msg.character))throw Error('캐릭터를 확인하세요.');
  const used=new Set([...room.members,...room.lobbyBots].map(m=>m.character));
  const character=msg.character??[DEFAULT_CHARACTERS[id],...DEFAULT_CHARACTERS].find(c=>!used.has(c));
  if(used.has(character))throw Error('이미 선택된 캐릭터입니다. 다른 동물을 선택하세요.');
  const m={id,team,name,character,token:token(),ws,ready:false,dir:null,lastInput:0,disconnected:0};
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
  if(!m||(!m.ws&&(!m.disconnected||Date.now()-m.disconnected>30000)))throw Error('재접속 시간이 지났습니다.');
  // A valid resume token can replace a half-open connection.
  const previous=m.ws;
  m.ws=ws;m.disconnected=0;m.dir=null;m.lastInput=0;
  if(previous&&previous!==ws&&previous.readyState===1)previous.close(4001,'Connection replaced');
  this.welcome(room,m);if(room.game)this.snapshot(room);return room;
 }
 welcome(room,m){send(m.ws,{type:'welcome',code:room.code,id:m.id,token:m.token});this.broadcastLobby(room);}
 lobby(room){return {type:'lobby',code:room.code,phase:room.phase,host:room.host,size:room.size,map:room.map,
  members:room.members.map(({id,team,name,character,ready,ws})=>({id,team,name,character,ready,online:!!ws})),
  ai:room.lobbyBots.map(({id,team,character,name})=>({id,team,character,name}))};}
 broadcastLobby(room){this.broadcast(room,this.lobby(room));}
 broadcast(room,data){for(const m of room.members)send(m.ws,data);}
 teamSlot(room,team){
  return Array.from({length:room.size},(_,i)=>team*6+i).find(id=>![...room.members,...room.lobbyBots].some(m=>m.id===id));
 }
 chooseTeam(room,m,team){
  if(room.phase!=='lobby')throw Error('대기실에서만 팀을 변경할 수 있습니다.');
  if(team!==0&&team!==1)throw Error('팀을 확인하세요.');
  if(m.team===team)return;
  const id=this.teamSlot(room,team);
  if(id===undefined)throw Error('선택한 팀이 가득 찼습니다.');
  const wasHost=room.host===m.id;
  m.id=id;m.team=team;m.ready=false;m.dir=null;m.lastInput=0;
  if(wasHost)room.host=id;
  // The client must receive its new slot ID before the updated lobby.
  this.welcome(room,m);
 }
 chooseCharacter(room,m,character){
  if(room.phase!=='lobby')throw Error('대기실에서만 캐릭터를 선택할 수 있습니다.');
  if(!validCharacter(character))throw Error('캐릭터를 확인하세요.');
  if(m.character===character)return;
  if([...room.members,...room.lobbyBots].some(other=>other!==m&&other.character===character))throw Error('이미 선택된 캐릭터입니다.');
  m.character=character;m.ready=false;this.broadcastLobby(room);
 }
 setAI(room,m,team,count){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('대기실 방장만 AI를 설정할 수 있습니다.');
  if((team!==0&&team!==1)||!Number.isInteger(count)||count<0||count>room.size)throw Error('AI 설정을 확인하세요.');
  const existing=room.lobbyBots.filter(b=>b.team===team);
  if(room.members.filter(x=>x.team===team).length+count>room.size)throw Error('선택한 팀이 가득 찼습니다.');
  while(existing.length>count){
   const bot=existing.pop();room.lobbyBots=room.lobbyBots.filter(b=>b!==bot);
  }
  while(existing.length<count){
   const id=this.teamSlot(room,team),used=new Set([...room.members,...room.lobbyBots].map(x=>x.character));
   const character=[DEFAULT_CHARACTERS[id],...DEFAULT_CHARACTERS].find(c=>!used.has(c));
   const bot={id,team,character,name:'AI '+(existing.length+1)};
   room.lobbyBots.push(bot);existing.push(bot);
  }
  for(const x of room.members)x.ready=false;
  this.broadcastLobby(room);
 }
 ready(room,m,value){if(room.phase!=='lobby')return;m.ready=value===true;this.broadcastLobby(room);}
 start(room,m,fillBots){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('방장만 시작할 수 있습니다.');
  if(room.members.some(x=>!x.ws||!x.ready))throw Error('모든 참가자가 준비해야 합니다.');
  if(!fillBots&&room.members.length+room.lobbyBots.length!==room.size*2)throw Error('인원을 채우거나 AI 채우기를 선택하세요.');
  room.game=new ZodiacGame({teamSize:room.size,map:room.map,characterChoices:Object.fromEntries([...room.members,...room.lobbyBots].map(m=>[m.id,m.character]))});
  const ids=new Set(room.members.map(x=>x.id));
  for(const p of room.game.players){const member=room.members.find(m=>m.id===p.id);p.displayName=member?.name??room.lobbyBots.find(b=>b.id===p.id)?.name??p.name;}
  room.resultsSeen=new Set();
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
  const {elapsed,state,reason,winner,teamSize,map,monsterRow,players,lightning,shots,supplies,items,flight,monster,nextSupply,actions,events,castleShots}=g;
  this.broadcast(room,{type:'state',state:{elapsed,state,reason,winner,teamSize,map,monsterRow,players,lightning,shots,supplies,items,flight,monster,nextSupply,actions,events,castleShots,water:[...g.water]}});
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
 disconnect(room,m){if(!m||m.ws===null)return;m.ws=null;m.dir=null;m.disconnected=Date.now();this.finishResultsIfReady(room);this.broadcastLobby(room);}
 remove(room,m){
  room.members=room.members.filter(x=>x!==m);
  if(room.phase==='playing'&&!room.bots.includes(m.id))room.bots.push(m.id);
  if(room.host===m.id)room.host=room.members.find(x=>x.ws)?.id??room.members[0]?.id??null;
  if(!room.members.length)this.rooms.delete(room.code);else {this.finishResultsIfReady(room);this.broadcastLobby(room);}
 }
 leave(room,m){this.remove(room,m);}
 resultsClosed(room,m){
  if(room.phase!=='ended')return;
  room.resultsSeen??=new Set();room.resultsSeen.add(m.id);
  this.finishResultsIfReady(room);
 }
 finishResultsIfReady(room){
  if(room.phase==='ended'&&room.members.every(m=>!m.ws||room.resultsSeen?.has(m.id))){
   room.phase='lobby';room.game=null;room.bots=[];room.resultsSeen=null;
   for(const x of room.members)x.ready=false;
   this.broadcastLobby(room);
  }
 }
 rematch(room,m){
  if(room.host!==m.id||room.phase!=='ended')throw Error('방장만 대기실로 돌아갈 수 있습니다.');
  room.phase='lobby';room.game=null;room.bots=[];for(const x of room.members)x.ready=false;this.broadcastLobby(room);
 }
}

