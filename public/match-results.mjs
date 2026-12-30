// Use the same precision for rankings, display, history and final team HP.
// 1e-6 HP suppresses floating-point noise without rounding real hits to whole HP.
export const SCORE_DECIMALS=6;
export function scoreValue(value){
 return Number.isFinite(value)&&value>0?Number(value.toFixed(SCORE_DECIMALS)):0;
}
// Round only the visible label. Rankings, history and winner calculations retain micro-HP precision.
export function formatScore(value){
 const score=scoreValue(value);
 if(score>0&&score<0.01)return '<0.01';
 return score.toLocaleString('ko-KR',{maximumFractionDigits:2});
}
export function winnerForTotals(blue,green){
 const a=scoreValue(blue),b=scoreValue(green);
 return a===b?null:a>b?0:1;
}
// Competition ranking: equal damage shares the same rank, e.g. 1, 1, 3.
export function rankResults(players,names={}){
 const rows=players.filter(p=>p.active).map(p=>({
  id:p.id,team:p.team,character:p.character,name:p.displayName||names[p.id]||p.name,
  damage:scoreValue(p.damageDealt)
 })).sort((a,b)=>b.damage-a.damage||a.id-b.id);
 let rank=0,last=null;
 return rows.map((p,i)=>{if(p.damage!==last)rank=i+1;last=p.damage;return {...p,rank,mvp:rank===1&&p.damage>0};});
}
