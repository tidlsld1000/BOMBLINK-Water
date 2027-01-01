// Share the existing map selector and its reset, art and audio handlers.
export function bindSoloMaps(select,buttons,game,duration){
 const tiles=[...buttons];
 for(const b of tiles){
  b.querySelector('small').textContent=duration(b.dataset.soloMap)+'초';
  b.onclick=()=>{
   if(select.disabled||game.state!=='ready'||game.map===b.dataset.soloMap)return;
   select.value=b.dataset.soloMap;
   select.dispatchEvent(new Event('change',{bubbles:true}));
  };
 }
 return ()=>{
  for(const b of tiles){
   const active=String(game.map===b.dataset.soloMap);
   if(b.getAttribute('aria-pressed')!==active)b.setAttribute('aria-pressed',active);
   b.disabled=game.state!=='ready';
  }
 };
}
export function setupSolo(game,duration,reset,results){
 const body=document.body,$=id=>document.getElementById(id);
 body.classList.add('solo-mode');
 // Some mobile browsers report a fine primary pointer when a mouse is
 // connected. Keep the full-size field and controls for their touch screen.
 const coarse=matchMedia('(any-pointer:coarse), (pointer:coarse)');
 const landscape=matchMedia('(orientation:landscape)');
 const isTouch=()=>coarse.matches||globalThis.navigator?.maxTouchPoints>0;
 const updateDevice=()=>body.classList.toggle('solo-phone',isTouch());
 updateDevice();
 coarse.addEventListener?.('change',updateDevice);
 // Keep the current arena when moving from practice to room creation.
 for(const link of document.querySelectorAll('a[href^="?online=1"]')){
  link.addEventListener('click',()=>{
   const target=new URL(link.href);
   target.searchParams.set('map',game.map);
   link.href=target.href;
  });
 }
 const syncMaps=bindSoloMaps($('arenaMap'),document.querySelectorAll('[data-solo-map]'),game,duration);
 function settings(open){
  body.classList.toggle('solo-settings-open',open);
  $('soloSettings').setAttribute('aria-expanded',String(open));
  $('soloSettings').textContent=open?'설정 닫기':'경기 설정';
 }
 $('soloSettings').onclick=()=>settings(!body.classList.contains('solo-settings-open'));
 $('soloPause').onclick=()=>$('pause').click();
 $('soloBack').onclick=()=>{if(game.state==='paused')reset();};
 const full=$('soloFull'),root=document.documentElement;
 const rotate=$('soloRotate');
 rotate.onclick=()=>{
  $('landscapeButton').click();
  // iPhone browsers may leave rotation entirely up to the device.
  if(!globalThis.screen?.orientation?.lock)rotate.textContent='기기를 가로로 돌려 주세요';
 };
 let autoFull=true;
 full.hidden=!root.requestFullscreen||document.fullscreenEnabled===false;
 full.onclick=async()=>{
  autoFull=false;
  try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await root.requestFullscreen();
  }catch{full.textContent='전체 화면 불가';}
 };
 document.addEventListener('fullscreenchange',()=>{full.textContent=document.fullscreenElement?'전체 화면 해제':'전체 화면';});
 const back=document.createElement('button');
 back.type='button';back.className='solo-return';back.textContent='맵 다시 선택';
 back.onclick=()=>{if(game.state==='ended'&&results.dismiss())reset();};
 const content=document.querySelector('.match-results .results-content');
 content.append(back);
 let prev='';
 return {
  get wide(){return isTouch()&&landscape.matches;},
  prepareStart(){
   if(!isTouch())return true;
   if(!landscape.matches){rotate.click();return false;}
   // Request browser fullscreen synchronously within the Start gesture.
   // Viewport sizing works even when the browser declines the request.
   if(autoFull&&!full.hidden&&!document.fullscreenElement){
    autoFull=false;
    try{root.requestFullscreen().catch(()=>{});}catch{}
   }
   return true;
  },
  sync(){
   syncMaps();
   if(prev===game.state)return;
   prev=game.state;
   body.dataset.soloState=game.state;
   settings(false);
   $('soloPause').hidden=game.state!=='running';
   $('soloBack').hidden=game.state!=='paused';
  }
 };
}
