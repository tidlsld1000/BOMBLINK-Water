// Decision support only: all moves, kicks, damage and abilities use the engine.
const W=24,H=16,N=W*H,D=[[0,-1],[1,0],[0,1],[-1,0]];
const cell=(x,y)=>y*W+x,inside=(x,y)=>x>=0&&y>=0&&x<W&&y<H;
const cache=new WeakMap();
function context(g){
 let c=cache.get(g);
 if(!c||c.map!==g.map||c.players!==g.players){
  c={map:g.map,players:g.players,legal:[0,1].map(team=>Uint8Array.from({length:N},(_,i)=>+g.canOccupy(team,i%W,Math.floor(i/W)))),at:-1,goals:new Map()};
  cache.set(g,c);
 }
 if(c.at===g.elapsed)return c;
 c.at=g.elapsed;c.risk=[new Float32Array(N),new Float32Array(N)];
 for(const w of g.water.values())if(w.electric&&(w.electricUntil??Infinity)>g.elapsed){
  for(const r of c.risk)r[cell(w.x,w.y)]=10;
 }
 for(const s of g.shots){
  const eta=Math.max(0,(s.distance-s.steps)*.065-s.clock);
  if(!s.charge&&eta>.35||eta>1.1)continue;
  const risk=s.charge?(eta<.32?9:5):2;
  for(const [x,y] of g.splashCells(s,s.targetX,s.targetY))if(inside(x,y))
   c.risk[1-s.team][cell(x,y)]=Math.max(c.risk[1-s.team][cell(x,y)],risk);
 }
 for(const s of g.castleShots)if(!s.landed){
  const eta=s.start+1.5-g.elapsed;
  if(eta>1.5)continue;
  const {x,y,size}=s.target;
  for(let Y=y;Y<y+size;Y++)for(let X=x;X<x+size;X++)if(inside(X,Y))
   c.risk[1-s.team][cell(X,Y)]=Math.max(c.risk[1-s.team][cell(X,Y)],eta<.4?20:12);
 }
 return c;
}
// Bounded Dijkstra over the small board. Risk costs are paid for every tile,
// so a safe detour can beat a shorter route through an electric pool.
function paths(p,legal,risk,hard){
 const start=cell(p.x,p.y),cost=new Float32Array(N).fill(Infinity),first=new Int8Array(N).fill(-1),steps=new Uint8Array(N);
 const heap=[];
 const push=(i,d)=>{
  let k=heap.length;heap.push([i,d]);
  while(k){const parent=(k-1)>>1;if(heap[parent][1]<=d)break;heap[k]=heap[parent];k=parent;}heap[k]=[i,d];
 };
 const pop=()=>{
  const out=heap[0],tail=heap.pop();
  if(heap.length){let k=0;while(k*2+1<heap.length){let j=k*2+1;if(j+1<heap.length&&heap[j+1][1]<heap[j][1])j++;if(heap[j][1]>=tail[1])break;heap[k]=heap[j];k=j;}heap[k]=tail;}
  return out;
 };
 cost[start]=0;push(start,0);
 while(heap.length){
  const [i,d]=pop();if(d>cost[i]+.00001)continue;
  const x=i%W,y=Math.floor(i/W);
  for(let dir=0;dir<4;dir++){
   const [dx,dy]=D[dir],X=x+dx,Y=y+dy,j=cell(X,Y);
   if(!inside(X,Y)||!legal[j])continue;
   const v=d+1+risk[j]*(hard?1.5:.8);
   if(v>=cost[j]-.00001)continue;
   cost[j]=v;first[j]=i===start?dir:first[i];steps[j]=steps[i]+1;push(j,cost[j]);
  }
 }
 return {cost,first,steps};
}
function predict(g,q,eta){
 let x=q.x,y=q.y;
 const m=q.motion;
 if(!m||g.elapsed-m.at-m.duration>.18)return {x,y};
 const dx=Math.sign(m.x1-m.x0),dy=Math.sign(m.y1-m.y0);
 if(Math.abs(dx)+Math.abs(dy)!==1)return {x,y};
 // Forecast only a few legal strides, since players can stop or turn.
 const count=Math.min(3,Math.floor(eta/Math.max(.085,m.duration)));
 for(let i=0;i<count&&g.canOccupy(q.team,x+dx,y+dy);i++){x+=dx;y+=dy}
 return {x,y};
}
function bestShot(g,p,enemies,hard,size){
 const targets=g.throwTargets(p.id,p);
 let best=null;
 const covered=new Set();
 if(hard)for(const s of g.shots)if(s.team===p.team&&s.owner!==p.id&&s.charge===p.charged)
  for(const [x,y] of g.splashCells(s,s.targetX,s.targetY))covered.add(cell(x,y));
 for(let i=0;i<targets.length;i++){
  const t=targets[i],eta=t.distance*.065,cells=g.splashCells({team:p.team,size},t.x,t.y);
  const set=new Set(cells.map(([x,y])=>cell(x,y)));
  let score=0;
  for(const q of enemies){
   const future=hard?predict(g,q,eta):q;
   const current=set.has(cell(q.x,q.y)),forecast=set.has(cell(future.x,future.y));
   score+=(current?(hard?1:2):0)+(forecast?hard?2.4:0:0);
   if(p.charged&&(current||forecast)&&g.water.get(q.x+','+q.y)?.electric)score-=.65;
  }
  if(score<=0)continue;
  if(covered.size){
   let overlap=0;
   for(const i of set)if(covered.has(i))overlap++;
   score-=1.8*overlap/Math.max(1,set.size);
  }
  // Short flights are easier to track; prefer less redundant shots.
  score=score*(p.charged?1.5:1)-eta*.3;
  if(!best||score>best.score)best={score,power:targets.length===1?0:i/(targets.length-1),x:t.x,y:t.y};
 }
 return best;
}
export function tacticalAI(g,p,{itemReady,supplyReady,pickupAlive,blastSize}){
 const hard=g.difficulty==='hard',c=context(g),legal=c.legal[p.team],risk=c.risk[p.team],
  enemies=g.players.filter(q=>q.active&&q.hp>0&&q.team!==p.team);
 if(!enemies.length)return;
 const start=cell(p.x,p.y);
 if(!legal[start])return;
 const path=paths(p,legal,risk,hard);
 const move=d=>{if(d>=0)g.move(p.id,p.reverseUntil>g.elapsed?(d+2)%4:d)};
 if(risk[start]>=(hard?2:5)){
  let best=-1,score=Infinity;
  for(let i=0;i<N;i++)if(path.first[i]>=0&&risk[i]<risk[start]){
   const v=path.cost[i]+risk[i]*3;if(v<score){score=v;best=i}
  }
  if(best>=0){move(path.first[best]);return}
 }
 const armed=!!(p.ammo||p.charged);
 const size=Math.min(7,blastSize(p,g.elapsed)+(p.empowerNext?2:0));
 if(armed&&p.throwCd<=0){
  const shot=bestShot(g,p,enemies,hard,size);
  if(shot&&shot.score>=.65){g.throwBall(p.id,shot.power);return;}
 }
 let choice=null;
 function offer(obj,utility){
  const i=cell(obj.x,obj.y),steps=path.steps[i],cost=path.cost[i];
  if(!inside(obj.x,obj.y)||path.first[i]<0||!Number.isFinite(cost)||!pickupAlive(obj,g.elapsed+steps*.11))return;
  if(hard)for(const ally of g.players){
   const goal=c.goals.get(ally.id);
   if(ally!==p&&ally.hp>0&&ally.team===p.team&&goal?.x===obj.x&&goal.y===obj.y&&goal.until>g.elapsed){utility-=5;break}
  }
  const score=utility-cost*.65-risk[i]*1.5;
  if(!choice||score>choice.score)choice={score,dir:path.first[i],x:obj.x,y:obj.y};
 }
 for(const s of g.supplies)if(!p.ammo&&s.team===p.team&&supplyReady(s,g.elapsed))offer(s,armed?10:23);
 for(const l of g.lightning)if(!p.charged&&g.elapsed+1e-8>=(l.landAt??0))offer(l,armed?22:24);
 const values={cannon:31,hammer:31,potion:18,fist:18,balloon:18,shoes:14,red:23,blue:3};
 for(const item of g.items)if(item.team===p.team&&itemReady(item,g.elapsed))offer(item,(values[item.type]??12)-(item.type==='balloon'&&!p.ammo?7:0));
 if(armed){
  const forecasts=enemies.map(q=>hard?predict(g,q,.45):q);
  for(let i=0;i<N;i++){
   if(path.first[i]<0||risk[i]>=5)continue;
   const x=i%W,y=Math.floor(i/W);
   let utility=-Infinity;
   for(const future of forecasts){
    if(Math.abs(future.y-y)>Math.floor(size/2))continue;
    if((future.x-x)*(p.team?-1:1)<=0)continue;
    utility=Math.max(utility,hard?13:11);
   }
   if(utility>0)offer({x,y},utility);
  }
 }
 if(choice){c.goals.set(p.id,{x:choice.x,y:choice.y,until:g.elapsed+.65});move(choice.dir);}
}
