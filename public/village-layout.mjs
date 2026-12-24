// Camera calibration in source-image pixels. The photographed floor is a
// perspective plane: long tile edges converge towards a vanishing point.
// Its near side is cropped by the walls, so the outer logical cells may
// extend past the visible floor. Those cells are solid, not playable.
export const VILLAGE_LAYOUTS=Object.freeze({
 candy:{width:1105,height:617,top:220,bottom:557,dividerLeft:[533,516],dividerRight:[566,578],farPitch:38,perspective:1.96,
  // Actual horizontal checkerboard joints in the artwork. The four wide
  // near rows are split into two logical cells to retain the 16-row game.
  rowEdges:[220,236,253,272,296,324,351,381,414,430.5,447,466,485,505,525,541,557],
  floorLeft:[105,20],floorRight:[1000,1084],castleLeft:162,castleRight:943,castleTop:266,castleBottom:460,launch:[[103,379],[1002,379]]},
 blossom:{width:1103,height:620,top:224,bottom:561,dividerLeft:[529,510],dividerRight:[565,579],farPitch:35.6,perspective:1.77,
  floorLeft:[101,20],floorRight:[999,1083],castleLeft:162,castleRight:940,castleTop:271,castleBottom:462,launch:[[101,382],[1001,382]]},
 beach:{width:1108,height:614,top:218,bottom:552,dividerLeft:[532,516],dividerRight:[566,583],farPitch:35.4,perspective:1.72,
  floorLeft:[105,20],floorRight:[1004,1088],castleLeft:162,castleRight:941,castleTop:266,castleBottom:461,launch:[[100,377],[1007,377]]}
});
const clamp=v=>Math.max(0,Math.min(1,v));
const along=(pair,t)=>pair[0]+(pair[1]-pair[0])*t;
export function villageSourcePoint(map,x,y){
 const g=VILLAGE_LAYOUTS[map];if(!g)return null;
 const v=clamp(y/16);
 let t=v/(g.perspective-(g.perspective-1)*v);
 if(g.rowEdges){
  const row=v*16,i=Math.min(15,Math.floor(row)),a=g.rowEdges[i],b=g.rowEdges[i+1];
  t=(a+(b-a)*(row-i)-g.top)/(g.bottom-g.top);
 }
 const left=along(g.dividerLeft,t),right=along(g.dividerRight,t);
 const pitch=g.farPitch*(1+(g.perspective-1)*t);
 // Both sides use the same measured tile-axis pitch. The cropped extra
 // outer column in the right territory is excluded by the floor mask.
 const sx=x<=11?left+(x-11)*pitch:x>=12?right+(x-12)*pitch:left+(right-left)*(x-11);
 return {x:sx,y:g.top+(g.bottom-g.top)*t,scale:(1+(g.perspective-1)*t)/g.perspective,t};
}
function cellBounds(map,x,y){
 const g=VILLAGE_LAYOUTS[map];if(!g)return null;
 const a=villageSourcePoint(map,x,y),b=villageSourcePoint(map,x+1,y),d=villageSourcePoint(map,x,y+1),e=villageSourcePoint(map,x+1,y+1);
 return {g,a,b,d,e};
}
function offCourtImpl(map,x,y){
 const box=cellBounds(map,x,y);if(!box)return false;
 const {g,a,b,d,e}=box;
 const outside=a.x<along(g.floorLeft,a.t)-1||d.x<along(g.floorLeft,d.t)-1||
        b.x>along(g.floorRight,b.t)+1||e.x>along(g.floorRight,e.t)+1;
 // The foreground lamps and candy/flower/shell decorations project in
 // front of the near corners. Exclude cells whose surface overlaps them.
 const foregroundLamp=d.y>g.bottom-60&&(Math.min(a.x,d.x)<98||Math.max(b.x,e.x)>g.width-98);
 return outside||foregroundLamp;
}
function castleTileImpl(map,x,y){
 const box=cellBounds(map,x,y);if(!box)return false;
 const {g,a,b,d,e}=box;
 if(d.y<=g.castleTop||a.y>=g.castleBottom)return false;
 return Math.min(a.x,d.x)<g.castleLeft||Math.max(b.x,e.x)>g.castleRight;
}
// Both local AI and the server route through these masks thousands of times.
// Calibrate once, never recompute perspective corners inside pathfinding.
const masks=Object.fromEntries(Object.keys(VILLAGE_LAYOUTS).map(map=>{
 const edge=new Uint8Array(24*16),castle=new Uint8Array(24*16);
 for(let y=0;y<16;y++)for(let x=0;x<24;x++){
  const i=y*24+x;edge[i]=+offCourtImpl(map,x,y);castle[i]=+castleTileImpl(map,x,y);
 }
 return [map,{edge,castle}];
}));
export const villageOffCourt=(map,x,y)=>!!masks[map]?.edge[y*24+x];
export const villageCastleTile=(map,x,y)=>!!masks[map]?.castle[y*24+x];
