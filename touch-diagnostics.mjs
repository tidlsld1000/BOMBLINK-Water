// No storage or outbound telemetry. Match host echoes the numeric request ID.
export function createLedger(){
 const records=new Map(), launches=new Set(), impacts=new Set();
 let last='—';
 return {
  request(id,cell){records.set(id,cell&&{x:cell.x,y:cell.y});},
  observe(game){
   const mine=s=>s.owner===game.selected&&records.has(s.probe)&&Number.isInteger(s.id);
   for(const shot of game.shots??[])if(mine(shot))launches.add(shot.id);
   for(const e of game.events??[]){
    if(!mine(e)||impacts.has(e.id)||!['shock','splash'].includes(e.type))continue;
    launches.add(e.id);impacts.add(e.id);
    const t=records.get(e.probe);
    last=t?('('+t.x+','+t.y+') → ('+e.x+','+e.y+')  오차 '+Math.hypot(t.x-e.x,t.y-e.y).toFixed(1)+'칸'):'예상 위치 없음';
   }
  },
  stats(){return {requests:records.size,launched:launches.size,landed:impacts.size,last};}
 };
}
export function mountProbe(power){
 const panel=document.createElement('div');
 panel.style.cssText='position:fixed;top:15%;left:50%;transform:translateX(-50%);z-index:99999;background:#031626eb;color:white;font:bold clamp(10px,1.5vw,14px)/1.35 system-ui;white-space:pre;padding:3px 9px;border-radius:7px;pointer-events:none;user-select:none';
 panel.hidden=true;document.body.append(panel);
 const fingers=new Map();
 let ledger=createLedger(),history=[],hold='—',serial=0;
 function record(s){history.push(s);history=history.slice(-3);}
 function clear(){fingers.clear();}
 document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||panel.hidden)return;
  const role=e.target.closest?.('#mobileJoystick')?'이동':e.target.closest?.('button:not(#touchKick),input,a,dialog')?'기타':'화면';
  fingers.set(e.pointerId,role);
 },true);
 for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{
  const role=fingers.get(e.pointerId);
  if(role){fingers.delete(e.pointerId);record(role+(type==='pointerup'?'↑':'취소')+fingers.size);}
 },true);
 window.addEventListener('blur',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
 const describe=s=>s.toFixed(2)+'초 '+Math.round(power(s)*100)+'%';
 return {
  request(seconds,target){
   hold=describe(seconds);
   ledger.request(++serial,target);return serial;
  },
  draw(game,current,moving){
   if(game.state!=='running'||game.spectating){
    if(!panel.hidden){
     panel.hidden=true;clear();
     if(game.state!=='paused'){ledger=createLedger();history=[];hold='—';}
    }
    return;
   }
   panel.hidden=false;ledger.observe(game);
   const {requests,launched,landed,last}=ledger.stats();
   const charge=current?'충전 '+describe(Math.max(0,performance.now()-current.at)/1000):'최근 '+hold;
   const label=[
    '터치 '+fingers.size+'  이동 '+(moving?'ON':'OFF')+'  '+charge,
    '요청 '+requests+'   발사 '+launched+'   착탄 '+landed,
    '예상 → 실제  '+last,
    '해제 순서  '+(history.join('  ')||'—')
   ].join('\n');
   if(panel.textContent!==label)panel.textContent=label;
  }
 };
}
