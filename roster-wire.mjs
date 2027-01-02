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
function expand({keys,rows,n,columns}){
 if(columns){
  const result=Array.from({length:n},()=>({}));
  for(const [key,col] of Object.entries(columns)){
   if(Array.isArray(col)){
    for(let i=0;i<n;i++)result[i][key]=col.length===1?col[0]:col[i];
   }else if(col.p){
    for(let i=0;i<col.p.length;i+=2)result[col.p[i]][key]=col.p[i+1];
   }else{
    for(let i=0;i<n;i++)result[i][key]=col.d;
    for(let i=0;i<col.v.length;i+=2)result[col.v[i]][key]=col.v[i+1];
   }
  }
  return result;
 }
 return rows.map(row=>Object.fromEntries([
  ...keys.map((k,i)=>[k,row[i]]),...Object.entries(row[keys.length])
 ]));
}

// A column can hold one shared value, an ordinary vector, a sparse override
// of a common value, or explicit presence indices for optional fields.
// Defaults and presence are per packet, not based on a previous snapshot.
const size=x=>JSON.stringify(x).length;
export function packSharedRoster(players){
 const n=players.length,columns={};
 if(!n)return {n,columns};
 const keys=new Set(players.flatMap(p=>Object.keys(p)));
 for(const key of keys){
  const dense=[],present=[];
  for(let i=0;i<n;i++){
   const v=players[i][key];
   if(v===undefined)continue;
   present.push(i,v);dense.push(v);
  }
  if(!dense.length)continue;
  if(dense.length<n){columns[key]={p:present};continue;}
  // Primitive repeated values dominate timers, flags and volley columns.
  // Keep object values intact and never round floats.
  const counts=new Map();let best,most=0;
  for(const v of dense){
   if(v!==null&&typeof v==='object')continue;
   const count=(counts.get(v)??0)+1;counts.set(v,count);
   if(count>most){best=v;most=count;}
  }
  if(most===n){columns[key]=[best];continue;}
  if(most>=3){
   const v=[];for(let i=0;i<n;i++)if(!Object.is(dense[i],best))v.push(i,dense[i]);
   const sparse={d:best,v};
   if(size(sparse)<size(dense)){columns[key]=sparse;continue;}
  }
  columns[key]=dense;
 }
 const table={n,columns},row=packRoster(players);
 return size(table)<size(row)?table:row;
}
const TABLE_FIELDS=['shots','events','actions','supplies','lightning','items','castleShots'];
function encodeInts(values,bytes){
 let raw='';
 for(const value of values)for(let b=bytes-1;b>=0;b--)raw+=String.fromCharCode((value>>>(b*8))&255);
 return btoa(raw);
}
function decodeInts(value,bytes){
 const raw=atob(value),result=[];
 for(let i=0;i<raw.length;i+=bytes){let n=0;for(let j=0;j<bytes;j++)n=(n<<8)|raw.charCodeAt(i+j);result.push(n);}
 return result;
}
function compactEvent(event){
 const cells=event.cells;
 if(!Array.isArray(cells)||!cells.length||!cells.every(p=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&Number.isInteger(p[1])&&p[0]>=0&&p[0]<24&&p[1]>=0&&p[1]<16))return event;
 const packed=encodeInts(cells.map(([x,y])=>y*24+x),2);
 return size(packed)<size(cells)?{...event,cells:packed}:event;
}
// Only negotiated clients receive these tables; every field is independently
// decodable, including the first or last state after an arbitrary packet loss.
export function packFrameTables(frame,players){
 const out={roster:packSharedRoster(players)};
 for(const key of TABLE_FIELDS){
  const raw=frame[key]??[],list=key==='events'?raw.map(compactEvent):raw;
  if(list.length>=4){
   const table=packSharedRoster(list);
   out[key]=size(table)<size(list)?table:list;
  }else if(key==='events')out[key]=list;
 }
 if(frame.water.length>=12){
  const {effects,tiles}=packTiles(frame.water);
  // Most water tiles share a small palette of exact expiry/ownership
  // records. A 16-bit word is sufficient when the largest code fits.
  // Retain the existing 24-bit / numeric formats as lossless fallbacks.
  const short=tiles.every(n=>n<=65535),packed=encodeInts(tiles,short?2:3);
  // The base64 field name is two characters longer than "tiles".
  const table=size(packed)+2<size(tiles)?{effects,[short?'tiles16':'tiles64']:packed}:{effects,tiles};
  if(size(table)<size(frame.water)){out.water=undefined;out.tileTable=table;}
 }
 return out;
}
// These tables live in a single snapshot; packet loss cannot invalidate them.
export function packVolley(frame){
 const fields={};
 for(const key of ['shots','events','actions']){
  const list=frame[key];
  if(list?.length>=4)fields[key]=packRoster(list);
 }
 return fields;
}
export function decodeRoster(m){
 if(m.type!=='state'||!m.state?.roster)return;
 m.state.players=expand(m.state.roster);
 for(const key of TABLE_FIELDS){
  const list=m.state[key];
  if(list?.columns||list?.rows&&list.keys)m.state[key]=expand(list);
 }
 for(const event of m.state.events??[])if(typeof event.cells==='string')
  event.cells=decodeInts(event.cells,2).map(n=>[n%24,Math.floor(n/24)]);
 delete m.state.roster;
 if(m.state.tileTable){
  const {effects,tiles,tiles64,tiles16}=m.state.tileTable;
  m.state.water=(tiles??(tiles16!==undefined?decodeInts(tiles16,2):decodeInts(tiles64,3))).map(n=>[n%24,Math.floor(n/24)%16,...effects[Math.floor(n/384)]]);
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
