// In-memory diagnostics for a single match. Never infer a launch from a request.
export function createLedger(){
 const records=new Map(),launches=new Set(),impacts=new Set();
 let last='—',cached=null;
 function observeShot(s){
  const r=records.get(s.probe);
  if(!r.ids.has(s.id)){r.ids.add(s.id);launches.add(s.id);cached=null;}
  return r;
 }
 return {
  request(id,cell,{moving=false,full=false}={}){
   records.set(id,{target:cell&&{x:cell.x,y:cell.y},moving,full,ids:new Set(),errors:[]});
   cached=null;
  },
  observe(game){
   const mine=s=>s.owner===game.selected&&records.has(s.probe)&&Number.isInteger(s.id);
   for(const shot of game.shots??[])if(mine(shot))observeShot(shot);
   for(const e of game.events??[]){
    if(!mine(e)||impacts.has(e.id)||!['shock','splash'].includes(e.type))continue;
    const r=observeShot(e),t=r.target;
    impacts.add(e.id);cached=null;
    const error=t?Math.hypot(t.x-e.x,t.y-e.y):NaN;
    if(Number.isFinite(error))r.errors.push(error);
    last=Number.isFinite(error)?'('+t.x+','+t.y+') → ('+e.x+','+e.y+')  오차 '+error.toFixed(1)+'칸':'좌표 미확인';
   }
  },
  stats(){return {requests:records.size,launched:launches.size,landed:impacts.size,last};},
  summary(){
   if(cached)return cached;
   let run=0,best=0,full=0,duplicates=0,unknown=0,max=null;
   for(const r of records.values()){
    duplicates+=Math.max(0,r.ids.size-1);
    if(!r.ids.size||r.errors.length!==r.ids.size)unknown++;
    for(const error of r.errors)max=Math.max(max??0,error);
    const ok=r.ids.size===1&&r.errors.length===1&&r.errors[0]===0;
    run=ok&&r.moving?run+1:0;
    best=Math.max(best,run);
    if(ok&&r.full)full++;
   }
   return cached={best,full,duplicates,unknown,max};
  }
 };
}
export function summaryText(ledger){
 const {best,full,duplicates,unknown,max}=ledger.summary();
 return '이동 입력 연속 정확 착탄 '+best+'/10 · 100% 정확 착탄 '+full+'회\n최대 오차 '+(max===null?'—':max.toFixed(1)+'칸')+' · 중복 '+duplicates+' · 미확인 '+unknown;
}
export function mountProbe(power){
 const panel=document.createElement('div');
 panel.style.cssText='position:fixed;top:15%;left:50%;transform:translateX(-50%);z-index:99999;background:#031626eb;color:white;font:bold clamp(10px,1.5vw,14px)/1.35 system-ui;white-space:pre;padding:3px 9px;border-radius:7px;pointer-events:none;user-select:none';
 panel.hidden=true;document.body.append(panel);
 const fingers=new Map();
 let countdown=false,ended=false,ledger=createLedger(),history=[],hold='—',serial=0;
 function beginMatch(){if(ended){ledger=createLedger();history=[];hold='—';ended=false;}}
 function record(s){history.push(s);history=history.slice(-3);}
 function clear(){fingers.clear();}
 document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||(panel.hidden&&!countdown))return;
  const role=e.target.closest?.('#mobileJoystick')?'이동':e.target.closest?.('button:not(#touchKick),input,a,dialog')?'기타':e.clientX<window.innerWidth/2?'이동':'화면';
  fingers.set(e.pointerId,role);
 },true);
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{
  const role=fingers.get(e.pointerId);
  if(role){fingers.delete(e.pointerId);if(!panel.hidden)record(role+(type==='pointerup'?'↑':'취소')+fingers.size);}
 },true);
 window.addEventListener('blur',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
 const describe=s=>s.toFixed(2)+'초 '+Math.round(power(s)*100)+'%';
 return {
  request(seconds,target,moving=false){
   beginMatch();hold=describe(seconds);
   ledger.request(++serial,target,{moving,full:Math.round(power(seconds)*100)===100});return serial;
  },
  draw(game,current,moving){
   countdown=game.state==='countdown'&&!game.spectating;
   if(countdown){
    panel.hidden=true;
    ended=true;
    return;
   }
   if(game.state!=='running'||game.spectating){
    panel.hidden=true;clear();
    if(game.state==='ended'&&!game.spectating){
     ledger.observe(game);
     const table=document.querySelector?.('.match-results .results-table-wrap');
     if(table){
      let note=document.querySelector('.match-results .touch-summary');
      if(!note){
       note=document.createElement('p');note.className='touch-summary';
       note.style.cssText='white-space:pre-line;color:#abf1ff;font-size:12px;line-height:1.4;margin:5px 0;text-align:center';
       table.before(note);
      }
      const s=ledger.stats();
      const label='요청 '+s.requests+' · 발사 '+s.launched+' · 착탄 '+s.landed+'\n'+summaryText(ledger);
      if(note.textContent!==label)note.textContent=label;
     }
     ended=true;
    }else if(game.state!=='paused'||game.spectating){
     const note=document.querySelector?.('.match-results .touch-summary');
     note?.remove();
     ended=true;
    }
    return;
   }
   beginMatch();
   panel.hidden=false;ledger.observe(game);
   const {requests,launched,landed,last}=ledger.stats();
   const charge=current?'충전 '+describe(Math.max(0,performance.now()-current.at)/1000):'최근 '+hold;
   const label=[
    '터치 '+fingers.size+'  이동 '+(moving?'ON':'OFF')+'  '+charge,
    '요청 '+requests+'   발사 '+launched+'   착탄 '+landed,
    '예상 → 실제  '+last,
    '해제 순서  '+(history.join('  ')||'—'),
    summaryText(ledger)
   ].join('\n');
   if(panel.textContent!==label)panel.textContent=label;
  }
 };
}
