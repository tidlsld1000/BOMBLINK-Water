// Rankings use actual HP removed. Shared scores receive the same rank.
export function rankResults(players,names={}){
 const rows=players.filter(p=>p.active).map(p=>({
  id:p.id,team:p.team,character:p.character,name:p.displayName||names[p.id]||p.name,
  damage:Math.round(Math.max(0,Number.isFinite(p.damageDealt)?p.damageDealt:0))
 })).sort((a,b)=>b.damage-a.damage||a.id-b.id);
 let rank=0,last=null;
 return rows.map((p,i)=>{if(p.damage!==last)rank=i+1;last=p.damage;return {...p,rank,mvp:rank===1&&p.damage>0};});
}
