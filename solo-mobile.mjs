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
 const media=matchMedia('(any-pointer:coarse) and (orientation:landscape)');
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
 full.hidden=!root.requestFullscreen||document.fullscreenEnabled===false;
 full.onclick=async()=>{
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
  media,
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
