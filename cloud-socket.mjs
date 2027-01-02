import {APP_VERSION} from './version.mjs?v=0969';
import {RoomRecovery} from './room-recovery.mjs?v=0969';
import {checkpoint,restore,successor} from './host-transfer.mjs?v=0969';
import {decodeRoster} from './roster-wire.mjs?v=0969';
import {relayIdentity,relayChannel,relayCompressionAvailable,selectRelayBatchPacket} from './cloud-relay.mjs?v=0969';
import {connectionRoute} from './connection-route.mjs';
import {Rooms} from './cloud-rooms.mjs?v=0969';
import {session} from './cloud-session.mjs?v=0969';
import {Bus} from './cloud-bus.mjs';

// Send the description immediately. ICE candidates discovered later travel
// independently, including candidates received while applying the remote SDP.
async function describe(link,type,broadcast){
 const {pc}=link,held=[];let sent=false,found=false,complete=false;
 const finish=()=>{
  if(!sent||found||link.empty||/^a=candidate:/m.test(pc.localDescription?.sdp??''))return;
  link.empty=true;
  broadcast({kind:'emptyIce'});
  link.checkRoute();
 };
 pc.onicecandidate=({candidate})=>{
  if(!candidate){complete=true;finish();return}
  const json=candidate.toJSON();if(!json.candidate)return;
  found=true;
  const packet={kind:'ice',candidate:json};
  if(sent)broadcast(packet);else held.push(packet);
 };
 await pc.setLocalDescription(await (type==='offer'?pc.createOffer():pc.createAnswer()));
 broadcast({kind:type,sdp:pc.localDescription.sdp});sent=true;
 for(const packet of held)broadcast(packet);
 if(complete||pc.iceGatheringState==='complete')finish();
}
async function applyDescription(link,description){
 await link.pc.setRemoteDescription(description);
 link.remoteReady=true;
 for(const candidate of link.ice.splice(0))await link.pc.addIceCandidate(candidate).catch(()=>{});
}
// Browser timers can be throttled to one callback per second in background
// tabs. Recover ordinary gaps using the engine's existing bounded steps.
// Do not replay minutes of suspended-device time or retroactively apply a
// newly received direction to the missed interval.
export const HOST_MAX_CATCHUP_SECONDS=2;
export function advanceHostClock(rooms,elapsedSeconds){
 if(!Number.isFinite(elapsedSeconds)||elapsedSeconds<=0)return false;
 const elapsed=Math.min(HOST_MAX_CATCHUP_SECONDS,elapsedSeconds);
 let past=Math.max(0,elapsed-.25),pickedUp=false;
 while(past>1e-8){
  const step=Math.min(.25,past);past-=step;
  if(rooms.tick(step,{catchUp:true}))pickedUp=true;
 }
 if(rooms.tick(Math.min(.25,elapsed)))pickedUp=true;
 return pickedUp;
}
export class CloudSocket{
 constructor(Transport=Bus,Peer=globalThis.RTCPeerConnection){
  this.Peer=Peer;this.readyState=0;this.links=new Map();this.earlyIce=new Map();
  this.recovery=new RoomRecovery(this);
  this.bus=new Transport(()=>{this.readyState=1;this.onopen?.()},()=>this.close(),m=>this.signal(m));
 }
 async routeStats(){return this.peer?.relay?{route:'realtime',rtt:null}:connectionRoute(this.peerConnection)}
 emit(obj){if(this.readyState===1)this.onmessage?.({data:JSON.stringify(obj)})}
 error(message){this.emit({type:'error',message})}
 reset(){
  this.recovery.clear();
  clearTimeout(this.transfer?.timer);clearInterval(this.transfer?.retry);
  this.transfer=null;this.identity=null;this.earlyIce.clear();this.rooms=null;
  clearTimeout(this.deadline);clearInterval(this.tick);
  clearTimeout(this.fallback);this.bus.leave();this.pending=null;this.host=null;this.peer=null;this.peerConnection=null;
  const old=[...this.links.values()];this.links.clear();
  for(const link of old)this.release(link)
 }
 close(code=1006){
  if(this.readyState===3)return;
  this.readyState=3;this.recovery.stop();this.reset();this.bus.close();this.onclose?.({code});
 }
 send(raw){
  const msg=JSON.parse(raw);
  if(msg.type==='ping'&&!this.host&&!this.peer){
   this.bus.post('phoenix','heartbeat',{},ok=>{if(ok)this.emit({type:'pong',id:msg.id})});return;
  }
  if(this.host){
   if(this.transfer)return;
   if(msg.type==='leave'&&this.host.room){
    const next=successor(this.host.room);
    if(next){this.passRoom(next);return}
   }
   this.host.receive(raw);return
  }
  if(this.peer){this.peer.send(raw);return}
  if(this.pending)return;
  if(!['create','join','resume','spectate'].includes(msg.type))return;
  const owner=msg.type==='create',rooms=new Rooms();
  const code=owner?rooms.code():String(msg.code??'').trim().toUpperCase();
  if(!/^[A-Z0-9]{6}$/.test(code))return this.error('방 코드 6자리를 확인하세요.');
  raw=JSON.stringify({...msg,version:APP_VERSION,fastPlay:true,volleyTables:true,sharedTables:true,recovery:true});
  const pending=this.pending={raw,owner,code,id:crypto.randomUUID()};
  this.deadline=setTimeout(()=>this.fail('방장과 연결할 수 없습니다. 방 코드와 네트워크를 확인하세요.'),11500);
  this.relayReason=null;
  this.bus.join(code,ok=>{
   if(this.pending!==pending)return;
   if(!ok)return this.fail('Supabase 채널 참가 실패');
   if(!owner){
    if(typeof this.Peer!=='function')return this.startRelay(pending,'참가자 WebRTC 미지원');
    this.fallback=setTimeout(()=>this.startRelay(pending,'직접 연결 시간 초과'),4600);
    this.offer(pending);return;
   }
   rooms.code=()=>code;
   const self={readyState:1,bufferedAmount:0,close:()=>this.close(),send:data=>this.deliver(data)};
   this.rooms=rooms;this.host=session(rooms,self,true);
   this.host.receive(raw);
   if(!this.host?.room)return;
   this.runRoom(rooms)
  });
 }
 runRoom(rooms,waiting=[]){
   let last=performance.now(),snapshot=last,lastPhase=null;
   const deadline=last+6500;
   this.tick=setInterval(()=>{
    const now=performance.now();
    if(waiting.length){
     const room=this.host?.room;
     if(now<deadline&&room?.members.some(m=>waiting.includes(m.id)&&!m.ws)){
      last=now;return
     }
     waiting=[];last=now;return
    }
    const pickedUp=advanceHostClock(rooms,(now-last)/1000);last=now;
    // Phase boundaries are recovery-critical: do not wait for the regular
    // 250 ms checkpoint monitor after a result or return to the lobby.
    const active=this.host?.room,phase=active?active.matchId+':'+active.phase:null;
    if(phase!==lastPhase){lastPhase=phase;this.recovery.poll(now);}
    // Bring the next snapshot forward on contact, then resume normal pacing.
    if(pickedUp||now-snapshot>=33){
     snapshot=pickedUp?now:now-(now-snapshot)%33;
     for(const room of rooms.rooms.values())if(room.phase==='playing')rooms.snapshot(room,{periodic:true,pickedUp});
    }
   },8);
 }
 // Transfer only over the selected member's existing private data channel.
 async passRoom(next){
  const room=this.host.room,tx=this.transfer={id:crypto.randomUUID(),next:next.id};
  clearInterval(this.tick);
  this.emit({type:'passing'});
  const abort=()=>{
   if(this.transfer!==tx)return;
   clearTimeout(tx.timer);clearInterval(tx.retry);this.transfer=null;
   this.recovery.clear();this.runRoom(this.rooms);this.error('방장 인계에 실패했습니다. 다시 나가기를 눌러 주세요.');
  };
  try{
   const data=await checkpoint(room,next);
   if(this.transfer!==tx)return;
   const ws=next.ws;
   if(ws?.readyState!==1||successor(room)!==next)return abort();
   const payload=JSON.stringify({type:'inherit',id:tx.id,data});
   function send(){
    if(ws.readyState===1)try{ws.send(payload)}catch{abort()}
   }
   tx.timer=setTimeout(abort,6000);
   tx.retry=setInterval(send,750);send();
  }catch{abort()}
 }
 finishTransfer(){
  const tx=this.transfer;
  if(!tx||tx.done)return;
  tx.done=true;clearTimeout(tx.timer);clearInterval(tx.retry);
  const room=this.host.room;
  const others=[...room.members,...room.spectators].filter(m=>m.id!==room.host&&m.id!==tx.next);
  const notify=()=>{
   for(const m of others)if(m.ws?.readyState===1)m.ws.send(JSON.stringify({type:'follow',code:room.code}));
  };
  notify();tx.retry=setInterval(notify,250);
  tx.timer=setTimeout(()=>{
   if(this.transfer!==tx)return;
   this.reset();this.emit({type:'left'})
  },850)
 }
 acceptRoom(m){
  if(!this.peer||!this.identity||this.identity.role==='spectator'||m.data.host!==this.identity.id||m.data.code!==this.identity.code)return;
  const self={readyState:1,bufferedAmount:0,fastPlay:true,volleyTables:true,sharedTables:true,recovery:true,close:()=>this.close(),send:data=>this.deliver(data)};
  this.recovery.clear();
  const adopted=restore(m.data,self,this.identity,{checkpointAgeMs:m.recovery?m.checkpointAgeMs:0});
  const rooms=new Rooms();rooms.rooms.set(adopted.room.code,adopted.room);
  const old=[...this.links.values()];this.links.clear();
  this.peer=null;this.peerConnection=null;this.relayReason=null;
  this.rooms=rooms;this.host=session(rooms,self,true,adopted);
  for(const link of old)this.release(link);
  const confirm=()=>{if(this.rooms===rooms)this.bus.broadcast({kind:'inherited',id:m.id})};
  if(!m.recovery){confirm();for(const ms of [200,600,1400])setTimeout(confirm,ms)}
  this.emit({type:'migrating'});
  rooms.welcome(adopted.room,adopted.member);
  if(adopted.room.game)rooms.snapshot(adopted.room);
  this.runRoom(rooms,adopted.waiting)
 }
 fail(message){this.reset();this.emit({type:'error',code:'CONNECT_FAILED',message})}
 deliver(data){
  const m=JSON.parse(data);
  // Older hosts may not enforce admission versions. Never consume their state.
  if(m.type==='lobby'&&m.version!==APP_VERSION){
   try{this.peer?.send(JSON.stringify({type:'leave'}));}catch{}
   this.reset();this.emit({type:'error',code:'VERSION_MISMATCH',message:'게임 버전이 다릅니다. 모두 새로고침하고 새 방에서 만나세요.'});return;
  }
  decodeRoster(m);
  this.recovery.receive(m);
  if(m.type==='watch'||m.type==='standby')return;
  if(m.type==='inherit'){this.acceptRoom(m);return}
  if(m.type==='follow'&&this.peer&&this.identity?.code===m.code){
   const {code,role,token}=this.identity;
   this.emit({type:'migrating'});
   this.reset();this.send(JSON.stringify(role==='spectator'?{type:'spectate',code}:{type:'resume',code,token}));return
  }
  if(m.type==='welcome'){this.identity=m;clearTimeout(this.fallback);clearTimeout(this.deadline);this.pending=null}
  if(m.type==='left'||(m.type==='error'&&this.pending))this.reset();
  this.emit(m);
 }
 release(link){
  clearTimeout(link.timer);clearTimeout(link.retry);link.channel?.dispose?.();link.session?.disconnect();link.pc?.close();
 }
 link(id,relay=false){
  const pc=relay?null:new this.Peer({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]});
  const link={pc,id,ice:[]};this.links.set(id,link);
  link.checkRoute=()=>{
   if(this.links.get(id)===link&&this.pending?.id===id&&link.empty&&link.remoteEmpty)
    this.startRelay(this.pending,'양쪽 연결 후보 없음');
  };
  const drop=()=>{
   if(this.links.get(id)!==link)return;
   if(this.transfer?.done)link.session=null;
   this.links.delete(id);this.release(link);
   if(!this.host){
    if(this.pending&&!relay&&!this.peer)this.startRelay(this.pending);
    else if(this.pending)this.fail('방 연결이 중단됐습니다. 다시 참가해 주세요.');
    else if(!this.recovery.lost())this.close();
   }
  };
  link.drop=drop;link.timer=setTimeout(drop,12500);
  if(pc)pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))drop()};
  return link;
 }
 postSignal(link,message){
  if(this.links.get(link.id)===link)this.bus.broadcast({...message,id:link.id});
 }
 async offer(p){
  try{
   const link=this.link(p.id),channel=link.pc.createDataChannel('game',{ordered:true});
   channel.onclose=link.drop;
   channel.onopen=()=>{
    if(this.pending!==p||p.relay||this.peer||this.links.get(link.id)!==link)return;
    clearTimeout(this.fallback);clearTimeout(link.timer);
    this.peer=channel;this.peerConnection=link.pc;channel.send(p.raw);
   };
   channel.onmessage=e=>{if(this.peer===channel)this.deliver(e.data)};
   await describe(link,'offer',m=>this.postSignal(link,m));
  }catch{if(this.pending===p)this.startRelay(p)}
 }
 async startRelay(p,reason='직접 연결 실패'){
  if(!p||p.owner||this.pending!==p||this.peer||p.relay)return;
  clearTimeout(this.fallback);p.relay=true;this.relayReason=reason;
  const old=this.links.get(p.id);
  if(old){this.links.delete(p.id);this.release(old)}
  // A new id prevents late RTC events from affecting the relay.
  p.id=crypto.randomUUID();
  const link=this.link(p.id,true);
  try{
   link.identity=await relayIdentity();
   // A reconnect can begin before the standby assumes authority.
   const retry=JSON.parse(p.raw).type==='resume'?[600,1200,2400,1500,1500,1500,1500]:[600,1200,2400];
   const request=attempt=>{
    if(this.pending!==p||link.answered||this.links.get(link.id)!==link)return;
    this.postSignal(link,{kind:'relayRequest',pub:link.identity.pub,zip:relayCompressionAvailable(),bundle:true});
    if(attempt<retry.length)link.retry=setTimeout(()=>request(attempt+1),retry[attempt]);
   };
   request(0);
  }catch{if(this.pending===p)this.fail('보조 연결을 시작할 수 없습니다. HTTPS 접속을 확인하세요.')}
 }
 async openRelay(link,m,host){
  try{
   if(host)link.identity=await relayIdentity();
   const key=await link.identity.connect(m.pub);
   if(this.links.get(link.id)!==link)return;
   link.compression=m.zip===true&&relayCompressionAvailable();link.bundle=m.bundle===true;
   const channel=link.channel=relayChannel({bus:this.bus,id:link.id,key,host,compression:link.compression,bundle:link.bundle,onDrop:link.drop,onData:data=>{
    if(this.links.get(link.id)!==link)return;
    if(host){
     if(this.transfer)return;
     link.session.receive(data).then(()=>{if(link.session.room)clearTimeout(link.timer)});
    }else this.deliver(data);
   }});
   if(host){
    link.session=session(this.rooms,channel);
    link.requestPub=m.pub;
    this.postSignal(link,{kind:'relayAccept',pub:link.identity.pub,zip:link.compression,bundle:link.bundle});
   }else{
    clearTimeout(link.timer);this.peer=channel;channel.send(this.pending.raw);
   }
  }catch{link.drop()}
 }
 async signal(m){
  if(m?.kind==='packets'){
   if(this.host||this.transfer)return;
   for(const link of this.links.values())if(link.bundle&&link.channel){
    const packet=selectRelayBatchPacket(m,link.id);
    if(packet)link.channel.receive(packet);
   }
   return;
  }
  if(!m||typeof m.id!=='string'||!/^[a-f0-9-]{36}$/.test(m.id))return;
  if(['hostProbe','hostAlive','takeover'].includes(m.kind))return this.recovery.signal(m);
  if(this.transfer){
   if(m.kind==='inherited'&&this.transfer.id===m.id)this.finishTransfer();
   return;
  }
  const id=m.id,existing=this.links.get(id);
  if(m.kind==='packet'){existing?.channel?.receive(m);return}
  if(m.kind==='emptyIce'&&existing?.pc){
   existing.remoteEmpty=true;existing.checkRoute();return;
  }
  if(m.kind==='relayRequest'&&this.host&&existing){
   // Reply to duplicate requests with the same identity and session.
   if(existing.channel&&existing.requestPub===m.pub&&!existing.session?.room)
    this.postSignal(existing,{kind:'relayAccept',pub:existing.identity.pub,zip:existing.compression,bundle:existing.bundle});
   return;
  }
  if(m.kind==='relayRequest'&&this.host&&!existing&&this.links.size<24){
   return this.openRelay(this.link(id,true),m,true);
  }
  if(m.kind==='relayAccept'&&this.pending?.relay&&this.pending.id===id&&existing?.identity&&!existing.answered){
   clearTimeout(existing.retry);existing.answered=true;return this.openRelay(existing,m,false);
  }
  if(m.kind==='directUnavailable'&&this.pending?.id===id&&existing?.pc&&!existing.answered){
   return this.startRelay(this.pending,'방장 직접 연결 불가');
  }
  if(m.kind==='ice'){
   const q=m.candidate;
   if(typeof q?.candidate!=='string'||!q.candidate||q.candidate.length>2048)return;
   // Trickle candidates may beat their offer over the signalling channel.
   // Bound both queue dimensions and never create a peer for ICE alone.
   if(!existing&&this.host){
    const now=performance.now();
    for(const [key,row] of this.earlyIce)if(now-row.at>4600)this.earlyIce.delete(key);
    if(!this.earlyIce.has(id)&&this.earlyIce.size<24)this.earlyIce.set(id,{at:now,items:[]});
    const row=this.earlyIce.get(id);
    if(row&&row.items.length<16)row.items.push(q);
    return;
   }
   if(!existing?.pc)return;
   if(existing.remoteReady)try{await existing.pc.addIceCandidate(q)}catch{}
   else if(existing.ice.length<48)existing.ice.push(q);
   return;
  }
  if(typeof m.sdp!=='string'||m.sdp.length>16000)return;
  if(m.kind==='answer'&&this.pending?.id===id&&!this.host&&existing?.pc&&!existing.answered){
   existing.answered=true;
   try{await applyDescription(existing,{type:'answer',sdp:m.sdp})}catch{existing.drop()}
   return;
  }
  if(!this.host||m.kind!=='offer'||existing||this.links.size>=24)return;
  let link;
  try{
   link=this.link(id);const pc=link.pc;
   const early=this.earlyIce.get(id);this.earlyIce.delete(id);
   if(early&&performance.now()-early.at<=4600)link.ice.push(...early.items);
   pc.ondatachannel=e=>{
    const ch=e.channel;
    if(this.links.get(id)!==link||ch.label!=='game'||link.session){ch.close();return}
    const remote={get readyState(){return ch.readyState==='open'?1:3},get bufferedAmount(){return ch.bufferedAmount},
     send:data=>{if(ch.readyState==='open')ch.send(data)},close:()=>ch.close()};
    const client=link.session=session(this.rooms,remote);
    ch.onclose=link.drop;
    ch.onmessage=ev=>{
     if(this.links.get(id)!==link)return;
     if(this.transfer)return;
     client.receive(ev.data).then(()=>{if(client.room)clearTimeout(link.timer)});
    };
   };
   await applyDescription(link,{type:'offer',sdp:m.sdp});
   await describe(link,'answer',m=>this.postSignal(link,m));
   }catch{
   if(this.host&&(!link||this.links.get(id)===link))this.bus.broadcast({kind:'directUnavailable',id});
   link?.drop()
  }
 }
}
