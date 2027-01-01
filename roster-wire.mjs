// Rows carry a shared key list in every packet. No previous state is needed
// after packet loss, a spectator join, or a change in character effects.
export function packRoster(players){
 const keys=Object.keys(players[0]).filter(k=>players.every(p=>p[k]!==undefined));
 const common=new Set(keys);
 const rows=players.map(p=>{
  const extra={};
  for(const k of Object.keys(p))if(!common.has(k))extra[k]=p[k];
  return [...keys.map(k=>p[k]),extra];
 });
 return {keys,rows};
}
export function decodeRoster(m){
 if(m.type!=='state'||!m.state?.roster)return;
 const {keys,rows}=m.state.roster;
 m.state.players=rows.map(row=>Object.fromEntries([
  ...keys.map((k,i)=>[k,row[i]]),...Object.entries(row[keys.length])
 ]));
 delete m.state.roster;
 if(m.state.tileTable){
  const {effects,tiles}=m.state.tileTable;
  m.state.water=tiles.map(n=>[n%24,Math.floor(n/24)%16,...effects[Math.floor(n/384)]]);
  delete m.state.tileTable;
 }
}

// A splash paints many tiles with identical timers and ownership. Share
// their metadata inside this frame without rounding timers or changing order.
export function packTiles(water){
 const indexes=new Map(),effects=[],tiles=[];
 for(const [x,y,...effect] of water){
  const key=JSON.stringify(effect);
  if(!indexes.has(key)){indexes.set(key,effects.length);effects.push(effect)}
  tiles.push((indexes.get(key)*16+y)*24+x);
 }
 return {effects,tiles};
}
