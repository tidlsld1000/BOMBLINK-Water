import {decodeRoster} from './roster-wire.mjs';
import {relayIdentity,relayChannel} from './cloud-relay.mjs?v=0932';
import {connectionRoute} from './connection-route.mjs';
import {Rooms} from './cloud-rooms.mjs?v=0932';
import {session} from './cloud-session.mjs?v=0932';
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
export class CloudSocket{
 constructor(Transport=Bus,Peer=globalThis.RTCPeerConnection){
  this.Peer=Peer;this.readyState=0;this.links=new Map();
  this.bus=new Transport(()=>{this.readyState=1;this.onopen?.()},()=>this.close(),m=>this.signal(m));
 }
 async routeStats(){return this.peer?.relay?{route:'realtime',rtt:null}:connectionRoute(this.peerConnection)}
 emit(obj){if(this.readyState===1)this.onmessage?.({data:JSON.stringify(obj)})}
 error(message){this.emit({type:'error',message})}
 reset(){
  this.rooms=null;
  clearTimeout(this.deadline);clearInterval(this.tick);
  clearTimeout(this.fallback);this.bus.leave();this.pending=null;this.host=null;this.peer=null;this.peerConnection=null;
  const old=[...this.links.values()];this.links.clear();
  for(const link of old)this.release(link)
 }
 close(code=1006){
  if(this.readyState===3)return;
  this.readyState=3;this.reset();this.bus.close();this.onclose?.({code});
 }
 send(raw){
  const msg=JSON.parse(raw);
  if(msg.type==='ping'&&!this.host&&!this.peer){
   this.bus.post('phoenix','heartbeat',{},ok=>{if(ok)this.emit({type:'pong',id:msg.id})});return;
  }
  if(this.host){this.host.receive(raw);return}
  if(this.peer){this.peer.send(raw);return}
  if(this.pending)return;
  if(!['create','join','resume','spectate'].includes(msg.type))return;
  const owner=msg.type==='create',rooms=new Rooms();
  const code=owner?rooms.code():String(msg.code??'').trim().toUpperCase();
  if(!/^[A-Z0-9]{6}$/.test(code))return this.error('방 코드 6자리를 확인하세요.');
  raw=JSON.stringify({...msg,fastPlay:true});
  const pending=this.pending={raw,owner,code,id:crypto.randomUUID()};
  this.deadline=setTimeout(()=>this.fail('방장과 연결할 수 없습니다. 방 코드와 네트워크를 확인하세요.'),11500);
  this.bus.join(code,ok=>{
   if(this.pending!==pending)return;
   if(!ok)return this.fail('Supabase 채널 참가 실패');
   if(!owner){
    this.fallback=setTimeout(()=>this.startRelay(pending),4600);
    this.offer(pending);return;
   }
   rooms.code=()=>code;
   const self={readyState:1,bufferedAmount:0,close:()=>this.close(),send:data=>this.deliver(data)};
   this.rooms=rooms;this.host=session(rooms,self,true);
   this.host.receive(raw);
   if(!this.host?.room)return;
   let last=performance.now(),snapshot=last;
   this.tick=setInterval(()=>{
    const now=performance.now(),pickedUp=rooms.tick(Math.min(.25,(now-last)/1000));last=now;
    // Bring the next snapshot forward on contact, then resume normal pacing.
    if(pickedUp||now-snapshot>=33){
     snapshot=pickedUp?now:now-(now-snapshot)%33;
     for(const room of rooms.rooms.values())if(room.phase==='playing')rooms.snapshot(room,{periodic:true,pickedUp});
    }
   },8);
  });
 }
 fail(message){this.reset();this.error(message)}
 deliver(data){
  const m=JSON.parse(data);decodeRoster(m);
  if(m.type==='welcome'){clearTimeout(this.fallback);clearTimeout(this.deadline);this.pending=null}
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
    this.startRelay(this.pending);
  };
  const drop=()=>{
   if(this.links.get(id)!==link)return;
   this.links.delete(id);this.release(link);
   if(!this.host){
    if(this.pending&&!relay&&!this.peer)this.startRelay(this.pending);
    else if(this.pending)this.fail('방 연결이 중단됐습니다. 다시 참가해 주세요.');
    else this.close();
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
 async startRelay(p){
  if(!p||p.owner||this.pending!==p||this.peer||p.relay)return;
  clearTimeout(this.fallback);p.relay=true;
  const old=this.links.get(p.id);
  if(old){this.links.delete(p.id);this.release(old)}
  // A new id prevents late RTC events from affecting the relay.
  p.id=crypto.randomUUID();
  const link=this.link(p.id,true);
  try{
   link.identity=await relayIdentity();
   const retry=[600,1200,2400];
   const request=attempt=>{
    if(this.pending!==p||link.answered||this.links.get(link.id)!==link)return;
    this.postSignal(link,{kind:'relayRequest',pub:link.identity.pub});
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
   const channel=link.channel=relayChannel({bus:this.bus,id:link.id,key,host,onDrop:link.drop,onData:data=>{
    if(this.links.get(link.id)!==link)return;
    if(host){
     link.session.receive(data);
     if(link.session.room)clearTimeout(link.timer);
    }else this.deliver(data);
   }});
   if(host){
    link.session=session(this.rooms,channel);
    link.requestPub=m.pub;
    this.postSignal(link,{kind:'relayAccept',pub:link.identity.pub});
   }else{
    clearTimeout(link.timer);this.peer=channel;channel.send(this.pending.raw);
   }
  }catch{link.drop()}
 }
 async signal(m){
  if(!m||typeof m.id!=='string'||!/^[a-f0-9-]{36}$/.test(m.id))return;
  const id=m.id,existing=this.links.get(id);
  if(m.kind==='packet'){existing?.channel?.receive(m);return}
  if(m.kind==='emptyIce'&&existing?.pc){
   existing.remoteEmpty=true;existing.checkRoute();return;
  }
  if(m.kind==='relayRequest'&&this.host&&existing){
   // Reply to duplicate requests with the same identity and session.
   if(existing.channel&&existing.requestPub===m.pub&&!existing.session?.room)
    this.postSignal(existing,{kind:'relayAccept',pub:existing.identity.pub});
   return;
  }
  if(m.kind==='relayRequest'&&this.host&&!existing&&this.links.size<24){
   return this.openRelay(this.link(id,true),m,true);
  }
  if(m.kind==='relayAccept'&&this.pending?.relay&&this.pending.id===id&&existing?.identity&&!existing.answered){
   clearTimeout(existing.retry);existing.answered=true;return this.openRelay(existing,m,false);
  }
  if(m.kind==='ice'){
   const q=m.candidate;
   if(!existing?.pc||typeof q?.candidate!=='string'||q.candidate.length>2048)return;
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
   pc.ondatachannel=e=>{
    const ch=e.channel;
    if(this.links.get(id)!==link||ch.label!=='game'||link.session){ch.close();return}
    const remote={get readyState(){return ch.readyState==='open'?1:3},get bufferedAmount(){return ch.bufferedAmount},
     send:data=>{if(ch.readyState==='open')ch.send(data)},close:()=>ch.close()};
    const client=link.session=session(this.rooms,remote);
    ch.onclose=link.drop;
    ch.onmessage=ev=>{
     if(this.links.get(id)!==link)return;
     client.receive(ev.data);
     if(client.room)clearTimeout(link.timer);
    };
   };
   await applyDescription(link,{type:'offer',sdp:m.sdp});
   await describe(link,'answer',m=>this.postSignal(link,m));
  }catch{link?.drop()}
 }
}
