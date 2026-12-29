// Optional developer overlay. Draw the same collision classifications used
// by the authoritative engine, at the exact projected tile corners.
import {ARENA_MAPS,WIDTH,HEIGHT,movementCellType} from './zodiac-engine.mjs?v=0925';
const palette={
 blue:['rgba(30,144,255,.22)','#79d9ff'],
 green:['rgba(37,183,82,.22)','#a3f5aa'],
 divider:['rgba(255,174,30,.45)','#ffd071'],
 castle:['rgba(240,67,80,.36)','#ff9a9f'],
 edge:['rgba(240,67,80,.36)','#ff9a9f'],
 obstacle:['rgba(240,67,80,.36)','#ff9a9f']
};
export function movementCells(map){
 if(!ARENA_MAPS.includes(map))return [];
 const cells=[];
 for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++)cells.push({x,y,type:movementCellType(map,x,y)});
 return cells;
}
export function projectedMovementCells(map,project){
 return movementCells(map).map(cell=>({...cell,corners:[[0,0],[1,0],[1,1],[0,1]].map(([dx,dy])=>project(cell.x+dx,cell.y+dy,map)),foot:project(cell.x+.5,cell.y+.75,map)}));
}
const caches=new WeakMap();
export function drawMovementOverlay(c,map,project){
 if(!ARENA_MAPS.includes(map))return;
 let cache=caches.get(project);if(!cache){cache=new Map();caches.set(project,cache);}
 if(!cache.has(map))cache.set(map,projectedMovementCells(map,project));
 const cells=cache.get(map);
 c.save();c.lineWidth=1.1;
 for(const [type,[fill,stroke]] of Object.entries(palette)){
  c.beginPath();
  for(const cell of cells){
   if(cell.type!==type)continue;
   const [a,...rest]=cell.corners;c.moveTo(a.x,a.y);
   for(const p of rest)c.lineTo(p.x,p.y);
   c.closePath();
  }
  c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.stroke();
 }
 // Draw only the legal feet, not sprite bounds or pickup centers.
 c.fillStyle='#f2ffff';
 for(const cell of cells)if(cell.type==='blue'||cell.type==='green'){c.beginPath();c.arc(cell.foot.x,cell.foot.y,1.6,0,Math.PI*2);c.fill();}
 c.restore();
}
