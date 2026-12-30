// Self-contained snapshots: compact only the repetitive water tile records.
// Each frame is independently decodable; dropping a queued frame is safe.
export function packWater(water){
 return Array.from(water.values(),w=>{
  const tile=[w.x,w.y,w.expires,w.electricUntil??0,w.electric?1:0];
  if(w.electricOwner!==undefined)tile.push(w.electricOwner);
  return tile;
 });
}
export function unpackWater(water,format){
 if(format!==1)return new Map(water);
 return new Map(water.map(([x,y,expires,electricUntil,electric,...owner])=>[
  x+','+y,{x,y,expires,electricUntil,electric:!!electric,...(owner.length?{electricOwner:owner[0]}:{})}
 ]));
}
