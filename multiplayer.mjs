import {directionStream} from './direction-stream.mjs?v=0939';
import {createInputFeedback} from './input-feedback.mjs?v=0969';
import {CloudSocket} from './cloud-socket.mjs?v=0969';
import {listFriends,addFriend,removeFriend} from './friend-bookmarks.mjs?v=099';
import {createResultsAcknowledgment} from './results-navigation.mjs?v=0969';
import {unpackWater} from './snapshot-water.mjs?v=071';
import {createSnapshotPlayback} from './network-playback.mjs?v=0969';
import {createCharacterPicker} from './character-picker.mjs?v=0969';
import {APP_VERSION} from './version.mjs?v=0969';
import {GUARDIANS,validCharacter} from './characters.mjs';
import { PING_INTERVAL_MS, retryDelay, heartbeatAction, armConnectionDeadline, createRttTracker,createMatchHealth,resumeErrorTerminal,shouldRestoreMatchView } from './connection-health.mjs?v=0969';
import {createPointerSelect,pointerOnlyButton} from './pointer-settings.mjs?v=079';
export function createMultiplayer(game,{onMapChange=()=>{},onLobbyMap=()=>{},onRoomReset=()=>{game.reset();},onControlReset=()=>{},onAudioUnlock=()=>{},getAudioStatus=()=>''}={}){
 const params=new URLSearchParams(location.search);
 if(params.get('online')!=='1')return null;
 document.body.classList.add('online-mode');
 const panel=document.createElement('section');panel.className='online-panel';panel.setAttribute('aria-label','온라인 대기실');
 panel.innerHTML=`<div class="online-card">
 <div class="online-heading"><div><small>SUPABASE SEOUL · 연결이 끊기면 다음 방장이 복구를 시도합니다</small><h1>온라인 대전</h1></div><a href="./?v=${APP_VERSION}">혼자 플레이</a></div>
 <p id="netStatus" role="status">서버 연결 중…</p>
 <div class="net-audio"><button type="button" id="netMusicPrepare">음악 활성화</button><small id="netAudioStatus" role="status"></small></div>
 <p id="netLatency" aria-live="off">연결 상태 확인 중</p><button id="netReconnect" hidden>지금 다시 연결</button>
 <section id="netChoiceSection" class="net-character-section"><h2>내 캐릭터 선택</h2><div id="netCharacters"></div><p class="character-note">다른 참가자가 선택한 동물은 선택할 수 없습니다. 대기실에서 원하는 팀을 선택할 수 있습니다.</p></section>
 <div id="netEntry"><p>방 나가기를 누르면 직전 경기 피해량이 가장 높은 참가자가 방장이 됩니다. 첫 경기와 동점은 입장순입니다. 참가 시 직접 연결을 위해 방 참가자와 네트워크 주소가 공유될 수 있습니다. 신뢰하는 사람에게만 코드를 공유하세요.</p>
 <label>닉네임 <input id="netName" maxlength="16" autocomplete="nickname" placeholder="닉네임"></label>
 <div class="net-settings"><label>팀당 인원 <select id="netSize"><option value="1">1 vs 1</option><option value="2">2 vs 2</option><option value="3">3 vs 3</option><option value="4">4 vs 4</option><option value="5">5 vs 5</option><option value="6">6 vs 6</option></select></label>
 <label>경기장 <select id="netMap"><option value="glacier">빙하 경기장</option><option value="blossom">벚꽃 봄 마을</option><option value="candy">사탕 디저트 마을</option><option value="beach">여름 해변 마을</option><option value="space">우주전쟁 · 70초</option><option value="aqua">아쿠아 · 60초</option><option value="desert">사막 황금도시 · 60초</option><option value="sky">천공의 신전 (구름) · 50초</option><option value="volcano">화산 지옥 · 60초</option></select></label></div>
 <label>참가할 팀 <select id="netEntryTeam"><option value="auto">자동 배정</option><option value="0">블루팀</option><option value="1">그린팀</option></select></label>
 <button id="netCreate" class="primary">방 만들기</button>
 <label>초대 코드 <input id="netCode" maxlength="6" autocomplete="off" placeholder="6자리 코드"></label>
 <button id="netJoin">방 참가</button><button id="netSpectate">경기 관전</button>
 <details><summary>친구 이름 목록</summary><p>이 브라우저에만 저장됩니다. 친구의 방 코드를 받아 참가하세요.</p>
 <label>이름 <input id="friendName" maxlength="16" autocomplete="off"></label><button type="button" id="friendAdd">이름 저장</button>
 <div id="friendList"></div><p id="friendStatus" role="status"></p></details></div>
 <div id="netLobby" hidden><div class="net-invite">방 코드 <strong id="netRoomCode"></strong> <button id="netCopy">초대 링크 복사</button></div>
 <label id="netLanLabel" hidden>같은 네트워크 주소 <select id="netLan"></select></label>
 <label>초대 주소 <input id="netInviteUrl" readonly></label>
 <section class="net-team-picker" id="netLobbyMapSection">
 <h2>대기실 경기 설정</h2><label>AI 난이도 <select id="netDifficulty"><option value="easy">초급</option><option value="normal">중급</option><option value="hard">고급</option></select></label>
 <label>경기장 <select id="netLobbyMap" aria-label="대기실 경기장"><option value="glacier">빙하 경기장</option><option value="blossom">벚꽃 봄 마을</option><option value="candy">사탕 디저트 마을</option><option value="beach">여름 해변 마을</option><option value="space">우주전쟁 · 70초</option><option value="aqua">아쿠아 · 60초</option><option value="desert">사막 황금도시 · 60초</option><option value="sky">천공의 신전 (구름) · 50초</option><option value="volcano">화산 지옥 · 60초</option></select></label>
 <p id="netLobbyMapStatus" role="status"></p></section>
 <section id="netTeamPicker" class="net-team-picker" aria-label="팀 선택">
 <h2>팀 선택</h2><div class="net-team-options">
 <button type="button" data-team="0">블루팀</button><button type="button" data-team="1">그린팀</button>
 </div><p>빈자리가 있는 팀으로 이동할 수 있습니다. 팀을 바꾸면 준비가 취소됩니다.</p></section>
 <div id="netMembers"></div><p id="netResult"></p>
 <section id="netBotLabel"><h3>팀별 AI 참가</h3><p id="netBotStatus" role="status"></p>
 <div class="net-actions"><button type="button" data-ai="0" data-delta="-1">블루 −</button><button type="button" data-ai="0" data-delta="1">블루 +</button>
 <button type="button" data-ai="1" data-delta="-1">그린 −</button><button type="button" data-ai="1" data-delta="1">그린 +</button></div>
 <label><input type="checkbox" id="netBots"> 남은 자리 모두 AI로 채우기</label></section>
 <div class="net-actions"><button id="netReady" class="primary">준비</button><button id="netStart">경기 시작</button><button id="netLeave">방 나가기</button></div>
 </div><p id="netError" role="alert"></p></div>`;
 document.body.append(panel);
 const exit=document.createElement('button');exit.className='net-exit';exit.textContent='온라인 방 나가기';exit.hidden=true;document.body.append(exit);
 const badge=document.createElement('div');
 badge.setAttribute('aria-label','온라인 연결 지연');
 badge.hidden=true;
 const strip=document.createElement('div');
 strip.style.cssText='position:fixed;right:max(8px,env(safe-area-inset-right));top:36px;z-index:50;display:flex;align-items:center;gap:5px;pointer-events:none;max-width:46vw';
 badge.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:#102537dd;color:white;padding:4px 6px;border-radius:7px;font:clamp(10px,1.4vw,12px) sans-serif';
 exit.style.cssText='position:static;pointer-events:auto;flex:none;font-size:11px;padding:6px;white-space:nowrap';
 strip.append(badge,exit);document.body.append(strip);
 const header=document.querySelector('.arena-head');
 function placeStrip(){
  if(header)strip.style.top=Math.max(32,Math.ceil(header.getBoundingClientRect().bottom)+4)+'px';
 }
 if(header&&typeof ResizeObserver!=='undefined')new ResizeObserver(placeStrip).observe(header);
 window.addEventListener('resize',placeStrip);

 const $=id=>panel.querySelector('#'+id);
 // Some private or embedded browsers throw even on reading window.localStorage.
 let storage;
 try{storage=window.localStorage;}catch{}
 function showFriends(){
  const list=$('friendList');list.replaceChildren();
  for(const name of listFriends(storage)){
   const row=document.createElement('div'),label=document.createElement('span'),remove=document.createElement('button');
   label.textContent=name+' ';remove.type='button';remove.textContent='삭제';remove.setAttribute('aria-label',name+' 삭제');
   remove.onclick=()=>{try{removeFriend(storage,name);showFriends();$('friendStatus').textContent='삭제했습니다.';}catch{$('friendStatus').textContent='저장소에 접근할 수 없습니다.';}};
   row.append(label,remove);list.append(row);
  }
 }
 $('friendAdd').onclick=()=>{try{addFriend(storage,$('friendName').value);$('friendName').value='';$('friendStatus').textContent='이름을 저장했습니다.';showFriends();}catch(e){$('friendStatus').textContent=e.message;}};
 showFriends();
 const initialMap=params.get('map');
 if(Array.from($('netMap').options).some(option=>option.value===initialMap))$('netMap').value=initialMap;
 const mapHint=document.createElement('p');
 mapHint.className='arena-note';
 $('netEntry').querySelector('.net-settings').after(mapHint);
 function describeMap(id){
  mapHint.textContent=({sky:'20초부터 신전이 빛에 잠겨요. 바닥의 빛이 1초 뒤 아이템으로 바뀝니다.',volcano:'10초마다 화산이 폭발해요. 60초를 채우면 드래곤이 경기장을 불길로 덮습니다.'})[id]??'';
  mapHint.hidden=!mapHint.textContent;
  mapHint.dataset.arena=id;
 }
 $('netMap').addEventListener('change',()=>describeMap($('netMap').value));
 describeMap($('netMap').value);
 createPointerSelect($('netSize'));createPointerSelect($('netMap'));
 const lobbyMapPicker=createPointerSelect($('netLobbyMap'));
 const getSaved=()=>{try{return JSON.parse(sessionStorage.getItem('bomblink-seoul-room')||'null');}catch{return null;}};
 const save=v=>{try{if(v)sessionStorage.setItem('bomblink-seoul-room',JSON.stringify(v));else sessionStorage.removeItem('bomblink-seoul-room');}catch{}};
 const loopback=false;
 let lanAddresses=[];
 if(loopback)fetch('/network').then(r=>r.json()).then(data=>{
  lanAddresses=data.addresses||[];
  for(const address of lanAddresses){const opt=document.createElement('option');opt.value=address;opt.textContent=address;$('netLan').append(opt);}
  $('netLanLabel').hidden=!lanAddresses.length;refreshInvite();
 }).catch(()=>{});
 function inviteUrl(){
  const url=new URL(location.href);url.search='';url.hash='';
  if(loopback&&$('netLan').value)url.hostname=$('netLan').value;
  url.searchParams.set('online','1');url.searchParams.set('v',APP_VERSION);if(params.get('seoul')==='0')url.searchParams.set('seoul','0');if(code)url.searchParams.set('room',code);
  return url.toString();
 }
 function refreshInvite(){$('netInviteUrl').value=code?inviteUrl():'';}
 $('netLan').onchange=refreshInvite;
 let spectator=false,saved=getSaved(),socket=null,lobby=null,myId=null,code=null,retry=null,stopped=false,resuming=false,roomReady=false;
 let attempts=0,lastPong=0,entryCharacter=1;
 const rtt=createRttTracker(),health=createMatchHealth();
 let controlsBlocked=true;
 const playback=createSnapshotPlayback();
 const feedback=createInputFeedback();
 const resultsAck=createResultsAcknowledgment({closedMatchId:saved?.closedMatchId,persist:closedMatchId=>{if(saved){saved={...saved,closedMatchId};save(saved);}}});
 let applied=null;
 function blockControls(force=false){
  if(force||!controlsBlocked){controlsBlocked=true;movement.reset();feedback.clear();playback.resetInput();onControlReset();}
 }
 function clearPlayback(keepHealth=false){if(!keepHealth)health.reset();blockControls();feedback.clear();playback.clear();movement.reset();game.localAuthoritative=null;applied=null;game.renderPositions=null;game.renderSnapshotTime=null;}
 function resetRoom(){clearPlayback();onRoomReset();}
 function applyState(state){
  const oldMap=game.map;Object.assign(game,state);game.water=unpackWater(state.water,state.waterFormat);game.selected=myId??0;
  if(oldMap!==game.map)onMapChange();
  applied=state;
 }
 function advance(now,visible=true){
  if(roomReady&&lobby?.phase==='playing'){
   const state=health.status(resultsAck.matchId,now);
   if(state==='stale'||state==='waiting'){
    blockControls();
    if(state==='stale'){badge.textContent='연결 지연 · 조작 대기';badge.style.color='#ffd378';}
    return;
   }
   if(state==='slow'){badge.textContent='연결 불안정';badge.style.color='#ffd378';}
  }
  // Incoming messages and host clock remain authoritative while hidden.
  if(!visible)return;
  const sample=playback.sample(now,myId);if(!sample)return;
  if(applied!==sample.state)applyState(sample.state);
  game.shots=sample.shots;game.actions=sample.actions;game.elapsed=sample.time;game.renderPositions=sample.positions;game.renderSnapshotTime=sample.state.elapsed;
  game.localAuthoritative=sample.localPlayer;
 }
 const picker=createCharacterPicker($('netCharacters'),character=>{
  if(!lobby){entryCharacter=character;picker.setSelected(character);return;}
  if(lobby.phase==='lobby'){if(!send({type:'character',character}))error('서버에 연결되지 않았습니다.');else error('');}
 });
 picker.setSelected(entryCharacter);
 let qaRtt=null,qaRttSeq=0;
 function ping(){
  if(socket?.readyState!==WebSocket.OPEN)return;
  const id=rtt.start(performance.now(),{measure:!document.hidden});
  if(!send({type:'ping',id,lobbyPhase:lobby?.phase??null,lobbyMatchId:lobby?.matchId??null,lobbyRevision:lobby?.revision??null}))rtt.cancel(id);
 }
 function scheduleReconnect(){
  if(stopped)return;
  clearTimeout(retry);
  retry=setTimeout(connect,retryDelay(attempts++));
  $('netReconnect').hidden=false;
 }
 try{$('netName').value=storage?.getItem('bomblink-name')||'';}catch{}
 $('netCode').value=(params.get('room')||'').toUpperCase().slice(0,6);
 const teamButtons=[...panel.querySelectorAll('[data-team]')];
 const movement=directionStream(message=>send(message),dir=>{
  if(params.get('feedback')!=='0')playback.direction(myId,dir,performance.now());
  feedback.direction(game.localAuthoritative??game.players[myId],dir,game.map,game.elapsed);
 });
 const send=msg=>{
  if(socket?.readyState!==WebSocket.OPEN)return false;
  if(['input','throw','ability'].includes(msg.type)){
   if(!resultsAck.matchId)return false;
   msg={...msg,matchId:resultsAck.matchId};
  }
  try{socket.send(JSON.stringify(msg));return true;}catch{return false;}
 };
 const error=s=>{$('netError').textContent=s||'';};
 const status=s=>{$('netStatus').textContent=s;};
 const aiSuffix=()=>{const n=lobby?.members.filter(m=>m.temporaryAI).length??0;return n?' · AI 대체 '+n+'명':''};
 function display(){
  $('netEntry').hidden=!!lobby;$('netLobby').hidden=!lobby;
  panel.hidden=!!lobby&&lobby.phase==='playing'&&game.state!=='ended'&&!resultsAck.closed&&roomReady&&socket?.readyState===WebSocket.OPEN&&health.allows(resultsAck.matchId,performance.now());
  if(panel.hidden&&exit.hidden)requestAnimationFrame(placeStrip);
  exit.hidden=!panel.hidden;badge.hidden=!(lobby?.phase==='playing'&&panel.hidden);
  $('netChoiceSection').hidden=!!lobby&&lobby.phase!=='lobby';
  const me=lobby?.members.find(m=>m.id===myId);
  picker.setSelected(me?.character??entryCharacter);
  picker.setUnavailable(lobby?[...lobby.members.filter(m=>m.id!==myId),...(lobby.ai??[]).filter(b=>!b.auto)].map(m=>m.character):[]);
  picker.setEnabled(!lobby||lobby.phase==='lobby'&&roomReady&&socket?.readyState===WebSocket.OPEN);
  if(!lobby)return;
  if(panel.hidden&&aiSuffix())badge.textContent='온라인'+aiSuffix();
  const host=lobby.host===myId,compatible=lobby.version===APP_VERSION,connected=roomReady&&socket?.readyState===WebSocket.OPEN;
  if(!compatible)error('게임 버전이 다릅니다. 방장과 참가자 모두 새로고침한 뒤 새 방에서 만나세요.');
  $('netLobbyMapSection').hidden=lobby.phase!=='lobby';
  $('netDifficulty').value=lobby.difficulty??'normal';
  $('netDifficulty').disabled=!host||!connected||!compatible||lobby.phase!=='lobby';
  $('netLobbyMap').value=lobby.map;
  $('netLobbyMap').disabled=!host||!connected||!compatible||lobby.phase!=='lobby';
  lobbyMapPicker.sync();
  $('netLobbyMapStatus').textContent=host?'경기장을 변경하면 모든 참가자의 준비가 취소됩니다.':'방장이 선택한 경기장입니다.';
  $('netTeamPicker').hidden=lobby.phase!=='lobby';
  for(const button of teamButtons){
   const team=Number(button.dataset.team),count=lobby.members.filter(m=>m.team===team).length+(lobby.ai??[]).filter(m=>m.team===team&&!m.auto).length;
   const selected=me?.team===team;
   button.textContent=(team?'그린팀':'블루팀')+' '+count+'/'+lobby.size+(selected?' · 내 팀':count>=lobby.size?' · 정원 초과':'');
   button.setAttribute('aria-pressed',String(selected));
   button.disabled=selected||count>=lobby.size||lobby.phase!=='lobby'||!connected||!compatible;
  }
  $('netRoomCode').textContent=lobby.code;refreshInvite();
  status(lobby.size+' vs '+lobby.size+' · '+({glacier:'빙하',blossom:'벚꽃 봄 마을',candy:'사탕 디저트 마을',beach:'여름 해변 마을',space:'우주전쟁',aqua:'아쿠아',desert:'사막 황금도시',sky:'천공의 신전',volcano:'화산 지옥'}[lobby.map]??'빙하')+' · '+lobby.members.filter(m=>m.online).length+'명 접속 · AI '+(lobby.ai??[]).length+'명');
  const members=$('netMembers');members.replaceChildren();
  for(const team of [0,1]){
   const group=document.createElement('div');group.className='net-team';
   const title=document.createElement('b');const humans=lobby.members.filter(m=>m.team===team);const bots=(lobby.ai??[]).filter(b=>b.team===team);title.textContent=(team?'그린 팀':'블루 팀')+' · '+(humans.length+bots.length)+' / '+lobby.size+'명';group.append(title);
   for(const m of lobby.members.filter(m=>m.team===team)){
    const row=document.createElement('div');row.textContent=m.name+' · '+(GUARDIANS[m.character]?.[0]??'캐릭터 미선택')+(m.id===myId?' (나)':'')+(m.id===lobby.host?' · 방장':m.id===lobby.nextHost?' · 다음 방장':'')+' · '+(!m.online?(m.temporaryAI?'연결 끊김 · AI 임시 조작':'연결 끊김'):m.ready?'준비 완료':'대기');group.append(row);
   }
   for(const bot of (lobby.ai??[]).filter(b=>b.team===team)){
    const row=document.createElement('div');row.className='net-ai-member';row.textContent=bot.name+' · '+(GUARDIANS[bot.character]?.[0]??'AI')+' · '+(bot.auto?'자동 배정':'준비 완료');group.append(row);
   }
   for(let i=humans.length+bots.length;i<lobby.size;i++){const row=document.createElement('div');row.className='net-empty-slot';row.textContent='빈 자리';group.append(row);}
   members.append(group);
  }
  $('netReady').hidden=lobby.phase!=='lobby'||spectator;$('netReady').disabled=!connected||!compatible;$('netReady').textContent=me?.ready?'준비 취소':'준비';
  $('netStart').hidden=!host||lobby.phase!=='lobby';$('netStart').textContent=lobby.phase==='ended'?'대기실로 돌아가기':'경기 시작';
  $('netBotLabel').hidden=!host||lobby.phase!=='lobby';
  $('netBots').checked=!!lobby.fillBots;
  $('netBots').disabled=!host||!connected||!compatible||lobby.phase!=='lobby';
  $('netBotStatus').textContent=lobby.fillBots?'자동 AI 배정 완료 · 새 참가자가 들어오면 자동 AI 자리를 대신합니다.':'블루 AI '+(lobby.ai??[]).filter(b=>b.team===0).length+'명 · 그린 AI '+(lobby.ai??[]).filter(b=>b.team===1).length+'명';
  for(const b of panel.querySelectorAll('[data-ai]')){
   const team=Number(b.dataset.ai),delta=Number(b.dataset.delta);
   const ai=(lobby.ai??[]).filter(x=>x.team===team&&!x.auto).length,humans=lobby.members.filter(x=>x.team===team).length;
   b.disabled=!host||!connected||!compatible||lobby.phase!=='lobby'||!!lobby.fillBots||(delta>0?ai+humans>=lobby.size:ai===0);
  }
  $('netStart').disabled=!compatible||!connected;
  $('netResult').textContent=lobby.phase==='ended'?(resultsAck.closed?'결과 확인 완료 · 남은 확인 '+(lobby.results?.pending??'')+'명'+(lobby.results?.reconnecting?' (재접속 대기 '+lobby.results.reconnecting+'명)':'')+' · 최대 60초 후 자동 복귀':'경기 결과를 확인해 주세요.'):(resultsAck.closed?'대기실 복귀 중…':'');
 }
 function connect(){

  if(stopped)return;
  roomReady=false;health.reset();blockControls(!!lobby);


  try{
   socket=new CloudSocket();
  }catch{
   status('연결할 수 없습니다. 브라우저의 네트워크 설정을 확인해 주세요.');scheduleReconnect();return;
  }
  const current=socket;
  const cancelDeadline=armConnectionDeadline({
   isConnecting:()=>socket===current&&current.readyState===WebSocket.CONNECTING,
   onSlow:()=>{status('서버 응답을 기다리고 있습니다…');$('netReconnect').hidden=false;},
   onTimeout:()=>{
    // A stalled handshake must not strand the lobby indefinitely.
    socket=null;try{current.close();}catch{}
    $('netLatency').textContent='연결 시간 초과';
    status('서버 응답이 늦어 자동으로 다시 연결합니다…');
    scheduleReconnect();
   }
  });
  current.onopen=()=>{
   cancelDeadline();
   if(socket!==current)return;
   current.onopen=null;
   rtt.reset();qaRtt=null;lastPong=performance.now();status('서버 연결 완료');error('');$('netReconnect').hidden=true;
   // Avoid blocking the first pong behind synchronous canvas and UI setup.
   // Refresh once after the initial paint, then use the normal heartbeat.
   for(const wait of [0,1000])setTimeout(()=>{if(socket===current)ping();},wait);
   if(saved&&(!params.get('room')||params.get('room')===saved.code)){resuming=true;send({type:'resume',code:saved.code,token:saved.token});}display();
  };
  current.onmessage=e=>{
   if(socket!==current)return;
   let msg;try{msg=JSON.parse(e.data);}catch{return;}
   if(msg.type==='recovering'){
    status('방장 연결 확인 중…');badge.textContent='방장 연결 확인 중';blockControls(true);return;
   }
   if(msg.type==='passing'){
    status('다음 방장에게 경기를 넘기는 중입니다.');badge.textContent='방장 인계 중';blockControls(true);return;
   }
   if(msg.type==='migrating'){
    roomReady=false;blockControls(true);clearPlayback();resuming=!current.host;
    status('방장을 변경하고 있습니다.');badge.textContent='방장 변경 중';return;
   }
   if(msg.type==='pong'){
    const now=performance.now(),sample=rtt.accept(msg.id,now,{measure:!document.hidden});
    if(sample){
     lastPong=now;if(!resuming)attempts=0;
     if(sample.heartbeatOnly)return;
     qaRtt={seq:++qaRttSeq,at:now,ms:sample.latest};
     $('netLatency').textContent=(current.host?'방장 · 로컬 판정 ':current.peer?'방장 RTT ':'Supabase RTT ')+sample.latest+' ms'+(sample.count>=5?' · 최근 '+sample.count+'회 p50 '+sample.p50+' / p95 '+sample.p95+' ms':'');
     if(current.host)$('netLatency').textContent='방장 · 이 브라우저에서 경기 판정';
     if(current.peer&&current.routeStats){
      current.routeStats().then(route=>{
       if(socket!==current||!route||health.status(resultsAck.matchId,performance.now())==='stale')return;
       const label=route.route==='realtime'?'Supabase 보조 연결':route.route==='direct'?'직접 연결':route.route==='relay'?'중계 연결':'경로 확인 중';
       const detail=label+(route.rtt!==null?' · ICE '+route.rtt+' ms':'');
       badge.textContent=detail+' · RTT '+sample.latest+' ms'+aiSuffix();
       $('netLatency').textContent=badge.textContent+(current.relayReason?' · '+current.relayReason:'')+' · p50 '+sample.p50+' / p95 '+sample.p95+' ms';
      });
     }
     if(health.status(resultsAck.matchId,now)!=='stale')badge.textContent=(current.host?'방장 · 로컬 판정':current.peer?'방장 RTT '+sample.latest+' ms':'Supabase '+sample.latest+' ms')+aiSuffix();
    }
   }else if(msg.type==='welcome'){attempts=0;health.reset();spectator=msg.role==='spectator';game.spectating=spectator;myId=msg.id;code=msg.code;roomReady=true;rtt.reset();queueMicrotask(ping);saved=spectator?null:{code,token:msg.token,closedMatchId:resultsAck.closedMatchId};save(saved);resuming=false;error('');}
   else if(msg.type==='lobby'){
    if(!roomReady||msg.code!==code)return;
    error('');const previous=lobby;lobby=msg;onLobbyMap(msg.map);
    const changed=resultsAck.onLobby(msg.phase,msg.matchId,msg.results?.closed?.includes(myId));
    // A confirmed lobby/new round cancels obsolete result dialogs, playback,
    // input, and sound even when the user never pressed the close button.
    if((msg.phase==='lobby'&&(previous?.phase!=='lobby'||game.state!=='ready'))||changed||resultsAck.closed&&game.state!=='ready')resetRoom();
    // Spectators don't occupy slots. Leave the room when its match is over
    // and everyone returned; do not strand them in an unplayable lobby.
    if(spectator&&msg.phase==='lobby'){send({type:'leave'});display();return;}
    const me=msg.members.find(m=>m.id===myId);if(validCharacter(me?.character))entryCharacter=me.character;game.networkNames=Object.fromEntries([...msg.members,...(msg.ai??[])].map(m=>[m.id,m.name]));display();
   }
   else if(msg.type==='launch'){
    if(roomReady&&msg.matchId===resultsAck.matchId&&game.state==='running'&&!resultsAck.closed)
     playback.pushLaunch(msg,myId,performance.now());
   }
   else if(msg.type==='motion'){if(roomReady&&msg.matchId===resultsAck.matchId&&game.state==='running'&&!resultsAck.closed)playback.pushLocalMotion(msg,myId);}
   else if(msg.type==='state'){
    if(!roomReady)return;
    const state=msg.state,previousState=game.state;
    // Resuming a socket can replay a finished match. A player who has already
    // dismissed the result stays in the lobby and re-sends the idempotent ack.
    if(resultsAck.onSnapshot(state.state,msg.matchId,send)){if(resultsAck.closed){clearPlayback();display();}return;}
    const arrival=performance.now(),recovering=controlsBlocked,oldStatus=health.status(msg.matchId,arrival);
    const freshness=health.receiveFrame(msg.matchId,arrival,state);
    if(freshness==='old'||freshness==='duplicate'&&(oldStatus==='stale'||recovering))return;
    if(state.state==='running'){
     // A temporary stall on the same socket keeps the waypoint path.
     // A real reconnect/migration resets the playback separately.
     if(recovering&&applied&&oldStatus!=='stale'){playback.clear();applied=null;}
     controlsBlocked=false;
     if(oldStatus!=='live'){badge.style.color='white';badge.textContent=recovering?'연결 복구 완료':'온라인 연결';}
     playback.push(state,performance.now());
     if(!applied||game.state!=='running'){applyState(state);display();}
     // During host adoption the restored room may wait for other players.
     // A lobby broadcast while its world clock is temporarily stale opens
     // the lobby overlay. A subsequently fresh running frame must close it
     // even when a previous running snapshot is already applied.
     else if(shouldRestoreMatchView({phase:lobby?.phase,frameFreshness:freshness,panelHidden:panel.hidden,resultsClosed:resultsAck.closed}))display();
    }else{clearPlayback(true);applyState(state);if(game.state==='ended'||(game.state==='countdown'&&previousState!=='countdown'))display();}
   }else if(msg.type==='left'){

    saved=null;save(null);spectator=false;game.spectating=false;roomReady=false;lobby=null;myId=null;code=null;resultsAck.clear();resetRoom();display();status('방에서 나왔습니다.');
   }else if(msg.type==='error'){
    if(msg.code==='VERSION_MISMATCH'||msg.code==='SESSION_REPLACED'||resuming&&resumeErrorTerminal(msg.code)){
     saved=null;save(null);spectator=false;game.spectating=false;resuming=false;roomReady=false;lobby=null;myId=null;code=null;resultsAck.clear();resetRoom();display();
    }else if(resuming){
     roomReady=false;resuming=false;clearPlayback();
     error(msg.message);display();status('참가 정보를 유지하고 다시 연결합니다…');
     const old=socket;socket=null;old?.close();scheduleReconnect();return;
    }
    error(msg.message);if(lobby)display();
   }
  };
  current.onclose=e=>{
   cancelDeadline();
   if(socket!==current||stopped)return;
   roomReady=false;resuming=false;blockControls(!!lobby);clearPlayback();display();panel.hidden=false;exit.hidden=true;picker.setEnabled(!lobby);
   $('netLatency').textContent='연결 끊김';
   if(e.code===4001){
    saved=null;save(null);lobby=null;myId=null;code=null;resultsAck.clear();resetRoom();display();
    error('다른 연결에서 이 참가 정보를 사용하고 있습니다.');
   }else if(spectator){spectator=false;game.spectating=false;lobby=null;myId=null;code=null;resultsAck.clear();resetRoom();display();error('관전 연결이 종료되었습니다. 방 코드를 입력해 다시 관전하세요.');}else error('서버 연결을 확인하세요.');
   badge.hidden=true;status('연결이 끊겼습니다. 재연결 중…');scheduleReconnect();
  };
  current.onerror=()=>{};
  if(current.readyState===WebSocket.OPEN)current.onopen();
 }
 function enter(type){
  const name=$('netName').value.trim();if(!validCharacter(entryCharacter)){error('캐릭터를 선택하세요.');return;}if(!name){error('닉네임을 입력하세요.');return;}
  try{storage?.setItem('bomblink-name',name);}catch{}
  error('');
  if(type==='create')onLobbyMap($('netMap').value);
  const team=$('netEntryTeam').value;
  if(!send({type,name,...(team==='auto'?{}:{team:Number(team)}),character:entryCharacter,code:$('netCode').value.trim().toUpperCase(),size:Number($('netSize').value),map:$('netMap').value}))error('서버에 연결되지 않았습니다.');
 }
 $('netDifficulty').onchange=()=>{if(!send({type:'difficulty',difficulty:$('netDifficulty').value}))error('난이도 변경을 전송할 수 없습니다.');};
 $('netLobbyMap').onchange=()=>{
  if(!lobby||lobby.host!==myId||lobby.phase!=='lobby'||!send({type:'map',map:$('netLobbyMap').value})){
   error('경기장 설정을 전송할 수 없습니다.');display();
  }else{error('');$('netLobbyMapStatus').textContent='경기장 변경 확인 중…';}
 };
 for(const button of teamButtons)button.onclick=()=>{
  if(!send({type:'team',team:Number(button.dataset.team)}))error('서버에 연결되지 않았습니다.');else error('');
 };
 for(const button of panel.querySelectorAll('[data-ai]')){pointerOnlyButton(button);button.onclick=()=>{
  if(!lobby||lobby.version!==APP_VERSION)return error('방장과 참가자 모두 새로고침한 뒤 방을 다시 만들어 주세요.');
  error('');if(!send({type:'aiDelta',team:Number(button.dataset.ai),delta:Number(button.dataset.delta)}))error('서버에 연결되지 않았습니다.');
 };}
 $('netMusicPrepare').onclick=()=>{onAudioUnlock();$('netAudioStatus').textContent=getAudioStatus();};
 $('netBots').onchange=()=>{error('');if(!send({type:'fillBots',value:$('netBots').checked})){error('서버에 연결되지 않았습니다.');display();}};
 $('netCreate').onclick=()=>enter('create');$('netSpectate').onclick=()=>enter('spectate');
 $('netJoin').onclick=()=>enter('join');
 $('netReady').onclick=()=>send({type:'ready',value:!lobby?.members.find(m=>m.id===myId)?.ready});
 $('netStart').onclick=()=>send({type:'start',fillBots:!!lobby?.fillBots});
 exit.onclick=()=>{if(send({type:'leave'}))exit.hidden=true;};
 $('netLeave').onclick=()=>{if(send({type:'leave'})){movement.reset();}else{saved=null;save(null);location.href='?online=1&v='+encodeURIComponent(APP_VERSION);}};
 $('netCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText(inviteUrl());error('초대 링크를 복사했습니다.');}
  catch{$('netInviteUrl').focus();$('netInviteUrl').select();error('초대 주소를 선택했습니다. 복사해서 공유하세요.');}
 };
 const heartbeat=setInterval(()=>{
  const now=performance.now();
  const action=heartbeatAction({open:socket?.readyState===WebSocket.OPEN,hidden:document.hidden,lastPong,now,
   playingGuest:roomReady&&lobby?.phase==='playing'&&!socket?.host,frameAge:health.age(resultsAck.matchId,now)});
  if(action==='idle')return;
  if(action==='reconnect'){
   const previous=socket;socket=null;previous.close();
   roomReady=false;resuming=false;blockControls(!!lobby);clearPlayback();if(spectator){spectator=false;game.spectating=false;lobby=null;myId=null;code=null;resultsAck.clear();resetRoom();}display();panel.hidden=false;exit.hidden=true;picker.setEnabled(!lobby);badge.hidden=true;
   $('netLatency').textContent='연결 지연';status('연결이 지연되어 재연결 중…');scheduleReconnect();return;
  }
  ping();
 },PING_INTERVAL_MS);
 $('netReconnect').onclick=()=>{
  clearTimeout(retry);attempts=0;
  const previous=socket;socket=null;
  if(previous&&previous.readyState<2)previous.close();
  if(spectator){spectator=false;game.spectating=false;lobby=null;myId=null;code=null;resultsAck.clear();resetRoom();}
  connect();
 };
 let hiddenAt=null;
 document.addEventListener('visibilitychange',()=>{if(document.hidden){blockControls();feedback.clear();playback.resetInput();hiddenAt=performance.now();return;}const now=performance.now();if(hiddenAt!==null&&now-hiddenAt>1000)playback.resume(now);hiddenAt=null;if(socket?.readyState===WebSocket.OPEN){lastPong=now;ping();}});
 window.addEventListener('online',()=>{
  if(stopped||roomReady)return;
  clearTimeout(retry);attempts=0;
  const old=socket;socket=null;old?.close();connect();
 });
 window.addEventListener('offline',()=>{
  if(stopped||!lobby)return;
  roomReady=false;resuming=false;blockControls(!!lobby);clearPlayback();display();
  status('인터넷 연결이 끊겼습니다. 연결 복구를 기다립니다.');
  const old=socket;socket=null;old?.close();scheduleReconnect();
 });
 window.addEventListener('beforeunload',()=>{stopped=true;clearTimeout(retry);clearInterval(heartbeat);socket?.close();});
 connect();
 return {
  updateAudioStatus(){$('netAudioStatus').textContent=getAudioStatus();},
  get inLobby(){return !panel.hidden;},
  get spectator(){return spectator;},
  get matchId(){return resultsAck.matchId;},
  get confirmedElapsed(){return game.state==='running'?(playback.latestElapsed??game.elapsed):game.elapsed;},
  qaNetwork(now){const transport=!roomReady?'disconnected':socket?.host?'host-local':socket?.peer?.relay?'relay':socket?.peer?'direct':'connecting';return {transport,status:health.status(resultsAck.matchId,now),rtt:transport==='relay'||transport==='direct'?qaRtt:null};},
  get active(){return roomReady&&socket?.readyState===WebSocket.OPEN&&!!lobby&&lobby.phase==='playing'&&!resultsAck.closed&&!controlsBlocked&&health.allows(resultsAck.matchId,performance.now());},
  advance,feedback:params.get('feedback')==='0'?null:feedback,
  closeResults(){
   if(spectator){send({type:'leave'});spectator=false;game.spectating=false;return;}
   clearPlayback();
   const sent=resultsAck.close(send);
   display();panel.hidden=false;exit.hidden=true;badge.hidden=true;
   if(!sent)status('재연결 후 대기실로 돌아갑니다.');
  },
  input(dir){
   if(!spectator&&this.active&&game.state==='running')movement.update(dir,socket.peer?.relay);
  },
  ability(){if(!spectator&&this.active)send({type:'ability'});},
  throw(power,probe){
   if(spectator||!this.active||game.state!=='running')return;
   const p=game.localAuthoritative??game.players[myId],now=performance.now();
   const preview=params.get('feedback')!=='0';
   if(preview)playback.previewKick(p,game.throwTargets(myId,p),power,probe,now,game.renderPositions?.get(myId));
   if(!send({type:'throw',power,probe})){playback.cancelKick();return}
   feedback.release(p,game.elapsed);
  },
 };
}

