// Opt-in, device-local QA. No network transmission or player identifiers.
const LIMIT=18,BUCKETS=1001,RTT_BUCKETS=12001;
const INPUT_EVENTS=['keyboardMove','touchMove','touchEnd','chargeStarted','chargeRejected','chargeReleased','chargeCancelled','orientationChanged','backgrounded'];
const emptyInputs=()=>Object.fromEntries(INPUT_EVENTS.map(k=>[k,0]));
const rounded=n=>Math.round(n*10)/10;
function add(hist,v){hist[Math.min(hist.length-1,Math.max(0,Math.ceil(v)))]++;}
function percentile(hist,count,q){if(!count)return null;let n=0;for(let i=0;i<hist.length;i++){n+=hist[i];if(n>=Math.ceil(count*q))return i;}return hist.length-1;}
function fresh(map,mode,duration,now){return {map,mode,duration,started:now,inputs:emptyInputs(),rtt:new Uint32Array(RTT_BUCKETS),rttCount:0,lastRttSeq:null,staleWall:0,transports:new Set(),elapsed:0,frame:new Uint32Array(BUCKETS),paint:new Uint32Array(BUCKETS),intervals:0,frames:0,wall:0,lowFrames:0,paintCount:0,maxFrame:0,paintTotal:0};}
function summarize(r,status){
 return {map:r.map,mode:r.mode,status,duration:r.duration,elapsed:rounded(r.elapsed),
  visibleSeconds:rounded(r.wall/1000),rafSamples:r.intervals,paintedFrames:r.frames,
  paintedFps:r.wall?rounded(r.frames*1000/r.wall):null,
  frameP50Ms:percentile(r.frame,r.intervals,.5),frameP95Ms:percentile(r.frame,r.intervals,.95),
  maxFrameMs:rounded(r.maxFrame),paintP95Ms:percentile(r.paint,r.paintCount,.95),
  lowQualityPct:r.frames?rounded(100*r.lowFrames/r.frames):null,
  inputs:{...r.inputs},network:r.mode==='multi'?{rttSamples:r.rttCount,rttP50Ms:percentile(r.rtt,r.rttCount,.5),rttP95Ms:percentile(r.rtt,r.rttCount,.95),staleOrWaitingSeconds:rounded(r.staleWall/1000),transports:[...r.transports]}:null};
}
export function createQaMetrics(){
 let round=null,last=null,results=[];
 const finish=status=>{if(round){results.push(summarize(round,status));results=results.slice(-LIMIT);round=null;last=null;}};
 return {
  sample({map,mode,state,now,elapsed,duration,visible=true,drawn=false,paintMs=0,low=false,network=null}){
   if(state==='ended'){if(round){round.elapsed=Math.max(round.elapsed,elapsed);finish('ended');}return;}
   if(state==='ready'||state==='countdown'||round&&round.map!==map){finish('aborted');}
   if(state!=='running'){last=null;return;}
   if(!round)round=fresh(map,mode,duration,now);
   round.elapsed=Math.max(round.elapsed,elapsed);
   if(!visible||!Number.isFinite(now)){last=null;return;}
   if(mode==='multi'&&network){
    round.transports.add(['host-local','direct','relay','connecting','disconnected'].includes(network.transport)?network.transport:'unknown');
    const r=network.rtt;
    if(r&&Number.isSafeInteger(r.seq)&&r.seq!==round.lastRttSeq&&r.at>=round.started&&Number.isFinite(r.ms)&&r.ms>=0&&r.ms<=12000){
     round.lastRttSeq=r.seq;round.rttCount++;add(round.rtt,r.ms);
    }
   }
   if(last!==null&&now>last){
    const gap=now-last;round.wall+=gap;if(mode==='multi'&&network&&['stale','waiting'].includes(network.status))round.staleWall+=gap;round.intervals++;round.maxFrame=Math.max(round.maxFrame,gap);add(round.frame,gap);
    if(drawn){round.frames++;if(low)round.lowFrames++;if(Number.isFinite(paintMs)&&paintMs>=0){round.paintCount++;round.paintTotal+=paintMs;add(round.paint,paintMs);}}
   }
   last=now;
  },
  input(event){if(round&&INPUT_EVENTS.includes(event))round.inputs[event]++;},
  suspend(){last=null;},
  current(){return round?summarize(round,'running'):null;},
  report(){return {schema:3,rounds:results.map(x=>({...x})),current:round?summarize(round,'running'):null};}
 };
}
export function mountQaMetrics(version,doc=document){
 const metrics=createQaMetrics(),panel=doc.createElement('aside');
 panel.style.cssText='position:fixed;right:5px;top:5px;z-index:40;background:#071525e6;color:white;padding:5px 8px;border-radius:7px;font:12px/1.3 system-ui;max-width:70vw;pointer-events:none';
 const status=doc.createElement('span'),save=doc.createElement('button');
 save.textContent='QA 저장';save.style.cssText='margin-left:8px;pointer-events:auto;font-size:11px';
 panel.append(status,save);doc.body.append(panel);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)metrics.input('backgrounded');metrics.suspend();});
 doc.defaultView?.addEventListener('orientationchange',()=>metrics.input('orientationChanged'));
 save.addEventListener('click',()=>{
  const payload={version,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},...metrics.report()};
  const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
  const a=doc.createElement('a');a.href=url;a.download='BOMBLINK-QA-'+version+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 });
 let shown=-Infinity;
 return {input:event=>metrics.input(event),sample(s){metrics.sample(s);if(s.now-shown>=500||s.state==='ended'&&s.now-shown>=100){shown=s.now;const current=metrics.current(),n=metrics.report().rounds.length;
  status.textContent=current?'QA · '+current.map+' · '+(current.paintedFps??'—')+' FPS · p95 '+(current.frameP95Ms??'—')+'ms'+(current.network?.rttP95Ms!=null?' · RTT p95 '+current.network.rttP95Ms+'ms':'')+' · 이동 '+(current.inputs.touchMove+current.inputs.keyboardMove)+' / 발차기 입력 '+current.inputs.chargeReleased+' · '+n+'경기':'QA · '+n+'경기 기록';}}};
}
