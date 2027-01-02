export const PING_INTERVAL_MS=2000;
export const PONG_TIMEOUT_MS=12000;
export function retryDelay(attempt,random=Math.random){
 const base=Math.min(15000,1000*2**Math.min(Math.max(0,attempt),4));
 return Math.round(base*(0.8+0.2*random()));
}
export function isStale(lastPong,now){return now-lastPong>PONG_TIMEOUT_MS;}
// Keep the existing heartbeat cadence in background tabs. Only foreground
// clients initiate a stale-health reconnect; frozen tabs still recover on wake.
export function heartbeatAction({open,hidden,lastPong,now,playingGuest=false,frameAge=0}){
 if(!open)return 'idle';
 if(!hidden&&(isStale(lastPong,now)||playingGuest&&frameAge>=10000))return 'reconnect';
 return 'ping';
}


// The warning and deadline belong to one socket attempt. A closed/opened or
// replaced socket cannot trigger a later retry from an obsolete timer.
export const CONNECT_SLOW_MS=6000;
export const CONNECT_TIMEOUT_MS=20000;
export function armConnectionDeadline({isConnecting,onSlow,onTimeout,setTimer=setTimeout,clearTimer=clearTimeout}){
 let active=true;
 const warn=setTimer(()=>{if(active&&isConnecting())onSlow();},CONNECT_SLOW_MS);
 const deadline=setTimer(()=>{if(!active||!isConnecting())return;cancel();onTimeout();},CONNECT_TIMEOUT_MS);
 function cancel(){if(!active)return;active=false;clearTimer(warn);clearTimer(deadline);}
 return cancel;
}

// Measure the full browser-to-server-to-browser elapsed time; never subtract
// playback buffering or select only the fastest sample. Reject stale/unknown
// ping IDs, keep at most 20 measurements, and reset on reconnect.
export function createRttTracker({limit=20}={}){
 let next=0,pending=new Map(),samples=[];
 function start(now,{measure=true}={}){
  for(const [id,entry] of pending)if(now-entry.at>PONG_TIMEOUT_MS)pending.delete(id);
  const id=++next;pending.set(id,{at:now,measure});return id;
 }
 function accept(id,now,{measure=true}={}){
  const sent=pending.get(id);if(sent===undefined)return null;
  pending.delete(id);const elapsed=now-sent.at;
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>PONG_TIMEOUT_MS)return null;
  if(!measure||!sent.measure)return {heartbeatOnly:true};
  const latest=Math.round(elapsed);samples.push(latest);if(samples.length>limit)samples.shift();
  const sorted=[...samples].sort((a,b)=>a-b);
  const quantile=p=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)];
  return {latest,p50:quantile(.5),p95:quantile(.95),count:samples.length};
 }
 return {start,accept,cancel:id=>pending.delete(id),reset(){pending.clear();samples=[];}};
}

// A missing world snapshot can leave a healthy signalling channel but stale
// gameplay. Require a current round snapshot before restoring control.
export const MEMBER_TIMEOUT_MS=8000,RESUME_GRACE_MS=30000;
export function createMatchHealth(){
 let match=null,last=null,progress=null;
 const phases={countdown:0,running:1,ended:2};
 function receive(id,now){if(id){if(match!==id)progress=null;match=id;last=now;}}
 return {
  reset(){match=null;last=null;progress=null;},
  receive,
  // A replayed or frozen frame must not refresh the gameplay heartbeat.
  // Countdown advances in reverse; the running clock advances forward.
  // Same-tick frames may still carry a newly accepted kick.
  receiveFrame(id,now,state){
   const phase=phases[state?.state],time=phase===0?-state.countdown:state?.elapsed;
   if(!id||!Number.isFinite(phase)||!Number.isFinite(time))return 'old';
   const old=match===id?progress:null;
   if(old&&(phase<old.phase||phase===old.phase&&time<old.time-1e-6))return 'old';
   if(old&&phase===old.phase&&Math.abs(time-old.time)<=1e-6)return 'duplicate';
   receive(id,now);progress={phase,time};
   return 'fresh';
  },
  status(id,now){
   if(!id||match!==id||last===null)return 'waiting';
   const age=now-last;
   return age>=2000?'stale':age>=1000?'slow':'live';
  },
  age(id,now){return match===id&&last!==null?Math.max(0,now-last):0;},
  allows(id,now){const status=this.status(id,now);return status==='live'||status==='slow';}
 };
}
export const resumeErrorTerminal=code=>code==='RESUME_EXPIRED'||code==='SESSION_REPLACED';

// A recovery can expose the lobby before world frames resume. Reconcile the
// view once a *fresh* current-round running frame arrives. Duplicate frames,
// results and normal already-visible gameplay must not redraw the lobby.
export function shouldRestoreMatchView({phase,frameFreshness,panelHidden,resultsClosed}){
 return phase==='playing'&&frameFreshness==='fresh'&&!panelHidden&&!resultsClosed;
}
