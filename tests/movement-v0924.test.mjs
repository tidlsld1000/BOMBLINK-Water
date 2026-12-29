import test from 'node:test';
import assert from 'node:assert/strict';
import {ARENA_MAPS,WIDTH,HEIGHT,DIRECTIONS,ZodiacGame,wall,movementCellType,canPlayerOccupy,canPlayerStep} from '../public/zodiac-engine.mjs';
import {villageCastleTile,villageOffCourt,VILLAGE_LAYOUTS} from '../public/village-layout.mjs';
import {referencePoint,REF_WIDTH,REF_HEIGHT} from '../public/reference-arena.mjs';
import {movementCells,projectedMovementCells,drawMovementOverlay} from '../public/movement-diagnostics.mjs';
import {createConfirmedPath,MAX_PRESENTED_STEP} from '../public/local-motion.mjs';

// Frozen ordinary-play collision mask, audited against deployed v0.9.23
// (x increases left-to-right, y increases top-to-bottom).
const open='BBBBBBBBBBB|GGGGGGGGGGGG',castle='CCBBBBBBBBB|GGGGGGGGGGCC',edge='EBBBBBBBBBB|GGGGGGGGGGGE';
const repeat=(n,s)=>Array(n).fill(s);
const expected={
 glacier:[...repeat(7,open),...repeat(4,castle),...repeat(5,open)],
 blossom:[...repeat(4,open),...repeat(8,castle),...repeat(3,open),edge],
 candy:[...repeat(3,open),...repeat(6,castle),'CBBBBBBBBBB|GGGGGGGGGGGC',...repeat(4,open),edge,edge],
 beach:[...repeat(4,open),'CBBBBBBBBBB|GGGGGGGGGGCC',...repeat(7,castle),...repeat(3,open),edge]
};
const kind={B:'blue',G:'green','|':'divider',C:'castle',E:'edge'};
const quiet=g=>{g.nextSupply=[Infinity,Infinity];g.nextLightning=Infinity;g.nextMonster=Infinity;g.nextSanta=Infinity;g.nextCastleShot=Infinity;};
const at=(map,x,y)=>expected[map][y]?.[x];
const legal=(map,team,x,y)=>at(map,x,y)===(team===0?'B':'G');
function reach(map,p){
 const queue=[[p.x,p.y]],keys=new Set([p.y*WIDTH+p.x]);
 for(let i=0;i<queue.length;i++)for(const [dx,dy] of DIRECTIONS){
  const [x,y]=queue[i],nx=x+dx,ny=y+dy,k=ny*WIDTH+nx;
  if(canPlayerStep(map,p.team,x,y,nx,ny)&&!keys.has(k)){keys.add(k);queue.push([nx,ny]);}
 }
 return keys;
}
for(const map of ARENA_MAPS){
 test(map+': all 384 tiles and all legal steps match the frozen v0.9.23 ordinary-play mask',()=>{
  const g=new ZodiacGame({map,teamSize:6,random:()=>.4});g.start();quiet(g);
  for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
   const expectedType=kind[at(map,x,y)];
   assert.equal(movementCellType(map,x,y),expectedType);
   assert.equal(wall(x,y,g.duration,map),!['blue','green'].includes(expectedType));
   for(const team of [0,1]){
    assert.equal(canPlayerOccupy(map,team,x,y),legal(map,team,x,y));
    if(!legal(map,team,x,y))continue;
    const p=g.players[team*6];
    for(let d=0;d<4;d++){
     Object.assign(p,{x,y,moveCd:0,moveCarry:0,motion:null,motionTrail:[]});
     const [dx,dy]=DIRECTIONS[d],nx=x+dx,ny=y+dy,want=legal(map,team,nx,ny);
     assert.equal(canPlayerStep(map,team,x,y,nx,ny),want);
     assert.equal(g.move(p.id,d),want,map+' '+x+','+y+' dir '+d);
     assert.deepEqual([p.x,p.y],want?[nx,ny]:[x,y]);
     assert.equal(p.motionTrail.length,want?1:0);
    }
   }
  }
 });
 test(map+': every active spawn at sizes 1–6 reaches all and only its own team cells; AI route cannot cross divider',()=>{
  const counts=[...expected[map].join('')].reduce((a,t)=>(a[t]=(a[t]??0)+1,a),{});
  for(let size=1;size<=6;size++){
   const g=new ZodiacGame({map,teamSize:size,random:()=>.2});
   for(const p of g.players.filter(p=>p.active)){
    assert.ok(legal(map,p.team,p.x,p.y));
    const seen=reach(map,p);assert.equal(seen.size,p.team===0?counts.B:counts.G);
    for(const cell of seen)assert.ok(legal(map,p.team,cell%WIDTH,Math.floor(cell/WIDTH)));
    assert.equal(g.route(p,(x,y)=>legal(map,1-p.team,x,y)),null);
    assert.equal(g.route(p,x=>x===11),null);
    const targetX=p.team?23:0,targetY=0;
    if(p.x!==targetX||p.y!==targetY){
     const d=g.route(p,(x,y)=>x===targetX&&y===targetY);
     assert.ok(Number.isInteger(d));
     const [dx,dy]=DIRECTIONS[d];
     assert.ok(legal(map,p.team,p.x+dx,p.y+dy));
    }
   }
  }
 });
 test(map+': last simulation tick, mirrored/reversed input and invalid coordinates cannot breach terrain',()=>{
  for(const team of [0,1]){
   const g=new ZodiacGame({map,teamSize:1,random:()=>.4});g.start();quiet(g);
   const p=g.players[team*6];
   p.x=team?12:10;p.y=9;p.reverseUntil=g.duration+1;g.elapsed=g.duration-.01;
   g.step(.025,{multiplayer:true,players:{[p.id]:{dir:team?1:3}},bots:[]});
   assert.equal(g.state,'ended');assert.equal(p.x,team?12:10);
  }
  const g=new ZodiacGame({map});g.start();const p=g.players[0];
  for(const dir of [NaN,Infinity,-1,4,0.5,'1','length',null])assert.equal(g.move(p.id,dir),false);
  for(const [x,y] of [[-1,0],[24,3],[0,-1],[0,16],[1.5,5],[5,2.5],[NaN,3],[1,Infinity],['3',5]]){
   assert.equal(wall(x,y,0,map),true);assert.equal(movementCellType(map,x,y),'outside');
   assert.equal(canPlayerOccupy(map,0,x,y),false);
   if(VILLAGE_LAYOUTS[map]){assert.equal(villageOffCourt(map,x,y),true);assert.equal(villageCastleTile(map,x,y),false);}
  }
  assert.equal(canPlayerStep(map,0,3,4,5,4),false);
  assert.equal(canPlayerStep(map,0,3,4,4,5),false);
 });
 test(map+': developer overlay exposes all mask cells with exact renderer corners and feet',()=>{
  const cells=projectedMovementCells(map,referencePoint);
  assert.equal(cells.length,384);assert.deepEqual(movementCells(map),cells.map(({x,y,type})=>({x,y,type})));
  for(const c of cells){
   const {x,y,foot,corners}=c;
   assert.deepEqual(foot,referencePoint(x+.5,y+.75,map));
   assert.deepEqual(corners,[referencePoint(x,y,map),referencePoint(x+1,y,map),referencePoint(x+1,y+1,map),referencePoint(x,y+1,map)]);
   for(const q of [...corners,foot])assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y)&&q.x>=0&&q.y>=0&&q.x<=REF_WIDTH&&q.y<=REF_HEIGHT);
   assert.ok(corners[0].x<corners[1].x&&corners[0].y<corners[3].y);
   assert.ok(foot.y>corners[0].y&&foot.y<corners[3].y);
  }
  let dots=0,saves=0,restores=0;
  const ctx={save(){saves++;},restore(){restores++;},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},arc(){dots++;}};
  drawMovementOverlay(ctx,map,referencePoint);
  assert.equal(dots,cells.filter(c=>c.type==='blue'||c.type==='green').length);assert.equal(saves,1);assert.equal(restores,1);
 });
 test(map+': client correction rejects illegal divider/diagonal motion and preserves valid paths for both teams',()=>{
  for(const team of [0,1]){
   const x=team?12:10,y=9,id=team*6,p={id,team,x,y,character:id,hp:700,dir:1};
   const path=createConfirmedPath(p,1,map);
   const bad=[
    {x0:x,y0:y,x1:11,y1:y,at:1.1,duration:.11},
    {x0:x,y0:y,x1:x,y1:y+2,at:1.2,duration:.11},
    {x0:x,y0:y,x1:x+(team?1:-1),y1:y+1,at:1.3,duration:.11},
    {x0:x+.22,y0:y,x1:x,y1:y+1,at:1.4,duration:.11}
   ];
   for(const motion of bad)path.push({...p,motion},motion.at);
   for(let i=0;i<30;i++){const s=path.sample(1.6,.016);assert.deepEqual([s.x,s.y],[x,y]);}
   // A legitimate movement after rejected segments is still presented.
   path.push({...p,y:y+1,motion:{x0:x,y0:y,x1:x,y1:y+1,at:1.5,duration:.11}},1.61);
   let prev={x,y};
   for(let i=0;i<40;i++){
    const s=path.sample(1.61,.016);
    assert.ok(canPlayerOccupy(map,team,Math.round(s.x),Math.round(s.y)));
    assert.ok(Math.hypot(s.x-prev.x,s.y-prev.y)<=MAX_PRESENTED_STEP+1e-7);prev=s;
   }
   assert.deepEqual([prev.x,prev.y],[x,y+1]);
  }
 });
}
