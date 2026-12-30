import {saveResult,historySummary} from './player-history.mjs?v=0925';
import {rankResults,formatScore} from './match-results.mjs?v=0929';
import {celebrationTheme,createFireworks,createFanfare,createCelebrationLedger} from './results-celebration.mjs?v=0927';
export function createResultsUI({onClose,isSoundEnabled,effectsVolume=()=>1,onReplay=null,closeLabel='닫고 대기실로',online=false}){
 const dialog=document.createElement('dialog');dialog.className='match-results';dialog.setAttribute('aria-labelledby','resultsTitle');
 dialog.innerHTML='<canvas class="results-fireworks" aria-hidden="true"></canvas><div class="results-content"><p class="results-kicker">BOMBLINK · 경기 결과</p><h1 id="resultsTitle"></h1><p class="results-reason"></p><div class="results-mvp"></div><p class="results-history"></p><div class="results-table-wrap"><table><thead><tr><th>순위</th><th>플레이어</th><th>팀</th><th>데미지</th></tr></thead><tbody></tbody></table></div><button type="button" class="primary results-close">닫고 대기실로</button></div>';
 document.body.append(dialog);
 const canvas=dialog.querySelector('canvas'),body=dialog.querySelector('tbody');
 let shown=false;
 const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 let session=null;try{session=globalThis.sessionStorage;}catch{}
 const hidden=()=>!!document.hidden;
 const ledger=createCelebrationLedger(session);
 const fireworks=createFireworks({canvas,reduced:()=>!!motion?.matches,hidden});
 const fanfare=createFanfare({isSoundEnabled,effectsVolume,hidden});
 // Unlock only during trusted input (including touch/click), never by retrying a
 // result after the dialog has appeared.
 const unlock=()=>fanfare.unlock();
 for(const event of ['pointerdown','pointerup','click','keydown'])document.addEventListener(event,unlock,{passive:true});
 const stopEffects=()=>{fireworks.stop();fanfare.stop();};
 document.addEventListener('visibilitychange',()=>{if(hidden())stopEffects();});
 globalThis.addEventListener?.('pagehide',stopEffects);
 motion?.addEventListener?.('change',()=>{if(motion.matches)fireworks.stop();});
 function dismiss(){
  stopEffects();
  if(!shown)return false;shown=false;dialog.close();return true;
 }
 function close(){if(dismiss())onClose();}
 if(online){const note=document.createElement('p');note.className='results-history';note.textContent='모두 결과를 확인하면 같은 방으로 복귀합니다. 최대 60초 후 자동 복귀합니다.';dialog.querySelector('.results-content').append(note);}
 if(onReplay){const replay=document.createElement('button');replay.type='button';replay.textContent='같은 설정으로 다시 하기';replay.className='primary';replay.onclick=()=>{if(dismiss())onReplay();};dialog.querySelector('.results-content').append(replay);}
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
   mvp.textContent=leaders.length?(leaders.length>1?'🏆 공동 MVP · ':'🏆 MVP · ')+leaders.map(p=>p.name).join(', ')+' · '+formatScore(leaders[0].damage)+' 데미지':'이번 경기에는 기록된 데미지가 없습니다.';
   body.replaceChildren();
   for(const p of rows){const tr=document.createElement('tr');if(p.mvp)tr.className='result-mvp-row';
    for(const value of [p.rank+'위',p.name+(p.mvp?' ★':''),p.team===0?'블루':'그린',formatScore(p.damage)]){
     const td=document.createElement('td');td.textContent=value;tr.append(td);
    }body.append(tr);
   }
   dialog.setAttribute('data-result-theme',celebrationTheme(game.winner));
   dialog.showModal();
   if(ledger.claim(matchId)){fireworks.start(game.winner);fanfare.play(game.winner);}
  },
  dismiss,syncSound:fanfare.syncSound,
  get open(){return shown;}
 };
}
