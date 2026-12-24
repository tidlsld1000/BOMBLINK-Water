// A confirmed trail is at most 1.5 seconds long. Encode each waypoint in four
// bytes rather than duplicating large JSON motion objects at 20 Hz.
export function packMotionTrail(trail,elapsed){
 const base=Math.round(elapsed*1000),bytes=[];
 for(const row of trail??[]){
  const [ms,duration,cell,dir]=row,age=base-ms;
  if(age<0||age>1500||duration<1||duration>255||cell<0||cell>383||dir<0||dir>3)continue;
  const word=(((age*256+duration)*512+cell)*4+dir)>>>0;
  bytes.push(word>>>24,(word>>>16)&255,(word>>>8)&255,word&255);
 }
 return bytes.length?btoa(String.fromCharCode(...bytes)):'';
}
export function unpackMotionTrail(packed,elapsed){
 // Local simulation and test fixtures retain the uncompressed engine records.
 if(Array.isArray(packed))return packed;
 if(typeof packed!=='string'||packed.length>128)return [];
 let bytes;try{bytes=atob(packed);}catch{return [];}
 if(bytes.length%4)return [];
 const base=Math.round(elapsed*1000),trail=[];
 for(let i=0;i<bytes.length;i+=4){
  const word=((bytes.charCodeAt(i)<<24)|(bytes.charCodeAt(i+1)<<16)|(bytes.charCodeAt(i+2)<<8)|bytes.charCodeAt(i+3))>>>0;
  const dir=word&3,cell=(word>>>2)&511,duration=(word>>>11)&255,age=word>>>19;
  if(age<=1500&&duration>0&&cell<384)trail.push([base-age,duration,cell,dir]);
 }
 return trail;
}
