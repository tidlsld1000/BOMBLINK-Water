import {saveResult,historySummary} from './player-history.mjs?v=095';
import {rankResults} from './match-results.mjs';
export function createResultsUI({onClose,isSoundEnabled,effectsVolume=()=>1,onReplay=null,closeLabel='닫고 대기실로',online=false}){
 const dialog=document.createElement('dialog');dialog.className='match-results';dialog.setAttribute('aria-labelledby','resultsTitle');
 dialog.innerHTML='<canvas class="results-fireworks" aria-hidden="true"></canvas><div class="results-content"><p class="results-kicker">BOMBLINK · 경기 결과</p><h1 id="resultsTitle"></h1><p class="results-reason"></p><div class="results-mvp"></div><p class="results-history"></p><div class="results-table-wrap"><table><thead><tr><th>순위</th><th>플레이어</th><th>팀</th><th>데미지</th></tr></thead><tbody></tbody></table></div><button type="button" class="primary results-close">닫고 대기실로</button></div>';
 document.body.append(dialog);
 const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),body=dialog.querySelector('tbody');
 let shown=false,frame=0,particles=[],last=0,audio=null;
 // Browser audio requires a prior user gesture.
 function unlock(){if(!isSoundEnabled())return;try{const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)return;audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}}
 document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
 function fanfare(){
  if(!isSoundEnabled()||audio?.state!=='running')return;
  const t=audio.currentTime+.03;
  [523.25,659.25,783.99,1046.5].forEach((freq,i)=>{
   const osc=audio.createOscillator(),gain=audio.createGain(),at=t+i*.14;
   osc.type='triangle';osc.frequency.value=freq;gain.gain.setValueAtTime(0,at);
   gain.gain.linearRampToValueAtTime(Math.max(.0002,.12*effectsVolume()),at+.02);gain.gain.exponentialRampToValueAtTime(.001,at+.38);
   osc.connect(gain);gain.connect(audio.destination);osc.start(at);osc.stop(at+.4);
  });
 }
 function burst(){
  const w=canvas.width,h=canvas.height,x=w*(.12+Math.random()*.76),y=h*(.13+Math.random()*.42);
  const color=['#ffcf51','#6eeeff','#ff78b4','#a5f578'][Math.floor(Math.random()*4)];
  for(let i=0;i<65;i++){const a=Math.random()*Math.PI*2,v=45+Math.random()*120;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.7+Math.random()*.7,color});}
 }
 let nextBurst=0,age=0;
 function animate(now){
  if(!shown)return;
  const box=dialog.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const dt=last?Math.min(.04,(now-last)/1000):0;last=now;age+=dt;
  ctx.clearRect(0,0,w,h);
  if(age>=nextBurst&&age<5){burst();nextBurst=age+.45;}
  for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=65*dt;ctx.globalAlpha=Math.max(0,Math.min(1,p.life));ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,2.5,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;particles=particles.filter(p=>p.life>0);
  if(age<7||particles.length)frame=requestAnimationFrame(animate);
 }
 function dismiss(){
  if(!shown)return false;shown=false;cancelAnimationFrame(frame);particles=[];dialog.close();return true;
 }
 function close(){if(dismiss())onClose();}
 if(online){const note=document.createElement('p');note.className='results-history';note.textContent='모두 결과를 확인하면 같은 방으로 복귀합니다. 최대 60초 후 자동 복귀합니다.';dialog.querySelector('.results-content').append(note);}
 if(onReplay){const replay=document.createElement('button');replay.type='button';replay.textContent='같은 설정으로 다시 하기';replay.className='primary';replay.onclick=()=>{if(!shown)return;shown=false;cancelAnimationFrame(frame);particles=[];dialog.close();onReplay();};dialog.querySelector('.results-content').append(replay);}
 const closeButton=dialog.querySelector('button');closeButton.textContent=closeLabel;closeButton.onclick=close;
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 return {
  show(game,matchId){
   if(shown)return;shown=true;
   dialog.querySelector('h1').textContent=game.winner===null?'무승부':game.winner===0?'블루 팀 승리':'그린 팀 승리';
   dialog.querySelector('.results-reason').textContent=game.reason==='snowfall'?'경기 시간 종료 · 남은 체력으로 승패 결정':'팀 전멸로 경기 종료';
   const historyElement=dialog.querySelector('.results-history');
   try{
    if(game.spectating)throw Error("spectator");
    const h=historySummary(saveResult(localStorage,game,matchId));
    if(historyElement)historyElement.textContent='이 브라우저 전적 · '+h.matches+'전 '+h.wins+'승 '+h.losses+'패 '+h.draws+'무 · 레벨 '+h.level+' ('+h.xp+' XP)';
   }catch{if(historyElement)historyElement.textContent=game.spectating?'관전 결과':'브라우저 전적을 저장할 수 없습니다.';}
   const rows=rankResults(game.players,game.networkNames),mvp=dialog.querySelector('.results-mvp');
   const leaders=rows.filter(p=>p.mvp);
   mvp.textContent=leaders.length?'🏆 MVP · '+leaders.map(p=>p.name).join(', ')+' · '+leaders[0].damage+' 데미지':'이번 경기에는 기록된 데미지가 없습니다.';
   body.replaceChildren();
   for(const p of rows){const tr=document.createElement('tr');if(p.mvp)tr.className='result-mvp-row';
    for(const value of [p.rank+'위',p.name+(p.mvp?' ★':''),p.team===0?'블루':'그린',p.damage.toLocaleString('ko-KR')]){
     const td=document.createElement('td');td.textContent=value;tr.append(td);
    }body.append(tr);
   }
   dialog.showModal();fanfare();
   if(!matchMedia('(prefers-reduced-motion: reduce)').matches){last=0;age=0;nextBurst=0;frame=requestAnimationFrame(animate);}
  },
  dismiss,
  get open(){return shown;}
 };
}
