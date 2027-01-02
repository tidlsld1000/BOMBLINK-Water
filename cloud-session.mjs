import {APP_VERSION} from './version.mjs?v=0969';
import {verifier} from './host-transfer.mjs?v=0969';
export function session(rooms,ws,owner=false,adopt=null){
 let room=adopt?.room??null,member=adopt?.member??null,closed=false,resuming=false,count=0,windowStart=0;
 return {async receive(raw){
   if(closed||resuming)return;
   if(typeof raw!=="string"||raw.length>2048)return;const now=Date.now();if(now-windowStart>1000){count=0;windowStart=now;}
   if(++count>80){ws.close(1008,'Rate limit');return;}
   try{
    const msg=JSON.parse(raw.toString());
    if(!msg||typeof msg!=='object'||Array.isArray(msg))throw Error('잘못된 요청입니다.');
    if(member?.ws===ws&&member.role!=='spectator')member.lastContact=now;
    if(msg.type==='ping'){
     if(Number.isSafeInteger(msg.id)&&msg.id>=0){
      ws.send(JSON.stringify({type:'pong',id:msg.id}),{compress:false});
      if(room&&member?.ws===ws&&Object.hasOwn(msg,'lobbyPhase'))rooms.repairLobby(room,member,msg.lobbyPhase,msg.lobbyMatchId,msg.lobbyRevision);
     }
     return;
    }
    if(['create','join','resume','spectate'].includes(msg.type)){
     if(msg.version!==APP_VERSION)throw Object.assign(Error('게임 버전이 다릅니다. 모두 새로고침하고 새 방에서 만나세요.'),{code:'VERSION_MISMATCH'});
     if((msg.type==='create')!==owner)throw Error('잘못된 방 요청');
     if(room)throw Error('먼저 방에서 나가세요.');
     ws.fastPlay=msg.fastPlay===true;
     ws.volleyTables=msg.volleyTables===true;ws.sharedTables=msg.sharedTables===true;ws.recovery=msg.recovery===true;
     let proof=null;
     if(msg.type==='resume'&&/^[a-f0-9]{48}$/.test(msg.token)&&rooms.rooms.get(String(msg.code).toUpperCase())?.members.some(m=>m.tokenHash)){
      resuming=true;
      try{proof=await verifier(msg.token)}finally{resuming=false}
      if(closed||ws.readyState!==1)return;
     }
     room=rooms[msg.type](ws,msg,proof);member=[...room.members,...room.spectators].find(m=>m.ws===ws);return;
    }
    if(!room||!member||member.ws!==ws)throw Error('먼저 방에 참가하세요.');
    if(member.role==='spectator'&&!['leave'].includes(msg.type))throw Error('관전자는 경기를 조작할 수 없습니다.');
    if(msg.type==='team')rooms.chooseTeam(room,member,msg.team);
    else if(msg.type==='difficulty')rooms.setDifficulty(room,member,msg.difficulty);
    else if(msg.type==='map')rooms.setMap(room,member,msg.map);
    else if(msg.type==='character')rooms.chooseCharacter(room,member,msg.character);
    else if(msg.type==='ai')rooms.setAI(room,member,msg.team,msg.count);
    else if(msg.type==='aiDelta')rooms.changeAI(room,member,msg.team,msg.delta);
    else if(msg.type==='fillBots')rooms.setFillBots(room,member,msg.value);
    else if(msg.type==='ready')rooms.ready(room,member,msg.value);
    else if(msg.type==='start')rooms.start(room,member,msg.fillBots===true);
    else if(msg.type==='resultsClosed')rooms.resultsClosed(room,member,msg.matchId);
    else if(msg.type==='rematch')rooms.rematch(room,member,msg.matchId);
    else if(msg.type==='leave'){rooms.leave(room,member);room=null;member=null;ws.send(JSON.stringify({type:'left'}));}
    else if(msg.type==='input'||msg.type==='throw'||msg.type==='ability')rooms.input(room,member,msg);
    else throw Error('지원하지 않는 요청입니다. 서버와 화면 버전을 확인하세요.');
   }catch(e){ws.send(JSON.stringify({type:'error',code:e.code,message:e instanceof SyntaxError?'잘못된 요청입니다.':e.message}));}

 },disconnect(){closed=true;if(room&&member?.ws===ws)rooms.disconnect(room,member)},get room(){return room}};
}