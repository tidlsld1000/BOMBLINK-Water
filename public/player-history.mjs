import {scoreValue} from './match-results.mjs?v=0925';
const KEY='bomblink-local-history-v1';
export function readHistory(storage){
 try{const v=JSON.parse(storage.getItem(KEY)||'null');return v&&Array.isArray(v.matches)?v:{matches:[]};}
 catch{return {matches:[]};}
}
export function saveResult(storage,game,matchId){
 const history=readHistory(storage);
 if(history.matches.some(m=>m.id===matchId))return history;
 const p=game.players.find(p=>p.id===game.selected);
 if(!p||!p.active)return history;
 const outcome=game.winner===null?'draw':game.winner===p.team?'win':'loss';
 history.matches.unshift({id:matchId,outcome,character:p.character,damage:scoreValue(p.damageDealt),map:game.map});
 history.matches=history.matches.slice(0,200);
 try{storage.setItem(KEY,JSON.stringify(history));}catch{}
 return history;
}
export function historySummary(h){
 const matches=h.matches.length,wins=h.matches.filter(m=>m.outcome==='win').length;
 const xp=h.matches.reduce((s,m)=>s+20+(m.outcome==='win'?20:m.outcome==='draw'?10:0),0);
 return {matches,wins,losses:h.matches.filter(m=>m.outcome==='loss').length,draws:matches-wins-h.matches.filter(m=>m.outcome==='loss').length,xp,level:1+Math.floor(xp/200)};
}
