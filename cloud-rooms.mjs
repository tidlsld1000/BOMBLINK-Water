import {createRelayBatch} from './cloud-relay.mjs?v=0969';
import {MEMBER_TIMEOUT_MS,RESUME_GRACE_MS} from './connection-health.mjs?v=0969';
import {successor,finishScores} from './host-transfer.mjs?v=0969';
import {packRoster,packTiles,packVolley,packFrameTables} from './roster-wire.mjs?v=0969';
import {packMotionTrail} from './motion-trail.mjs';
const randomBytes=n=>({toString:()=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('')});
const randomInt=n=>Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]*n/4294967296);
import { ZodiacGame, ARENA_MAPS } from './zodiac-engine.mjs?v=0969';
import { validCharacter, DEFAULT_CHARACTERS, assignCharacters } from './characters.mjs';
import { packWater } from './snapshot-water.mjs';
import { APP_VERSION } from './version.mjs?v=0969';
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const token=()=>randomBytes(24).toString('hex');
const cleanName=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,16):'';
const send=(ws,data,{critical=false}={})=>{if(ws?.readyState===1&&(critical||ws.bufferedAmount<256000))ws.send(JSON.stringify(data));};
export const RESULTS_WAIT_MS=60000,RESULTS_RETRY_MS=2000;
// Preserve a disconnected member's unconfirmed final result for the existing
// resume grace period. Explicit departures are removed from room.members.
export function pendingResultMembers(room,now=Date.now()){
 return room.members.filter(m=>!room.resultsSeen?.has(m.id)&&
  (!!m.ws||(!m.ws&&m.disconnected>0&&now-m.disconnected<=RESUME_GRACE_MS)));
}
export const RELAY_PICKUP_INTERVAL_MS=32;
// Relay-only burst coalescing: first pickup sends immediately; any newer
// pickups during the short window remain pending until an eligible full state.
// No event or inventory changes are discarded from the authoritative game.
function snapshotPriority(ws,matchId,pickedUp){
 if(ws.snapshotMatchId!==matchId){
  ws.snapshotMatchId=matchId;ws.pendingPickup=false;ws.lastPrioritySnapshot=-Infinity;
 }
 if(ws.relay&&pickedUp)ws.pendingPickup=true;
 return pickedUp||!!ws.pendingPickup;
}
// Per-link congestion hysteresis. Never let a slow peer reduce another
// player's state rate. Critical initial/final frames bypass this gate.
function snapshotAllowed(ws,now,pickedUp){
 const amount=ws.bufferedAmount??0;
 if(amount>=8192)ws.snapshotBackoffUntil=now+1000;
 else if(amount>0){
  if(ws.snapshotBusySince==null)ws.snapshotBusySince=now;
  if(now-ws.snapshotBusySince>=65)ws.snapshotBackoffUntil=now+650;
 }else ws.snapshotBusySince=null;
 const backoff=now<(ws.snapshotBackoffUntil??-Infinity);
 const age=now-(ws.lastSnapshot??-Infinity);
 if(ws.relay&&pickedUp&&now-(ws.lastPrioritySnapshot??-Infinity)<RELAY_PICKUP_INTERVAL_MS)return false;
 // Under pressure, avoid redundant full frames, even for multiple pickups.
 // A ready link still gets independent snapshots and priority pickup updates.
 if(backoff)return amount===0&&age>=(ws.relay?172:96);
 if(amount>0)return pickedUp&&amount<8192&&age>=(ws.relay?60:25);
 return pickedUp||!ws.relay||age>=86;
}
export class Rooms {
 constructor(){this.rooms=new Map();}
 code(){let c;do{c=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');}while(this.rooms.has(c));return c;}
 create(ws,msg){
  if(this.rooms.size>=100)throw Error('서버의 방 수가 가득 찼습니다.');
  const size=Number(msg.size??1),map=msg.map??'glacier';
  if(!Number.isInteger(size)||size<1||size>6||!ARENA_MAPS.includes(map))throw Error('경기 설정을 확인하세요.');
  const room={code:this.code(),size,map,difficulty:'normal',phase:'lobby',matchId:null,resultsSeen:null,resultsDeadline:null,members:[],spectators:[],host:null,created:Date.now(),game:null,bots:[],lobbyBots:[],fillBots:false};
  this.add(room,ws,msg,msg.team??0);this.rooms.set(room.code,room);return room;
 }
 add(room,ws,msg,team){
  if(room.phase!=='lobby')throw Error('이미 시작한 방입니다.');
  const name=cleanName(msg.name);if(!name)throw Error('닉네임을 입력하세요.');
  if(team===undefined&&msg.team!==undefined)team=msg.team;
  if(team!==undefined&&team!==0&&team!==1)throw Error('팀을 확인하세요.');
  if(team===undefined){
   const counts=[0,1].map(t=>room.members.filter(m=>m.team===t).length+room.lobbyBots.filter(b=>b.team===t).length);
   team=counts[0]<=counts[1]?0:1;if(counts[team]>=room.size)team=1-team;
  }
  const id=this.teamSlot(room,team);
  if(id===undefined)throw Error('선택한 팀이 가득 찼습니다. 다른 팀을 선택하세요.');
  if(msg.character!==undefined&&!validCharacter(msg.character))throw Error('캐릭터를 확인하세요.');
  const used=new Set([...room.members,...room.lobbyBots].map(m=>m.character));
  const character=msg.character??[DEFAULT_CHARACTERS[id],...DEFAULT_CHARACTERS].find(c=>!used.has(c));
  if(used.has(character))throw Error('이미 선택된 캐릭터입니다. 다른 동물을 선택하세요.');
  const m={id,team,name,character,token:token(),ws,ready:false,dir:null,lastInput:0,lastContact:Date.now(),disconnected:0};
  room.members.push(m);if(room.host===null)room.host=m.id;
  this.welcome(room,m);return m;
 }
 join(ws,msg){
  const room=this.rooms.get(String(msg.code??'').trim().toUpperCase());
  if(!room)throw Error('방을 찾을 수 없습니다.');
  if(room.members.length>=room.size*2)throw Error('방이 가득 찼습니다.');
  this.add(room,ws,msg);return room;
 }
 spectate(ws,msg){
  const room=this.rooms.get(String(msg.code??'').trim().toUpperCase());
  if(!room||room.phase!=='playing')throw Error('진행 중인 방을 찾을 수 없습니다.');
  if(room.spectators.length>=10)throw Error('관전자 정원이 가득 찼습니다.');
  const m={id:null,role:'spectator',token:token(),ws};
  room.spectators.push(m);
  send(ws,{type:'welcome',code:room.code,id:null,token:m.token,role:'spectator'},{critical:true});
  send(ws,this.lobby(room),{critical:true});this.snapshot(room);return room;
 }
 resume(ws,msg,verified=null){
  const room=this.rooms.get(String(msg.code??'').toUpperCase());
  const candidate=typeof msg.token==='string'&&/^[a-f0-9]{48}$/.test(msg.token)?msg.token:'';
  const m=room?.members.find(m=>candidate&&(m.token===candidate||verified&&m.tokenHash===verified));
  if(!m||(!m.ws&&(!m.disconnected||Date.now()-m.disconnected>RESUME_GRACE_MS)))throw Object.assign(Error('재접속 시간이 지났습니다.'),{code:'RESUME_EXPIRED'});
  // A valid resume token can replace a half-open connection.
  const previous=m.ws;
  if(m.tokenHash){m.token=candidate;delete m.tokenHash;}
  if(room.host===null)room.host=m.id;
  room.bots=room.bots.filter(id=>id!==m.id);
  m.ws=ws;m.disconnected=0;m.dir=null;m.lastInput=0;m.lastContact=Date.now();m.lastMotionSent=null;
  if(previous&&previous!==ws&&previous.readyState===1){
   try{send(previous,{type:'error',code:'SESSION_REPLACED',message:'다른 연결에서 이 참가 정보를 사용하고 있습니다.'},{critical:true});previous.close?.(4001,'Connection replaced');}catch{}
  }
  this.welcome(room,m);if(room.game)this.snapshot(room);return room;
 }
 welcome(room,m){
  room.lobbyRevision=crypto.randomUUID();
  send(m.ws,{type:'welcome',code:room.code,id:m.id,token:m.token},{critical:true});
  const lobby=this.lobby(room);
  send(m.ws,lobby,{critical:true});this.broadcast(room,lobby,{except:m.ws});
 }
 lobby(room){const pending=room.phase==='ended'?pendingResultMembers(room):[];return {type:'lobby',version:APP_VERSION,revision:room.lobbyRevision??null,code:room.code,phase:room.phase,matchId:room.matchId,results:room.phase==='ended'?{closed:[...(room.resultsSeen??[])],pending:pending.length,reconnecting:pending.filter(m=>!m.ws).length,deadline:room.resultsDeadline}:null,host:room.host,nextHost:successor(room)?.id??null,size:room.size,map:room.map,difficulty:room.difficulty,fillBots:room.fillBots,
  members:room.members.map(({id,team,name,character,ready,ws})=>({id,team,name,character,ready,online:!!ws,temporaryAI:room.phase==='playing'&&!ws&&room.bots.includes(id)})),
  ai:this.effectiveBots(room).map(({id,team,character,name,auto})=>({id,team,character,name,auto:!!auto}))};}
 broadcastLobby(room,options){
  room.lobbyRevision=crypto.randomUUID();
  this.broadcast(room,this.lobby(room),options);
 }
 broadcast(room,data,{critical=false,except=null}={}){const payload=JSON.stringify(data);for(const m of [...room.members,...room.spectators]){const ws=m.ws;if(ws!==except&&ws?.readyState===1&&(critical||ws.bufferedAmount<256000))ws.send(payload);}}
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
 setMap(room,m,map){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('대기실 방장만 경기장을 변경할 수 있습니다.');
  if(!ARENA_MAPS.includes(map))throw Error('경기장을 확인하세요.');
  if(room.map!==map){
   room.map=map;
   for(const x of room.members)x.ready=false;
  }
  this.broadcastLobby(room);
 }
 setDifficulty(room,m,difficulty){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('대기실 방장만 난이도를 변경할 수 있습니다.');
  if(!['easy','normal','hard'].includes(difficulty))throw Error('AI 난이도를 확인하세요.');
  if(room.difficulty!==difficulty){room.difficulty=difficulty;for(const x of room.members)x.ready=false;}
  this.broadcastLobby(room);
 }
 chooseCharacter(room,m,character){
  if(room.phase!=='lobby')throw Error('대기실에서만 캐릭터를 선택할 수 있습니다.');
  if(!validCharacter(character))throw Error('캐릭터를 확인하세요.');
  if(m.character===character)return;
  if([...room.members,...room.lobbyBots].some(other=>other!==m&&other.character===character))throw Error('이미 선택된 캐릭터입니다.');
  m.character=character;m.ready=false;this.broadcastLobby(room);
 }
 effectiveBots(room,fill=room.fillBots){
  // Automatic AI is a preview of vacant seats; humans may still join these seats.
  const manual=room.lobbyBots.map(b=>({...b,auto:false}));
  if(!fill)return manual;
  const reserved=[...room.members,...manual];
  const choices=Object.fromEntries(reserved.map(m=>[m.id,m.character]));
  const assigned=assignCharacters(room.size,choices);
  const used=new Set(reserved.map(m=>m.id));
  const bots=[...manual];
  for(const team of [0,1])for(let slot=0;slot<room.size;slot++){
   const id=team*6+slot;
   if(!used.has(id))bots.push({id,team,character:assigned[id],name:'AI '+(team?'그린 ':'블루 ')+(slot+1),auto:true});
  }
  return bots;
 }
 changeAI(room,m,team,delta){
  if((team!==0&&team!==1)||(delta!==1&&delta!==-1))throw Error('AI 설정을 확인하세요.');
  const count=room.lobbyBots.filter(b=>b.team===team).length+delta;
  this.setAI(room,m,team,count);
 }
 setAI(room,m,team,count){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('대기실 방장만 AI를 설정할 수 있습니다.');
  if(room.fillBots)throw Error('자동 AI 채우기를 해제한 후 수동으로 설정하세요.');
  if((team!==0&&team!==1)||!Number.isInteger(count)||count<0||count>room.size)throw Error('AI 설정을 확인하세요.');
  const existing=room.lobbyBots.filter(b=>b.team===team);
  if(room.members.filter(x=>x.team===team).length+count>room.size)throw Error('선택한 팀이 가득 찼습니다.');
  if(existing.length===count)return this.broadcastLobby(room);
  while(existing.length>count){
   const bot=existing.pop();room.lobbyBots=room.lobbyBots.filter(b=>b!==bot);
  }
  while(existing.length<count){
   const id=this.teamSlot(room,team),used=new Set([...room.members,...room.lobbyBots].map(x=>x.character));
   const character=[DEFAULT_CHARACTERS[id],...DEFAULT_CHARACTERS].find(c=>!used.has(c));
   const bot={id,team,character,name:'AI '+(team?'그린 ':'블루 ')+(id%6+1)};
   room.lobbyBots.push(bot);existing.push(bot);
  }
  for(const x of room.members)x.ready=false;
  this.broadcastLobby(room);
 }
 setFillBots(room,m,value){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('대기실 방장만 AI를 설정할 수 있습니다.');
  if(typeof value!=='boolean')throw Error('AI 설정을 확인하세요.');
  if(room.fillBots!==value){
   room.fillBots=value;
   for(const x of room.members)x.ready=false;
  }
  this.broadcastLobby(room);
 }
 ready(room,m,value){if(room.phase!=='lobby')return;m.ready=value===true;this.broadcastLobby(room);}
 start(room,m,fillBots){
  if(room.host!==m.id||room.phase!=='lobby')throw Error('방장만 시작할 수 있습니다.');
  if(room.members.some(x=>!x.ws||!x.ready))throw Error('모든 참가자가 준비해야 합니다.');
  const bots=this.effectiveBots(room,fillBots||room.fillBots);
  if(room.members.length+bots.length!==room.size*2)throw Error('인원을 채우거나 AI 채우기를 선택하세요.');
  if(fillBots)room.fillBots=true;
  room.game=new ZodiacGame({teamSize:room.size,map:room.map,difficulty:room.difficulty,characterChoices:Object.fromEntries([...room.members,...bots].map(m=>[m.id,m.character]))});
  const ids=new Set(room.members.map(x=>x.id));
  for(const p of room.game.players){const member=room.members.find(m=>m.id===p.id);p.displayName=member?.name??bots.find(b=>b.id===p.id)?.name??p.name;}
  room.matchId=randomBytes(16).toString('hex');room.resultsSeen=new Set();room.resultsDeadline=null;room.lastResultRetry=null;
  room.bots=room.game.players.filter(p=>p.active&&!ids.has(p.id)).map(p=>p.id);
  room.phase='playing';room.game.startCountdown();
  for(const x of room.members){x.dir=null;x.lastInput=0;x.lastMotionSent=null;}
  this.broadcastLobby(room,{critical:true});this.snapshot(room);
 }
 input(room,m,msg){
  if(room.phase!=='playing'||room.game?.state!=='running'||!m.ws)return;
  // Scoped commands from current clients cannot cross match boundaries.
  // Untagged older clients remain compatible with the existing wire format.
  if(msg.matchId!==undefined&&msg.matchId!==room.matchId)return;
  if(msg.type==='input'){m.dir=Number.isInteger(msg.dir)&&msg.dir>=0&&msg.dir<4?msg.dir:null;m.lastInput=Date.now();}
  if(msg.type==='ability')room.game.useAbility(m.id);
  if(msg.type==='throw'&&Number.isFinite(msg.power)&&msg.power>=0&&msg.power<=1&&room.game.throwBall(m.id,msg.power,msg.probe)){
   // One private confirmation per accepted launch, independent of room size.
   const ws=m.ws,g=room.game,p=g.players[m.id];
   if(ws?.fastPlay&&ws.readyState===1&&ws.bufferedAmount<65536){
    ws.send(JSON.stringify({type:'launch',matchId:room.matchId,map:g.map,elapsed:g.elapsed,
     shot:g.shots.at(-1),ammo:p.ammo,charged:p.charged,throwCd:p.throwCd}));
   }
  }
 }
 snapshot(room,{periodic=false,pickedUp=false,now=performance.now(),only=null}={}){
  const g=room.game;if(!g)return;
  // Only send a periodic full state when the previous outgoing work has
  // drained (including compression). Otherwise that frame is already stale.
  // Reliable initial/final states are deliberately not subject to this policy.
  const priorities=new Set();
  const recipients=[...room.members,...room.spectators].map(m=>m.ws)
   .filter(ws=>{
    if(ws?.readyState!==1||only&&!only.has(ws))return false;
    const priority=snapshotPriority(ws,room.matchId,periodic&&pickedUp);
    if(periodic&&priority)priorities.add(ws);
    return !periodic||snapshotAllowed(ws,now,priority);
   });
  if(!recipients.length)return;
  // Only ordinary periodic frames are bundled. Initial/final, repair and
  // pickup-priority snapshots stay immediate, as do private control replies.
  const batchPeers=periodic&&globalThis.document?.hidden!==true?recipients.filter(ws=>!priorities.has(ws)&&ws.relay&&ws.bundle&&typeof ws.emitRelayBatch==='function'):[];
  const batchSet=new Set(batchPeers);
  const batch=batchPeers.length>1?createRelayBatch(batchPeers.length,batchPeers[0].emitRelayBatch):null;
  const {elapsed,countdown,state,reason,winner,teamSize,map,monsterRow,players,lightning,shots,supplies,items,flight,monster,nextSupply,actions,events,castleShots}=g;
  // Only transmit recent movement records; stationary actors cost no
  // additional history bytes. Full snapshots remain independently decodable.
  const wirePlayers=players.map(({motionTrail,...p})=>{
   const recent=packMotionTrail(motionTrail,elapsed);
   return recent?{...p,motionTrail:recent}:p;
  });
  const frame={elapsed,countdown,state,reason,winner,teamSize,map,monsterRow,lightning,shots,supplies,items,flight,monster,nextSupply,actions,events,castleShots,waterFormat:1,water:packWater(g.water)};
  let compact,full,volley,shared,dense;
  const compactFields=()=>shared??=({roster:packRoster(wirePlayers),...(frame.water.length>=12?{water:undefined,tileTable:packTiles(frame.water)}:{})});
  const encode=players=>JSON.stringify({type:'state',matchId:room.matchId,state:{...frame,...players}});
  // Never pile obsolete positions behind a slow connection. Full independent
  // snapshots make this safe; initial and final states are not skipped.
  for(const ws of recipients){ws.lastSnapshot=now;
   if(periodic&&priorities.has(ws)&&ws.relay)ws.lastPrioritySnapshot=now;
   ws.pendingPickup=false;
   const options=batch&&batchSet.has(ws)?{batch}:undefined;
   if(teamSize>=3&&ws.fastPlay&&ws.sharedTables){
    ws.send(dense??=encode(packFrameTables(frame,wirePlayers)),options);
    continue;
   }
   if(teamSize>=3&&ws.fastPlay&&ws.volleyTables){
    ws.send(volley??=encode({...compactFields(),...packVolley(frame)}),options);
    continue;
   }
   ws.send(ws.fastPlay&&(ws.relay||teamSize>=3)
    ?(compact??=encode(compactFields()))
    :(full??=encode({players:wirePlayers})),options);
  }
 }
 tick(dt,{catchUp=false}={}){
  const now=Date.now();
  let pickedUp=false;
  for(const room of this.rooms.values()){
   for(const m of [...room.members]){
    if(m.ws&&m.id!==room.host&&Number.isFinite(m.lastContact)&&now-m.lastContact>MEMBER_TIMEOUT_MS){
     const ws=m.ws;this.disconnect(room,m);
     try{ws.close?.(4000,'Heartbeat timeout')}catch{}
    }
    if(!m.ws&&m.disconnected&&now-m.disconnected>RESUME_GRACE_MS)this.remove(room,m);
   }
   if(!this.rooms.has(room.code))continue;
   if(room.phase==='playing'){
    const inputs={};for(const m of room.members)inputs[m.id]={dir:!catchUp&&now-m.lastInput<300?m.dir:null};
    const previousTime=room.game.elapsed;
    room.game.step(dt,{multiplayer:true,players:inputs,bots:room.bots});
    // Send authoritative item removals and the corresponding inventory/buff
    // change together, immediately for every kind of pickup (including AI).
    // Old events remain in the one-second history but must not trigger again.
    if(room.game.events.some(e=>e.at>previousTime&&['supply','pickup','item'].includes(e.type)))pickedUp=true;
    // A small private acknowledgement lets the local actor begin its real
    // accepted stride without waiting for the next world packet.
    if(!catchUp&&room.game.state==='running')for(const m of room.members){
     const p=room.game.players[m.id],ws=m.ws;
     if(p?.motion&&p.hp>0&&p.motion.at!==m.lastMotionSent&&ws?.readyState===1&&ws.bufferedAmount<(ws.fastPlay?8192:1024)){
      m.lastMotionSent=p.motion.at;
      const {id,character,active,hp,x,y,dir,motion}=p;
      ws.send(JSON.stringify({type:'motion',matchId:room.matchId,map:room.game.map,elapsed:room.game.elapsed,player:{id,character,active,hp,x,y,dir,motion}}),{compress:false});
     }
    }
    if(room.game.state==='ended'){finishScores(room);room.phase='ended';room.resultsDeadline=now+RESULTS_WAIT_MS;room.lastResultRetry=now;this.snapshot(room);this.broadcastLobby(room,{critical:true});}
   }else if(room.phase==='ended'){if(!this.finishResultsIfReady(room,now))this.retryResults(room,now);}
  }
  return pickedUp;
 }
 disconnect(room,m){if(m?.role==='spectator'){room.spectators=room.spectators.filter(x=>x!==m);m.ws=null;return;}if(!m||m.ws===null)return;m.ws=null;m.dir=null;m.lastInput=0;m.lastMotionSent=null;m.disconnected=Date.now();
  if(room.phase==='playing'&&!room.bots.includes(m.id))room.bots.push(m.id);
  if(room.phase==='lobby')m.ready=false;this.finishResultsIfReady(room);this.broadcastLobby(room);}
 remove(room,m){
  room.members=room.members.filter(x=>x!==m);
  if(room.phase==='playing'&&!room.bots.includes(m.id))room.bots.push(m.id);
  if(room.host===m.id)room.host=successor(room)?.id??null;
  if(!room.members.length){for(const s of room.spectators)s.ws?.close(1000,'방 종료');this.rooms.delete(room.code);}else {this.finishResultsIfReady(room);this.broadcastLobby(room);}
 }
 leave(room,m){if(m.role==='spectator'){room.spectators=room.spectators.filter(x=>x!==m);return;}this.remove(room,m);}
 // A relay loss can discard the final snapshot or its close acknowledgement.
 // Retry only pending, draining links, outside active play, at a bounded rate.
 retryResults(room,now=Date.now()){
  if(room.phase!=='ended'||!room.game||now>=room.resultsDeadline||now-(room.lastResultRetry??-Infinity)<RESULTS_RETRY_MS)return false;
  room.lastResultRetry=now;
  const pending=[...room.members.filter(m=>!room.resultsSeen?.has(m.id)),...room.spectators];
  const peers=new Set(pending.map(m=>m.ws).filter(ws=>ws?.readyState===1&&(ws.bufferedAmount??0)<8192));
  if(!peers.size)return false;
  const lobby=this.lobby(room);
  for(const ws of peers)send(ws,lobby,{critical:true});
  this.snapshot(room,{only:peers});
  return true;
 }
 // Piggyback an authoritative lobby repair on existing pings. No extra
 // heartbeat rate and no changes to the game's simulation clock. The
 // opaque revision also detects missed roster/ready/AI changes in one round.
 repairLobby(room,member,clientPhase,clientMatchId,clientRevision){
  if(!room||!member||member.ws?.readyState!==1)return false;
  if(clientPhase===room.phase&&clientMatchId===room.matchId&&
     (clientRevision===undefined||clientRevision===(room.lobbyRevision??null)))return false;
  if((member.ws.bufferedAmount??0)>=8192)return false;
  send(member.ws,this.lobby(room),{critical:true});
  if(room.phase==='ended'&&!room.resultsSeen?.has(member.id))this.snapshot(room,{only:new Set([member.ws])});
  return true;
 }
 resultsClosed(room,m,matchId){
  if(room.phase!=='ended'||!room.matchId||matchId!==room.matchId)return false;
  room.resultsSeen??=new Set();
  const first=!room.resultsSeen.has(m.id);room.resultsSeen.add(m.id);
  if(!this.finishResultsIfReady(room)&&first)this.broadcastLobby(room,{critical:true});
  return true;
 }
 finishResultsIfReady(room,now=Date.now()){
  if(room.phase!=='ended')return false;
  if(pendingResultMembers(room,now).length&&!(room.resultsDeadline!==null&&now>=room.resultsDeadline))return false;
  this.returnToLobby(room);return true;
 }
 returnToLobby(room){
  room.phase='lobby';room.game=null;room.bots=[];room.matchId=null;room.resultsSeen=null;room.resultsDeadline=null;room.lastResultRetry=null;
  for(const x of room.members){x.ready=false;x.dir=null;x.lastInput=0;x.lastMotionSent=null;}
  this.broadcastLobby(room,{critical:true});
 }
 rematch(room,m,matchId){
  if(room.host!==m.id||room.phase!=='ended')throw Error('방장만 대기실로 돌아갈 수 있습니다.');
  if(!room.matchId||matchId!==room.matchId)return false;
  this.returnToLobby(room);return true;
 }
}
