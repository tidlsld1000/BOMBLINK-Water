// Camera calibration in source-image pixels. The photographed floor is a
// perspective plane: long tile edges converge towards a vanishing point.
// Map every logical column to the visible court, including the outer edge.
// Castle silhouettes and foreground decorations alone are solid.
export const VILLAGE_LAYOUTS=Object.freeze({
 space:{width:1672,height:941,top:266,bottom:897,dividerLeft:[768,768],dividerRight:[828,828],perspective:1.22,
  floorLeft:[113,113],floorRight:[1543,1543],castleProfile:null,launch:[[350,210],[1322,210]],flat:true},
 sky:{width:1672,height:941,top:310,bottom:896,dividerLeft:[797,776],dividerRight:[875,891],perspective:1.16,
  floorLeft:[150,93],floorRight:[1522,1579],castleProfile:null,launch:[[740,218],[932,218]],flat:true},
 volcano:{width:1672,height:941,top:310,bottom:896,dividerLeft:[797,776],dividerRight:[875,891],perspective:1.16,
  floorLeft:[150,93],floorRight:[1522,1579],castleProfile:null,launch:[[740,218],[932,218]],flat:true},
 desert:{width:1672,height:941,top:310,bottom:896,dividerLeft:[799,770],dividerRight:[872,892],perspective:1.16,
  floorLeft:[114,83],floorRight:[1555,1594],castleProfile:null,launch:[[683,245],[989,245]],flat:true},
 aqua:{width:1672,height:941,top:281,bottom:882,dividerLeft:[942,580],dividerRight:[996,648],perspective:1.22,
  floorLeft:[81,64],floorRight:[1591,1608],castleProfile:null,launch:[[742,205],[930,205]]},
 candy:{width:1105,height:617,top:220,bottom:557,dividerLeft:[533,516],dividerRight:[566,578],farPitch:38,perspective:1.96,
  // Actual horizontal checkerboard joints in the artwork. The four wide
  // near rows are split into two logical cells to retain the 16-row game.
  rowEdges:[220,236,253,272,296,324,351,381,414,430.5,447,466,485,505,525,541,557],
  floorLeft:[105,20],floorRight:[1000,1084],castleProfile:[[258,0],[275,148],[337,155],[395,158],[432,132],[458,0]],launch:[[103,379],[1002,379]]},
 blossom:{width:1103,height:620,top:224,bottom:561,dividerLeft:[529,510],dividerRight:[565,579],farPitch:35.6,perspective:1.77,
  floorLeft:[101,20],floorRight:[999,1083],castleProfile:[[264,0],[281,149],[337,157],[398,160],[437,135],[460,0]],launch:[[101,382],[1001,382]]},
 beach:{width:1108,height:614,top:218,bottom:552,dividerLeft:[532,516],dividerRight:[566,583],farPitch:35.4,perspective:1.72,
  floorLeft:[105,20],floorRight:[1004,1088],castleProfile:[[258,0],[276,145],[337,154],[393,160],[432,136],[455,0]],launch:[[100,377],[1007,377]]}
});
const clamp=v=>Math.max(0,Math.min(1,v));
const along=(pair,t)=>pair[0]+(pair[1]-pair[0])*t;
export function villageSourcePoint(map,x,y){
 const g=VILLAGE_LAYOUTS[map];if(!g)return null;
 const v=clamp(y/16);
 let t=g.flat?v:v/(g.perspective-(g.perspective-1)*v);
 if(g.rowEdges){
  const row=v*16,i=Math.min(15,Math.floor(row)),a=g.rowEdges[i],b=g.rowEdges[i+1];
  t=(a+(b-a)*(row-i)-g.top)/(g.bottom-g.top);
 }
 const left=along(g.dividerLeft,t),right=along(g.dividerRight,t);
 const outerL=along(g.floorLeft,t),outerR=along(g.floorRight,t);
 // Both halves have a continuous perspective grid bounded by the original
 // painted floor and center wall. No logical column extends beyond the court.
 const sx=x<=11?outerL+(left-outerL)*x/11:x>=12?right+(outerR-right)*(x-12)/12:left+(right-left)*(x-11);
 return {x:sx,y:g.top+(g.bottom-g.top)*t,scale:(1+(g.perspective-1)*t)/g.perspective,t};
}
function offCourtImpl(map,x,y){
 const g=VILLAGE_LAYOUTS[map];if(!g)return false;
 if(x<0||x>=24||y<0||y>=16)return true;
 const foot=villageSourcePoint(map,x+.5,y+.75);
 // Only the foreground lantern bases, not the adjacent visible tiles.
 return foot.y>g.bottom-36&&(foot.x<78||foot.x>g.width-78);
}
function castleTileImpl(map,x,y){
 const g=VILLAGE_LAYOUTS[map];if(!g)return false;
 const foot=villageSourcePoint(map,x+.5,y+.75),profile=g.castleProfile;
 if(!profile)return false;
 if(foot.y<=profile[0][0]||foot.y>=profile.at(-1)[0])return false;
 let i=1;while(profile[i][0]<foot.y)i++;
 const [a,b]=profile[i-1], [d,e]=profile[i];
 const edge=b+(e-b)*(foot.y-a)/(d-a);
 // The feet cannot enter the painted castle. The approach in front of
 // the doorway and open side tiles remain reachable.
 return foot.x<edge||foot.x>g.width-edge;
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
// Guard before indexing: x=24/-1 otherwise aliases the next/prior row.
const validCell=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<24&&y>=0&&y<16;
export const villageOffCourt=(map,x,y)=>!!masks[map]&&(!validCell(x,y)||!!masks[map].edge[y*24+x]);
export const villageCastleTile=(map,x,y)=>!!masks[map]&&validCell(x,y)&&!!masks[map].castle[y*24+x];
