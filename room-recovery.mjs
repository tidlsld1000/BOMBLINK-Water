// A private recovery copy is usable only by the selected player. The public
// channel carries probes and single-use takeover notices, never game state.
import {checkpoint,successor,verifier} from './host-transfer.mjs?v=0969';
export const RECOVERY={copy:1500,probe:6000,wait:1800,expiry:19000,hostLimit:5200};
// Structural changes invalidate pending copies; advancing game time does not.
const roomStamp=room=>JSON.stringify([room.matchId,room.phase,room.map,room.host,room.difficulty,room.fillBots,room.lobbyBots,room.game?.state,room.resultsSeen?[...room.resultsSeen]:null,room.members.map(m=>[m.id,m.team,m.name,m.character,m.ready,!!m.ws,m.previousScore])]);
export class RoomRecovery{
 constructor(socket){
  this.socket=socket;
  this.timer=setInterval(()=>this.poll(),250);
  this.timer.unref?.();
 }
 stop(){clearInterval(this.timer);this.clear()}
 clear(){
  this.plan=this.backup=this.query=this.designation=null;
  this.lastSeen=this.lastCheck=this.lastReceipt=0;this.terminalMatchId=null;this.observedMatchId=null;this.retiredMatchId=null;

 }
 // Pending work is scoped to this exact room generation.
 monitor(room,now){
  const s=this.socket,next=successor(room);
  if(!next||!next.ws.recovery){this.designation=null;this.lastReceipt=this.lastCheck=0;return}
  let d=this.designation;
  if(!d||d.next!==next||d.ws!==next.ws||d.slot!==next.id){
   const proof=crypto.randomUUID();
   d=this.designation={proof,next,ws:next.ws,slot:next.id,at:-Infinity,tag:verifier(proof)};
   if(!this.lastReceipt)this.lastReceipt=now;
  }
  if(now-this.lastReceipt>RECOVERY.hostLimit){s.close();return}
  if(now-this.lastCheck>1400||!this.lastCheck){
   this.lastCheck=now;
   s.bus.post('phoenix','heartbeat',{},ok=>{
    if(ok&&this.designation===d)this.lastReceipt=Math.max(now,this.lastReceipt);
   });
  }
  const stamp=roomStamp(room);
  if(d.pending||d.ws.bufferedAmount>32768||stamp===d.stamp&&now-d.at<RECOVERY.copy)return;
  d.pending=true;
  this.copy(room,d,stamp,now).catch(()=>{}).finally(()=>{d.pending=false});
 }
 async copy(room,d,stamp,now){
  const s=this.socket;
  const generation=roomStamp(room);
  const [tag,data]=await Promise.all([d.tag,checkpoint(room,d.next,true)]);
  if(this.designation!==d||s.transfer||successor(room)!==d.next||d.ws!==d.next.ws||generation!==roomStamp(room))return;
  const note=JSON.stringify({type:'watch',tag,slot:d.slot,code:room.code});
  for(const m of [...room.members,...room.spectators]){
   if(m.id!==room.host&&m.ws?.readyState===1&&(m.ws.recoveryTag!==tag||now-m.ws.watchAt>=4500)){
    m.ws.send(note);m.ws.recoveryTag=tag;m.ws.watchAt=now;
   }
  }
  d.ws.send(JSON.stringify({type:'standby',tag,proof:d.proof,data}));
  d.at=now;d.stamp=stamp;
 }
 receive(m){
  const s=this.socket,now=performance.now();
  if(!s.peer||!s.identity)return;
  this.lastSeen=now;this.query=null;
  if(m.type==='lobby'){
   const prior=this.observedMatchId??this.backup?.data.matchId??null;
   if(this.plan&&m.nextHost!==this.plan.slot){
    const terminal=this.terminalMatchId,retired=this.retiredMatchId;this.clear();this.terminalMatchId=terminal;this.retiredMatchId=retired;this.lastSeen=now;
   }
   this.observedMatchId=m.matchId??null;
   if(prior&&prior!==this.observedMatchId)this.retiredMatchId=prior;
   const saved=this.backup?.data;
   if(saved&&(saved.matchId!==m.matchId||saved.phase!==m.phase))this.backup=null;
   if(m.phase==='ended'&&typeof m.matchId==='string')this.terminalMatchId=m.matchId;
   else if(m.matchId!==this.terminalMatchId)this.terminalMatchId=null;
  }
  // A final world frame can arrive before its lobby, or the lobby can be
  // lost. Never promote a pre-final checkpoint of that confirmed round.
  if(m.type==='state'&&m.state?.state==='ended'&&typeof m.matchId==='string'&&
     (m.matchId===this.observedMatchId||m.matchId===this.backup?.data.matchId)){
   this.terminalMatchId=m.matchId;
   if(this.backup?.data.matchId===m.matchId&&this.backup.data.phase!=='ended')this.backup=null;
  }
  if(m.type==='watch'&&m.code===s.identity.code){
   if(this.plan?.tag!==m.tag)this.backup=null;
   this.plan=m;
  }
  if(m.type==='standby'&&m.data?.code===s.identity.code&&m.data.host===s.identity.id&&this.plan?.tag===m.tag&&
     !(this.terminalMatchId!==null&&this.terminalMatchId===m.data.matchId&&m.data.phase!=='ended')&&
     !(this.retiredMatchId!==null&&this.retiredMatchId===m.data.matchId)){
   this.backup={...m,at:now};
  }
 }
 lost(){
  if(!this.plan||this.socket.pending)return false;
  this.lastSeen=performance.now();
  return true;
 }
 poll(now=performance.now()){
  const s=this.socket;
  if(s.readyState!==1||s.transfer||typeof s.bus.post!=='function')return;
  if(s.host?.room){this.monitor(s.host.room,now);return}
  if(!this.plan||!s.identity||!s.peer)return;
  const b=this.backup;
  if(!b||now-b.at>RECOVERY.expiry){
   if(now-this.lastSeen>11000)s.close();
   return
  }
  if(now-this.lastSeen<RECOVERY.probe)return;
  if(!this.query){
   const q=this.query={id:crypto.randomUUID(),at:now};
   s.bus.post('phoenix','heartbeat',{},ok=>{if(ok)q.live=true});
   const probe=()=>{if(this.query===q)s.bus.broadcast({kind:'hostProbe',id:q.id})};
   probe();setTimeout(probe,500);setTimeout(probe,1100);
   s.emit({type:'recovering'});
   return;
  }
  const q=this.query;
  if(now-q.at<RECOVERY.wait)return;
  if(!q.live||now-q.at>4000){s.close();return}
  if(this.plan.slot!==s.identity.id||this.plan.tag!==b.tag)return;
  const proof=b.proof;
  s.acceptRoom({data:b.data,id:proof,recovery:true,checkpointAgeMs:Math.max(0,now-b.at)});
  const rooms=s.rooms;
  if(!rooms)return;
  const tell=()=>{if(s.rooms===rooms)s.bus.broadcast({kind:'takeover',id:proof})};
  tell();for(const delay of [300,900,2000])setTimeout(tell,delay);
 }
 async signal(m){
  const s=this.socket;
  if(m.kind==='hostProbe'&&s.host?.room&&!s.transfer){
   if(this.designation&&performance.now()-this.lastReceipt>RECOVERY.hostLimit){s.close();return}
   s.bus.broadcast({kind:'hostAlive',id:m.id});
  }
  if(m.kind==='hostAlive'&&this.query?.id===m.id){
   this.query=null;this.lastSeen=performance.now();
   // Only this connection failed. Resume as a guest instead of taking over.
   s.close();
  }
  if(m.kind!=='takeover')return;
  if(s.host){
   if(this.designation?.proof===m.id)s.close();
   return;
  }
  const p=this.plan;
  if(!p||await verifier(m.id)!==p.tag||this.plan!==p)return;
  s.deliver(JSON.stringify({type:'follow',code:p.code}));
 }
}
