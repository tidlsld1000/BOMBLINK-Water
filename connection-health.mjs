export const PING_INTERVAL_MS=5000;
export const PONG_TIMEOUT_MS=12000;
export function retryDelay(attempt,random=Math.random){
 const base=Math.min(15000,1000*2**Math.min(Math.max(0,attempt),4));
 return Math.round(base*(0.8+0.2*random()));
}
export function isStale(lastPong,now){return now-lastPong>PONG_TIMEOUT_MS;}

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
 function start(now){
  for(const [id,at] of pending)if(now-at>PONG_TIMEOUT_MS)pending.delete(id);
  const id=++next;pending.set(id,now);return id;
 }
 function accept(id,now){
  const sent=pending.get(id);if(sent===undefined)return null;
  pending.delete(id);const elapsed=now-sent;
  if(!Number.isFinite(elapsed)||elapsed<0||elapsed>PONG_TIMEOUT_MS)return null;
  const latest=Math.round(elapsed);samples.push(latest);if(samples.length>limit)samples.shift();
  const sorted=[...samples].sort((a,b)=>a-b);
  const quantile=p=>sorted[Math.max(0,Math.ceil(p*sorted.length)-1)];
  return {latest,p50:quantile(.5),p95:quantile(.95),count:samples.length};
 }
 return {start,accept,cancel:id=>pending.delete(id),reset(){pending.clear();samples=[];}};
}
