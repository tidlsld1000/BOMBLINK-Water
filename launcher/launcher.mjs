export const GAME_ORIGIN='https://bomblink-water.onrender.com';
export const HEALTH_URL=GAME_ORIGIN+'/health';
export function lobbyUrl(href){
 const source=new URL(href);
 const target=new URL('/?online=1',GAME_ORIGIN);
 const room=(source.searchParams.get('room')||'').trim().toUpperCase();
 if(/^[A-Z2-9]{6}$/.test(room))target.searchParams.set('room',room);
 return target.href;
}
function sleep(ms,signal){
 return new Promise(resolve=>{
  if(signal?.aborted)return resolve();
  const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',done);resolve();};
  const timer=setTimeout(done,ms);signal?.addEventListener('abort',done,{once:true});
 });
}
export async function probeReady({signal,fetchFn=fetch,onAttempt=()=>{},wait=sleep,attempts=12,timeoutMs=6000,delayMs=2500}={}){
 for(let attempt=1;attempt<=attempts&&!signal?.aborted;attempt++){
  onAttempt(attempt);
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal?.addEventListener('abort',abort,{once:true});
  const deadline=setTimeout(abort,timeoutMs);
  try{
   const res=await fetchFn(HEALTH_URL,{signal:controller.signal,cache:'no-store',credentials:'omit',mode:'cors'});
   if(res.ok){
    const body=await res.json();
    if(!signal?.aborted&&body?.ok===true&&typeof body.version==='string'&&/^\d+\.\d+\.\d+$/.test(body.version))return {status:'ready',version:body.version};
   }
  }catch{/* A sleeping server may return HTML, time out or omit CORS until ready. */}
  finally{clearTimeout(deadline);signal?.removeEventListener('abort',abort);}
  if(attempt<attempts&&!signal?.aborted)await wait(delayMs,signal);
 }
 return {status:signal?.aborted?'cancelled':'timeout'};
}
export function mountLauncher({document:doc=window.document,location:loc=window.location,probe=probeReady}={}){
 const direct=doc.getElementById('direct'),retry=doc.getElementById('retry'),status=doc.getElementById('status'),detail=doc.getElementById('detail'),spinner=doc.getElementById('spinner');
 const target=lobbyUrl(loc.href);
 direct.href=target;
 let controller=null;
 async function start(){
  controller?.abort();const current=new AbortController();controller=current;
  retry.disabled=true;spinner.hidden=false;
  status.textContent='게임 서버에 연결하고 있습니다.';
  detail.textContent='서버가 휴면 상태라면 깨어날 때까지 기다려 주세요.';
  const result=await probe({signal:current.signal,onAttempt:n=>{
   if(controller===current)detail.textContent=n===1?'접속 가능 여부를 확인하고 있습니다.':'서버 준비 중 · 연결 확인 '+n+'회';
  }});
  if(controller!==current||current.signal.aborted)return;
  spinner.hidden=true;retry.disabled=false;
  if(result.status==='ready'){
   status.textContent='연결 준비 완료 · V'+result.version;detail.textContent='온라인 대기실로 이동합니다.';
   loc.replace(target);
  }else{
   status.textContent='아직 서버에 연결할 수 없습니다.';
   detail.textContent='다시 시도하거나 직접 게임 페이지를 열어 주세요. 서버가 절전에서 깨어나는 동안 시간이 걸릴 수 있습니다.';
  }
 }
 retry.addEventListener('click',start);
 direct.addEventListener('click',()=>controller?.abort());
 start();
 return ()=>controller?.abort();
}
if (typeof window!=='undefined'&&typeof document!=='undefined') {
 mountLauncher();
}
