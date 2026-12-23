export function createMultiplayer(game,{onMapChange=()=>{}}={}){
 const params=new URLSearchParams(location.search);
 if(params.get('online')!=='1')return null;
 document.body.classList.add('online-mode');
 const panel=document.createElement('section');panel.className='online-panel';panel.setAttribute('aria-label','온라인 대기실');
 panel.innerHTML=`<div class="online-card">
 <div class="online-heading"><div><small>BOMBLINK MULTIPLAYER</small><h1>온라인 대전</h1></div><a href="./">혼자 플레이</a></div>
 <p id="netStatus" role="status">서버 연결 중…</p>
 <div id="netEntry">
 <label>닉네임 <input id="netName" maxlength="16" autocomplete="nickname" placeholder="닉네임"></label>
 <div class="net-settings"><label>팀당 인원 <select id="netSize"><option value="1">1 vs 1</option><option value="2">2 vs 2</option><option value="3">3 vs 3</option><option value="4">4 vs 4</option><option value="5">5 vs 5</option><option value="6">6 vs 6</option></select></label>
 <label>경기장 <select id="netMap"><option value="glacier">빙하 경기장</option><option value="garden">황금 정원 경기장</option></select></label></div>
 <button id="netCreate" class="primary">방 만들기</button>
 <label>초대 코드 <input id="netCode" maxlength="6" autocomplete="off" placeholder="6자리 코드"></label>
 <button id="netJoin">방 참가</button></div>
 <div id="netLobby" hidden><div class="net-invite">방 코드 <strong id="netRoomCode"></strong> <button id="netCopy">초대 링크 복사</button></div>
 <label id="netLanLabel" hidden>같은 네트워크 주소 <select id="netLan"></select></label>
 <label>초대 주소 <input id="netInviteUrl" readonly></label>
 <div id="netMembers"></div><p id="netResult"></p>
 <label id="netBotLabel"><input type="checkbox" id="netBots"> 빈자리를 AI로 채우기</label>
 <div class="net-actions"><button id="netReady" class="primary">준비</button><button id="netStart">경기 시작</button><button id="netLeave">방 나가기</button></div>
 </div><p id="netError" role="alert"></p></div>`;
 document.body.append(panel);
 const exit=document.createElement('button');exit.className='net-exit';exit.textContent='온라인 방 나가기';exit.hidden=true;document.body.append(exit);

 const $=id=>panel.querySelector('#'+id);
 const getSaved=()=>{try{return JSON.parse(sessionStorage.getItem('bomblink-room')||'null');}catch{return null;}};
 const save=v=>{try{if(v)sessionStorage.setItem('bomblink-room',JSON.stringify(v));else sessionStorage.removeItem('bomblink-room');}catch{}};
 const loopback=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
 let lanAddresses=[];
 if(loopback)fetch('/network').then(r=>r.json()).then(data=>{
  lanAddresses=data.addresses||[];
  for(const address of lanAddresses){const opt=document.createElement('option');opt.value=address;opt.textContent=address;$('netLan').append(opt);}
  $('netLanLabel').hidden=!lanAddresses.length;refreshInvite();
 }).catch(()=>{});
 function inviteUrl(){
  const url=new URL(location.href);url.search='';url.hash='';
  if(loopback&&$('netLan').value)url.hostname=$('netLan').value;
  url.searchParams.set('online','1');if(code)url.searchParams.set('room',code);
  return url.toString();
 }
 function refreshInvite(){$('netInviteUrl').value=code?inviteUrl():'';}
 $('netLan').onchange=refreshInvite;
 let saved=getSaved(),socket=null,lobby=null,myId=null,code=null,lastSend=0,lastDir=undefined,retry=null,stopped=false,resuming=false;
 $('netName').value=localStorage.getItem('bomblink-name')||'';
 $('netCode').value=(params.get('room')||'').toUpperCase().slice(0,6);
 const send=msg=>{if(socket?.readyState===WebSocket.OPEN){socket.send(JSON.stringify(msg));return true;}return false;};
 const error=s=>{$('netError').textContent=s||'';};
 const status=s=>{$('netStatus').textContent=s;};
 function display(){
  $('netEntry').hidden=!!lobby;$('netLobby').hidden=!lobby;
  panel.hidden=!!lobby&&lobby.phase==='playing'&&socket?.readyState===WebSocket.OPEN;
  exit.hidden=!panel.hidden;
  if(!lobby)return;
  const host=lobby.host===myId,me=lobby.members.find(m=>m.id===myId);
  $('netRoomCode').textContent=lobby.code;refreshInvite();
  status(lobby.size+' vs '+lobby.size+' · '+(lobby.map==='glacier'?'빙하':'황금 정원')+' · '+lobby.members.filter(m=>m.online).length+'/'+lobby.size*2+'명');
  const members=$('netMembers');members.replaceChildren();
  for(const team of [0,1]){
   const group=document.createElement('div');group.className='net-team';
   const title=document.createElement('b');title.textContent=team?'그린 팀':'블루 팀';group.append(title);
   for(const m of lobby.members.filter(m=>m.team===team)){
    const row=document.createElement('div');row.textContent=m.name+(m.id===myId?' (나)':'')+(m.id===lobby.host?' · 방장':'')+' · '+(!m.online?'연결 끊김':m.ready?'준비 완료':'대기');group.append(row);
   }
   members.append(group);
  }
  $('netReady').hidden=lobby.phase!=='lobby';$('netReady').textContent=me?.ready?'준비 취소':'준비';
  $('netStart').hidden=!host||lobby.phase==='playing';$('netStart').textContent=lobby.phase==='ended'?'대기실로 돌아가기':'경기 시작';
  $('netBotLabel').hidden=!host||lobby.phase!=='lobby';
  $('netResult').textContent=lobby.phase==='ended'?(game.winner===null?'무승부':game.winner===0?'블루 팀 승리':'그린 팀 승리'):'';
 }
 function connect(){
  if(stopped)return;
  socket=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/socket');
  socket.onopen=()=>{status('서버 연결 완료');error('');if(saved){resuming=true;send({type:'resume',code:saved.code,token:saved.token});}};
  socket.onmessage=e=>{
   let msg;try{msg=JSON.parse(e.data);}catch{return;}
   if(msg.type==='welcome'){myId=msg.id;code=msg.code;saved={code,token:msg.token};save(saved);resuming=false;error('');}
   else if(msg.type==='lobby'){lobby=msg;game.networkNames=Object.fromEntries(msg.members.map(m=>[m.id,m.name]));display();}
   else if(msg.type==='state'){
    const state=msg.state,oldMap=game.map;
    Object.assign(game,state);game.water=new Map(state.water);game.selected=myId??0;
    if(oldMap!==game.map)onMapChange();
    if(game.state==='ended')display();
   }else if(msg.type==='left'){
    saved=null;save(null);lobby=null;myId=null;code=null;game.reset();display();status('방에서 나왔습니다.');
   }else if(msg.type==='error'){
    if(resuming){saved=null;save(null);resuming=false;lobby=null;myId=null;display();}
    error(msg.message);
   }
  };
  socket.onclose=()=>{
   status('연결이 끊겼습니다. 재연결 중…');panel.hidden=false;error('서버 연결을 확인하세요.');
   lastDir=undefined;if(!stopped)retry=setTimeout(connect,2000);
  };
  socket.onerror=()=>{};
 }
 function enter(type){
  const name=$('netName').value.trim();if(!name){error('닉네임을 입력하세요.');return;}
  localStorage.setItem('bomblink-name',name);error('');
  if(!send({type,name,code:$('netCode').value.trim().toUpperCase(),size:Number($('netSize').value),map:$('netMap').value}))error('서버에 연결되지 않았습니다.');
 }
 $('netCreate').onclick=()=>enter('create');$('netJoin').onclick=()=>enter('join');
 $('netReady').onclick=()=>send({type:'ready',value:!lobby?.members.find(m=>m.id===myId)?.ready});
 $('netStart').onclick=()=>send({type:lobby?.phase==='ended'?'rematch':'start',fillBots:$('netBots').checked});
 exit.onclick=()=>{if(send({type:'leave'}))exit.hidden=true;};
 $('netLeave').onclick=()=>{if(send({type:'leave'})){lastDir=undefined;}else{saved=null;save(null);location.href='?online=1';}};
 $('netCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText(inviteUrl());error('초대 링크를 복사했습니다.');}
  catch{$('netInviteUrl').focus();$('netInviteUrl').select();error('초대 주소를 선택했습니다. 복사해서 공유하세요.');}
 };
 window.addEventListener('beforeunload',()=>{stopped=true;clearTimeout(retry);});
 connect();
 return {
  get active(){return !!lobby&&lobby.phase==='playing';},
  input(dir){const now=performance.now();if(!this.active)return;if(now-lastSend>=50||dir!==lastDir){send({type:'input',dir:dir??null});lastSend=now;lastDir=dir;}},
  throw(power){if(this.active)send({type:'throw',power});},
 };
}
