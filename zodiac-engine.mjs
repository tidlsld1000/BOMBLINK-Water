import {tacticalAI} from './arena-ai.mjs?v=0942';
import {fieldObject,dividerAt} from './arena-tiles.mjs?v=0932';
import {touchingSupply} from './balloon-contact.mjs?v=0969';
import {winnerForTotals} from './match-results.mjs?v=0929';
import {activateAbility,abilityDamage} from './zodiac-abilities.mjs?v=093';
import {hasCenterSupplier,centerTiming} from './center-suppliers.mjs?v=0969';
import { GUARDIANS, validCharacter, assignCharacters } from './characters.mjs';
import {villageOffCourt,villageCastleTile} from './village-layout.mjs?v=0932';
import {CANDY_FOREST_ORIGIN} from './candy-supply.mjs?v=0932';
import {BALLOON_FLIGHT,supplyReady,itemReady,pickupAlive,addLifetime,itemLanding} from './pickup-lifetime.mjs?v=091';
export { GUARDIANS };
// Local water arena simulation.
export const COUNTDOWN_DURATION=3;
export const WIDTH=24, HEIGHT=16, DURATION=116, MAX_HP=700, WATER_LIFE=15, ELECTRIC_LIFE=5, ELECTRIC_DPS=30;
export const MAP_DURATIONS=Object.freeze({glacier:116,blossom:70,candy:50,beach:80,space:70,aqua:60,desert:60,sky:50,volcano:60});
export const durationForMap=map=>MAP_DURATIONS[map]??DURATION;
export const SUPPLY_INTERVAL=4/1.5, THROW_COOLDOWN=1.25/1.5, MAX_SUPPLIES=8;
// Interpolate between reserved grid positions at a constant speed for rendering.
export function visualPosition(p,time){
 const m=p.motion;if(!m)return {x:p.x,y:p.y};
 const f=Math.max(0,Math.min(1,(time-m.at)/m.duration));
 return {x:m.x0+(m.x1-m.x0)*f,y:m.y0+(m.y1-m.y0)*f};
}
export const CASTLE_INTERVAL=20, CASTLE_FLIGHT=1.5, CASTLE_SIZE=6, CASTLE_DAMAGE=150;
// Select a complete 6-by-6 square inside the opposing half of the game board.
export function castleTarget(team,random=Math.random){
 const lo=team===0?13:2,hi=team===0?WIDTH-2-CASTLE_SIZE:11-CASTLE_SIZE;
 const sample=(a,b)=>a+Math.min(b-a,Math.floor(Math.max(0,random())*(b-a+1)));
 return {x:sample(lo,hi),y:sample(0,HEIGHT-CASTLE_SIZE),size:CASTLE_SIZE};
}
export const SANTA_INTERVAL=10, SANTA_DURATION=4, MONSTER_INTERVAL=15, MONSTER_DURATION=4.7;
export const supplyCarrierForMap=map=>map==='beach'?'monkey':map==='blossom'?'sage':map==='candy'?'candy-forest':'santa';
export const MONSTER_ORDER=Object.freeze([0,5,1,6,2,7,3,8,4]);
export const MONSTER_COUNT=MONSTER_ORDER.length;
export const ITEM_TYPES=['shoes','potion','balloon','cannon','blue','red'];
const pick=(items,random)=>items[Math.min(items.length-1,Math.floor(random()*items.length))];
// Project a three-dimensional flight path onto the arena canvas in tile units.
export function flightPoint(flight,f){
 if(flight.carrier==='candy-forest')return {...CANDY_FOREST_ORIGIN};
 const ease=f*f*(3-2*f),x=flight.direction>0?-3+ease*(WIDTH+6):WIDTH+3-ease*(WIDTH+6);
 const y0=1+flight.y0*(HEIGHT-2),y1=1+flight.y1*(HEIGHT-2);
 const z=flight.z0+(flight.z1-flight.z0)*f;
 if(flight.carrier==='monkey'){
  // A long vine swing swoops low at the center and rises toward either
  // end. The same 3D point is used for visuals and item origin.
  return {x,y:y0+(y1-y0)*f,z:2.1+Math.pow(Math.cos(f*Math.PI),2)*1.65};
 }
 if(flight.carrier==='sage')return {x,y:y0+(y1-y0)*f,z:2.55+Math.sin(f*Math.PI*2)*.34};
 return {x,y:y0+(y1-y0)*f,z:.5+z*1.6+Math.sin(f*Math.PI)*.45};
}
export const BASE_BLAST_SIZE=2,MAX_BLAST_SIZE=7,BASE_MOVE_SECONDS=.11;
// Size means horizontal width. Every splash is one tile taller than wide.
export const blastSize=(p,time)=>p.fistUntil>time?Math.min(MAX_BLAST_SIZE,3+p.fistStacks):BASE_BLAST_SIZE;
export const waterLife=size=>WATER_LIFE+5*Math.max(0,Math.min(4,size-3));
export const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
export const key=(x,y)=>x+','+y;
// The preview and the released shot must use exactly the same target rounding.
export function targetForPower(targets,power){
 if(!targets.length)return null;
 const f=Number.isFinite(power)?Math.max(0,Math.min(1,power)):.5;
 return targets[Math.round(f*(targets.length-1))];
}
export const inside=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<WIDTH&&y<HEIGHT;
export const castleArea=team=>({x:team?22:0,y:7,w:2,h:4});
export const castleTile=(x,y,map='glacier')=>isVillageMap(map)?villageCastleTile(map,x,y):(x<=1||x>=22)&&y>=7&&y<=10;
// The redesigned glacier keeps the play field clear around its central wall.
export const OBSTACLES=Object.freeze([]);
export const obstacleAt=(x,y,map='glacier')=>fieldObject(map,x,y)??OBSTACLES.find(o=>x>=o.x&&x<o.x+o.w&&y>=o.y&&y<o.y+o.h);
export const glacierStrength=time=>Math.max(0,Math.min(1,1-time/DURATION));
export const glacierTile=(x,y)=>inside(x,y)&&x===11;
export const ARENA_MAPS=Object.freeze(['glacier','blossom','candy','beach','space','aqua','desert','sky','volcano']);
export const isVillageMap=map=>['blossom','candy','beach','space','aqua','desert','sky','volcano'].includes(map);
// Retain the former garden for local legacy callers while excluding it from
// the selectable maps and online room creation.
const supportedMap=map=>ARENA_MAPS.includes(map)||map==='garden';
// The garden has a permanent, two-tile-wide tree divider and raised yellow walls.
const gardenHalf=new Set();
for(let x=0;x<11;x++){gardenHalf.add(key(x,0));gardenHalf.add(key(x,HEIGHT-1));}
for(let y=1;y<HEIGHT-1;y++)if(y<7||y>10)gardenHalf.add(key(0,y));
for(const [x,y] of [[4,2],[5,2],[6,2],[6,3],[6,4],[8,4],[8,5],[8,6],[8,7],[9,8],[9,9],[9,10],[6,10],[6,11],[5,11],[4,11]])gardenHalf.add(key(x,y+2));
export function gardenTile(x,y){
 if(!inside(x,y))return null;
 if(x===11||x===12)return 'tree';
 const localX=x<11?x:WIDTH-1-x;
 if(localX===4&&y===3)return 'christmas';
 if(localX===5&&y===8)return 'santa';
 return gardenHalf.has(key(x<11?x:WIDTH-1-x,y))?'block':null;
}
// Aurora Forest uses a mirrored set of evergreens and crystal stones. Three
// openings in the middle ridge keep routes open for both teams and AI.
const auroraHalf=new Map();
for(const [x,y,type] of [[3,2,'tree'],[7,2,'crystal'],[5,4,'crystal'],[8,5,'tree'],[3,7,'crystal'],[7,9,'tree'],[4,11,'tree'],[8,13,'crystal']])auroraHalf.set(key(x,y),type);
export function auroraTile(x,y){
 if(!inside(x,y))return null;
 if((x===11||x===12)&&![2,7,12].includes(y))return 'tree';
 const localX=x<12?x:WIDTH-1-x;
 return auroraHalf.get(key(localX,y))??null;
}
// The playable arenas share the same integer movement classification.
 // The glacier's final visual melt must not open the physical divider.
export function movementCellType(map,x,y){
 if(!inside(x,y))return 'outside';
 const center=dividerAt(map,y);
 if(x===center)return 'divider';
 if(castleTile(x,y,map))return 'castle';
 if(isVillageMap(map)&&villageOffCourt(map,x,y))return 'edge';
 if(obstacleAt(x,y,map))return 'obstacle';
 return x<center?'blue':'green';
}
export function wall(x,y,time=0,map='glacier'){
 if(ARENA_MAPS.includes(map)){const type=movementCellType(map,x,y);return type!=='blue'&&type!=='green';}
 return !inside(x,y)||castleTile(x,y,map)||(map==='garden'?!!gardenTile(x,y):map==='aurora'?!!auroraTile(x,y):!!obstacleAt(x,y)||glacierTile(x,y)&&time<DURATION);
}
export function canPlayerOccupy(map,team,x,y,time=0){
 if(team!==0&&team!==1)return false;
 if(ARENA_MAPS.includes(map))return movementCellType(map,x,y)===(team===0?'blue':'green');
 return !wall(x,y,time,map);
}
export function canPlayerStep(map,team,x,y,nx,ny,time=0){
 return Math.abs(nx-x)+Math.abs(ny-y)===1&&canPlayerOccupy(map,team,x,y,time)&&canPlayerOccupy(map,team,nx,ny,time);
}

const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
// Throws always travel toward the opposing side, independently of movement facing.
export const teamThrowDirection=team=>team===0?1:3;
export const enemyTerritory=(team,x,map='glacier',y=6)=>map==='space'?(team===0?x>dividerAt(map,y):x<dividerAt(map,y)):team===0?x>=(map==='glacier'||isVillageMap(map)?12:13):x<=10;
// A triangular wave sweeps from short to long and back while the key is held.
export function chargePower(seconds){
 const phase=Math.max(0,seconds)/1.15%2;
 return phase<=1?phase:2-phase;
}
const inThrowLine=(p,q,map)=>p.y===q.y&&enemyTerritory(p.team,q.x,map,q.y)&&(q.x-p.x)*(p.team===0?1:-1)>0;
export class ZodiacGame {
 get duration(){return durationForMap(this.map);}
 constructor({random=Math.random,teamSize=1,map='glacier',monsterRow=9,characterChoices={},difficulty='normal'}={}){this.difficulty=['easy','normal','hard'].includes(difficulty)?difficulty:'normal';this.characterChoices={...characterChoices};this.monsterRow=monsterRow===3?3:9;this.random=random;this.teamSize=this.validSize(teamSize);this.map=supportedMap(map)?map:'glacier';this.reset();}
 isWall(x,y){return wall(x,y,this.elapsed,this.map);}
 canOccupy(team,x,y){return canPlayerOccupy(this.map,team,x,y,this.elapsed);}
 setMap(map){if(!supportedMap(map)||!['ready','ended'].includes(this.state))return false;this.map=map;this.reset();return true;}
 setMonsterRow(row){if(!['ready','ended'].includes(this.state)||![3,9].includes(row))return false;this.monsterRow=row;return true;}
 validSize(n){return Number.isInteger(n)&&n>=1&&n<=6?n:1;}
 setDifficulty(level){if(!['ready','ended'].includes(this.state)||!['easy','normal','hard'].includes(level))return false;this.difficulty=level;return true;}
 setTeamSize(n){if(this.state!=='ready'&&this.state!=='ended')return false;this.teamSize=this.validSize(n);this.reset();return true;}
 setCharacter(character){if(!['ready','ended'].includes(this.state)||!validCharacter(character))return false;this.characterChoices[0]=character;this.reset();return true;}
 reset(){
  this.elapsed=0;this.countdown=0;this.state='ready';this.reason=null;this.winner=null;this.selected=0;
  this.players=assignCharacters(this.teamSize,this.characterChoices).map((character,id)=>{
   const [name,english]=GUARDIANS[character];
   const team=id<6?0:1,slot=id%6,active=slot<this.teamSize;
   const y=this.teamSize===1?9:Math.round(4+slot*10/(this.teamSize-1));
   let x=team?20:3;
   // Perspective crops outer cells in the new village art. Move a spawn
   // inwards until it lies on a real, walkable tile.
   if(isVillageMap(this.map)&&!this.canOccupy(team,x,y)){
    const cols=Array.from({length:WIDTH},(_,i)=>i).sort((a,b)=>Math.abs(a-x)-Math.abs(b-x));
    x=cols.find(col=>this.canOccupy(team,col,y));
   }
   return {id,character,name,english,team,active,x,y,hp:active?MAX_HP:0,damageDealt:0,dir:team?3:1,moveCd:0,throwCd:0,charged:false,ammo:0,speedUntil:0,fistUntil:0,fistStacks:0,doubleUntil:0,reverseUntil:0,slowUntil:0};
  });
  this.water=new Map();this.lightning=[];this.shots=[];this.supplies=[];this.events=[];
  this.nextLightning=6;this.nextSupply=[SUPPLY_INTERVAL/this.teamSize,SUPPLY_INTERVAL/this.teamSize];this.serial=0;
  this.castleShots=[];this.nextCastleShot=CASTLE_INTERVAL;this.items=[];this.flight=null;this.nextSanta=this.map==='candy'?5:SANTA_INTERVAL;this.flightCount=0;this.monster=null;this.nextMonster=this.map==='desert'?3:hasCenterSupplier(this.map)?10:MONSTER_INTERVAL;this.monsterCount=0;this.monsterOffset=['sky','volcano','desert'].includes(this.map)?0:Math.min((hasCenterSupplier(this.map)?4:MONSTER_COUNT)-1,Math.floor(this.random()*(hasCenterSupplier(this.map)?4:MONSTER_COUNT)));this.actions=[];this.supplyZones=[[],[]];
  for(let i=0;i<this.teamSize;i++){this.spawnSupply(0,true);this.spawnSupply(1,true);}
 }
 start(){if(this.state==='ready'){this.state='running';this.countdown=0;}}
 startCountdown(){if(this.state==='ready'){this.countdown=COUNTDOWN_DURATION;this.state='countdown';return true;}return false;}
 pause(){if(this.state==='running')this.state='paused';else if(this.state==='paused')this.state='running';}
 select(id){if(id>=0&&id<6&&this.players[id].active&&this.players[id].hp>0)this.selected=id;}
 event(type,x,y){this.events.push({type,x,y,at:this.elapsed});}
 occupied(x,y,except){return this.players.some(p=>p.id!==except&&p.hp>0&&p.x===x&&p.y===y);}
 spawnSupply(team,initial=false){
  // Shuffle six field regions per team so every region is visited before a repeat.
  if(!this.supplyZones[team].length){
   const zones=[0,1,2,3,4,5];
   for(let i=zones.length-1;i>0;i--){
    const j=Math.min(i,Math.floor(this.random()*(i+1)));
    [zones[i],zones[j]]=[zones[j],zones[i]];
   }
   this.supplyZones[team]=zones;
  }
  const zone=this.supplyZones[team].shift(),col=zone%3,row=Math.floor(zone/3);
  const candidates=[];
  const lo=[0,4,8][col],hi=this.map==='space'&&col===2?WIDTH:[4,8,11][col];
  for(let y=Math.floor(row*HEIGHT/2);y<Math.floor((row+1)*HEIGHT/2);y++)for(let localX=lo;localX<hi;localX++){
   const x=team?WIDTH-1-localX:localX;
   if(this.canOccupy(team,x,y)&&!this.occupied(x,y,-1)&&!this.supplies.some(s=>s.x===x&&s.y===y)&&!this.items.some(i=>i.x===x&&i.y===y)&&(this.map!=='sky'||!this.lightning.some(l=>l.x===x&&l.y===y)))
    candidates.push({x,y});
  }
  // A photographed perspective can crop an outer field region completely.
  // Still supply the team, rather than skip a scheduled drop.
  if(!candidates.length&&isVillageMap(this.map)){
   for(let y=0;y<HEIGHT;y++)for(let localX=0;localX<WIDTH;localX++){
    const x=team?WIDTH-1-localX:localX;
    if(this.canOccupy(team,x,y)&&!this.occupied(x,y,-1)&&!this.supplies.some(s=>s.x===x&&s.y===y)&&!this.items.some(i=>i.x===x&&i.y===y)&&(this.map!=='sky'||!this.lightning.some(l=>l.x===x&&l.y===y)))candidates.push({x,y});
   }
  }
  if(!candidates.length)return false;
  const own=this.supplies.filter(s=>s.team===team);
  if(own.length>=MAX_SUPPLIES*this.teamSize){
   const oldest=own.reduce((a,b)=>a.at<=b.at?a:b);
   this.supplies.splice(this.supplies.indexOf(oldest),1);
  }
  const spot=pick(candidates,this.random);
  this.supplies.push(addLifetime({...spot,team,at:this.elapsed},this.elapsed+(initial?0:this.map==='sky'?1:BALLOON_FLIGHT)));
  return true;
 }
 collect(p){
  if(p.hp<=0)return;
  // The grid reserves the destination before the sprite moves. Check its
  // interpolated body every simulation tick, including while changing cells.
  if(!p.ammo&&this.supplies.length){
   const pos=visualPosition(p,this.elapsed);
   const i=touchingSupply(this.supplies,p.team,pos,this.map,this.teamSize,this.elapsed);
   if(i>=0){
    const [{x,y}]=this.supplies.splice(i,1);
    p.ammo=p.doubleUntil>this.elapsed?3:1;
    p.balloonPickup={at:this.elapsed,x,y,px:pos.x,py:pos.y};
    this.event('supply',x,y);
   }
  }
  // Lightning and bonus items still require arrival at their tile.
  if(p.motion&&this.elapsed+1e-8<p.motion.at+p.motion.duration)return;
  const j=this.lightning.findIndex(l=>l.x===p.x&&l.y===p.y&&this.elapsed+1e-8>=(l.landAt??0)&&pickupAlive(l,this.elapsed));
  if(j>=0&&!p.charged){this.lightning.splice(j,1);p.charged=true;this.event('pickup',p.x,p.y);}
  const k=this.items.findIndex(item=>item.team===p.team&&item.x===p.x&&item.y===p.y&&itemReady(item,this.elapsed));
  if(k>=0){const [item]=this.items.splice(k,1);this.applyItem(p,item.type);this.event('item',p.x,p.y);}
 }
 applyItem(p,type){
  const now=this.elapsed;
  if(type==='shoes')p.speedUntil=now+15;
  if(type==='potion'||type==='fist'){p.fistStacks=Math.min(4,(p.fistUntil>now?p.fistStacks:0)+1);p.fistUntil=now+20;}
  if(type==='balloon'){p.doubleUntil=now+10;if(p.ammo>0)p.ammo=3;}
  if(type==='cannon'||type==='hammer'){
   this.events.push({type:'cannon',team:p.team,at:now,x:p.team?22:1,y:9});
   for(const enemy of this.players.filter(q=>q.team!==p.team&&q.hp>0)){
    this.damage(enemy,150,p.id);this.event('cannonHit',enemy.x,enemy.y);
    if(!enemy.hp)this.event('down',enemy.x,enemy.y);
   }
  }
  if(type==='blue'){
   if(this.random()<.5)p.reverseUntil=now+10;else p.slowUntil=now+10;
  }
  if(type==='red'){
   const choices=['shoes','potion','balloon'],first=pick(choices,this.random);
   const second=pick(choices.filter(t=>t!==first),this.random);
   this.applyItem(p,first);this.applyItem(p,second);
  }
 }
 startSanta(){
  const carrier=supplyCarrierForMap(this.map);
  const direction=carrier==='santa'?(this.random()<.5?1:-1):(this.flightCount%2===0?1:-1);
  this.flightCount++;
  const y0=this.random(),y1=this.random(),z0=this.random(),z1=this.random();
  // Sweep across the central playable field. Alternate left/right trips
  // on the beach and in the spring village.
  this.flight={start:this.elapsed,direction,carrier,y0:carrier==='santa'?y0:.58+y0*.14,y1:carrier==='santa'?y1:.58+y1*.14,z0,z1,dropped:false};
 }
 dropItems(origin=this.flight?{...flightPoint(this.flight,.5),carrier:this.flight.carrier}:{x:11.5,y:9,z:1.2},count=1){
  for(const team of [0,1]){
   const spots=[];
   for(let y=1;y<HEIGHT-1;y++)for(let x=2;x<=21;x++)
    if(this.canOccupy(team,x,y)&&(this.map==='space'||x!==12)&&!this.occupied(x,y,-1)&&(this.map!=='sky'||!this.supplies.some(s=>s.x===x&&s.y===y)&&!this.lightning.some(s=>s.x===x&&s.y===y))&&!this.items.some(i=>i.x===x&&i.y===y))spots.push({x,y});
   // Place distinct items within each team territory.
   for(let n=0;n<count&&spots.length;n++){
    const index=Math.min(spots.length-1,Math.floor(this.random()*spots.length));
    const [spot]=spots.splice(index,1);
    const item={...spot,team,type:pick(ITEM_TYPES,this.random),at:this.elapsed,from:origin};
    this.items.push(addLifetime(item,itemLanding(item)));
   }
  }
 }
 move(id,dir){
  const p=this.players[id];if(this.state!=='running'||!p||p.hp<=0||p.moveCd>0||!Number.isInteger(dir)||dir<0||dir>3)return false;
  if(p.reverseUntil>this.elapsed)dir=(dir+2)%4;
  p.dir=dir;const [dx,dy]=DIRECTIONS[dir],x=p.x+dx,y=p.y+dy;
  if(!canPlayerStep(this.map,p.team,p.x,p.y,x,y,this.elapsed)){p.moveCd=.1;return false;}
  const carry=p.moveCarry??0,at=this.elapsed+carry,origin=visualPosition(p,at);
  const duration=BASE_MOVE_SECONDS/(p.speedUntil>this.elapsed?1.3:1)/(p.abilitySpeedUntil>this.elapsed?p.abilitySpeed:1)/(p.slowUntil>this.elapsed ? .6 : 1);
  // Carry the frame remainder so held movement has the same speed at different refresh rates.
  p.x=x;p.y=y;p.moveCd=Math.max(0,duration+carry);p.moveCarry=0;
  p.motion={x0:origin.x,y0:origin.y,x1:x,y1:y,at,duration};
  // The last confirmed turns survive skipped or delayed network snapshots.
  // Compact [start ms, duration ms, destination cell, direction] records.
  const trail=p.motionTrail??(p.motionTrail=[]);
  trail.push([Math.round(at*1000),Math.round(duration*1000),y*WIDTH+x,dir]);
  if(trail.length>16)trail.shift();
  return true;
 }
 spawnLightning(){
  const spots=[];
  for(let y=1;y<HEIGHT-1;y++)for(let x=1;x<WIDTH-1;x++)
   if(!this.isWall(x,y)&&!this.occupied(x,y,-1)&&!this.lightning.some(l=>l.x===x&&l.y===y)&&(this.map!=='sky'||!this.items.some(i=>i.x===x&&i.y===y)&&!this.supplies.some(s=>s.x===x&&s.y===y)))spots.push({x,y});
  if(spots.length){const s=spots[Math.min(spots.length-1,Math.floor(this.random()*spots.length))];this.lightning.push(addLifetime({...s,at:this.elapsed},this.elapsed+(this.map==='sky'?1:0)));}
 }
 throwTargets(id,confirmedPlayer=this.players[id]){
  const p=confirmedPlayer;if(!p||p.hp<=0)return [];
  const sign=p.team===0?1:-1,targets=[];
  for(let x=p.x+sign;inside(x,p.y);x+=sign){
   if(enemyTerritory(p.team,x,this.map,p.y)&&!this.isWall(x,p.y))targets.push({x,y:p.y,distance:Math.abs(x-p.x)});
  }
  return targets;
 }
 useAbility(id){return activateAbility(this,id);}
 throwBall(id,power=.5,probe){
  const p=this.players[id];if(this.state!=='running'||!p||p.hp<=0||p.throwCd>0||(!p.ammo&&!p.charged))return false;
  const targets=this.throwTargets(id);if(!targets.length)return false;
  const target=targetForPower(targets,power);
  const lightningOnly=p.charged&&!p.ammo,launch=visualPosition(p,this.elapsed);
  const [dx,dy]=DIRECTIONS[teamThrowDirection(p.team)];p.throwCd=THROW_COOLDOWN;if(p.ammo)p.ammo--;if(!p.ammo)delete p.balloonPickup;
  this.actions.push({owner:id,at:this.elapsed});
  this.shots.push({...(Number.isSafeInteger(probe)&&probe>0?{probe}:{}),id:++this.serial,owner:id,team:p.team,x:p.x,y:p.y,dx,dy,targetX:target.x,targetY:target.y,
   distance:target.distance,steps:0,launch,charge:p.charged,lightningOnly,size:Math.min(MAX_BLAST_SIZE,blastSize(p,this.elapsed)+(p.empowerNext?2:0)),clock:0});
  p.empowerNext=false;p.charged=false;this.event('throw',p.x,p.y);return true;
 }
 kick(id){return this.throwBall(id);}
 splashCells(shot,x,y){
  if(this.isWall(x,y)||!Number.isInteger(shot.team)||!enemyTerritory(shot.team,x,this.map,y))return [];
  // Keep the splash centered on the impact. Water can pool under scenery,
  // but solid obstacles remain impassable and do not conduct electricity.
  const size=Math.max(BASE_BLAST_SIZE,Math.min(MAX_BLAST_SIZE,Math.round(shot.size||BASE_BLAST_SIZE)));
  const height=size+1;
  const minX=this.map==='space'?0:shot.team===0?(this.map==='glacier'||isVillageMap(this.map)?12:13):0,maxX=this.map==='space'||shot.team===0?WIDTH-1:10;
  const left=Math.max(minX,Math.min(maxX-size+1,x-Math.floor((size-1)/2)));
  const top=Math.max(0,Math.min(HEIGHT-height,y-Math.floor((height-1)/2)));
  const cells=[];
  for(let b=top;b<top+height;b++)for(let a=left;a<left+size;a++){
   // The village images have solid, permanently visible walls. Do not
   // record splash cells underneath their castles or divider.
   if(isVillageMap(this.map)&&(!enemyTerritory(shot.team,a,this.map,b)||this.isWall(a,b)))continue;
   cells.push([a,b]);
  }
  return cells;
 }
 impact(shot,x,y){
  const cells=this.splashCells(shot,x,y);
  if(!cells.length)return;
  const size=Math.max(BASE_BLAST_SIZE,Math.min(MAX_BLAST_SIZE,Math.round(shot.size||BASE_BLAST_SIZE))),height=size+1;
  for(const [a,b] of cells){
   const k=key(a,b),old=this.water.get(k);
   this.water.set(k,{x:a,y:b,expires:Math.max(old?.expires??0,this.elapsed+waterLife(size)),electricUntil:old?.electricUntil??0,...(old?.electricOwner!==undefined?{electricOwner:old.electricOwner}:{}),electric:(old?.electricUntil??0)>this.elapsed});
  }
  // New water touching a live electric tile inherits its remaining time.
  this.energize(cells,shot.charge?this.elapsed+ELECTRIC_LIFE:0,shot.owner);
  this.events.push({...(shot.probe?{probe:shot.probe,id:shot.id,owner:shot.owner}:{}),type:shot.charge?'shock':'splash',x,y,at:this.elapsed,cells,size,height});
 }
 energize(cells,until=this.elapsed+ELECTRIC_LIFE,owner=null){
  const seen=new Uint8Array(WIDTH*HEIGHT),connected=[];
  // A board-index stack avoids allocating coordinate arrays and string
  // visited-set keys for every neighbor of every simultaneous splash.
  // Preserve the original DFS order and equal-deadline ownership rules.
  for(const [sx,sy] of cells){
   if(!inside(sx,sy))continue;
   const seed=sy*WIDTH+sx;
   if(seen[seed])continue;
   const pending=[seed],component=[];let deadline=until,source=until>this.elapsed?owner:null,sourceCell=-1;
   while(pending.length){
    const cell=pending.pop();if(seen[cell])continue;seen[cell]=1;
    const x=cell%WIDTH,y=Math.floor(cell/WIDTH),w=this.water.get(key(x,y));
    if(!w||w.expires<=this.elapsed||this.isWall(x,y))continue;
    component.push(w);
    const existing=w.electricUntil??0;
    if(existing>deadline||(existing===deadline&&sourceCell>=0&&cell<sourceCell)){
     deadline=existing;source=w.electricOwner??null;sourceCell=cell;
    }
    if(y>0&&!seen[cell-WIDTH])pending.push(cell-WIDTH);
    if(x<WIDTH-1&&!seen[cell+1])pending.push(cell+1);
    if(y<HEIGHT-1&&!seen[cell+WIDTH])pending.push(cell+WIDTH);
    if(x>0&&!seen[cell-1])pending.push(cell-1);
   }
   if(deadline>this.elapsed)for(const w of component){w.electricUntil=deadline;w.electricOwner=source;w.electric=true;connected.push(w);}
  }
  return connected;
 }
 route(p,targets){
  if(!this.canOccupy(p.team,p.x,p.y))return null;
  const queue=[{x:p.x,y:p.y,first:null}],seen=new Set([key(p.x,p.y)]);
  for(let i=0;i<queue.length;i++){
   const n=queue[i];if(n.first!==null&&targets(n.x,n.y))return n.first;
   for(let d=0;d<4;d++){
    const [dx,dy]=DIRECTIONS[d],x=n.x+dx,y=n.y+dy,k=key(x,y);
    if(seen.has(k)||!this.canOccupy(p.team,x,y))continue;
    seen.add(k);queue.push({x,y,first:n.first??d});
   }
  }
  return null;
 }
 ai(p){
  if(p.moveCd>0)return;
  if(this.elapsed+1e-8<(p.aiNextThink??0))return;
  const delay=this.difficulty==='easy'?.22:this.difficulty==='hard'?.045:.11;
  p.aiNextThink=this.elapsed+delay;
  if(p.hp>0&&this.elapsed>=(p.abilityReadyAt??5)&&(p.character!==7||p.hp<=550))this.useAbility(p.id);
  const enemies=this.players.filter(q=>q.team!==p.team&&q.hp>0);if(!enemies.length)return;
  if(p.moveCd>0)return;
  if(this.difficulty!=='easy'&&ARENA_MAPS.includes(this.map)){
   tacticalAI(this,p,{itemReady,supplyReady,pickupAlive,blastSize});return;
  }
  if(this.water.get(key(p.x,p.y))?.electric){
   const d=this.route(p,(x,y)=>!this.water.get(key(x,y))?.electric);
   if(d!==null){this.move(p.id,d);return;}
  }
  if(this.items.some(item=>item.team===p.team&&itemReady(item,this.elapsed))){
   const d=this.route(p,(x,y)=>this.items.some(item=>item.team===p.team&&item.x===x&&item.y===y&&itemReady(item,this.elapsed)));
   if(d!==null){this.move(p.id,d);return;}
  }
  if(!p.ammo&&!p.charged){
   this.collect(p);if(!p.ammo&&!p.charged){
    const d=this.route(p,(x,y)=>this.lightning.some(l=>l.x===x&&l.y===y&&this.elapsed+1e-8>=(l.landAt??0))||this.supplies.some(s=>s.team===p.team&&s.x===x&&s.y===y&&supplyReady(s,this.elapsed)));
    if(d!==null)this.move(p.id,d);return;
   }
  }
  if(!p.charged&&this.lightning.length){
   const d=this.route(p,(x,y)=>this.lightning.some(l=>l.x===x&&l.y===y&&this.elapsed+1e-8>=(l.landAt??0)));
   if(d!==null){this.move(p.id,d);return;}
  }
  const aligned=enemies.filter(q=>inThrowLine(p,q,this.map)).sort((a,b)=>distance(p,a)-distance(p,b));
  if(aligned.length){
   const targets=this.throwTargets(p.id),target=aligned[0];
   const index=targets.findIndex(t=>t.x===target.x);
   if(index>=0)this.throwBall(p.id,targets.length===1?0:index/(targets.length-1));
   return;
  }
  const d=this.route(p,(x,y)=>enemies.some(q=>inThrowLine({...p,x,y},q,this.map)));
  if(d!==null)this.move(p.id,d);
 }
 step(dt,control={}){
  if(!Number.isFinite(dt)||dt<=0)return;
  if(this.state==='countdown'){
   const used=Math.min(this.countdown,Math.min(dt,.25));
   this.countdown=Math.max(0,this.countdown-used);
   if(this.countdown>1e-8)return;
   this.countdown=0;this.state='running';dt-=used;
  }
  if(this.state!=='running'||dt<=1e-8)return;
  let remaining=Math.min(dt,.25);
  while(remaining>1e-8&&this.state==='running'){
   const t=Math.min(.025,remaining);remaining-=t;this.elapsed=Math.min(this.duration,this.elapsed+t);
   // Expire each object independently before any collection or AI routing.
   this.supplies=this.supplies.filter(s=>pickupAlive(s,this.elapsed));
   this.items=this.items.filter(i=>pickupAlive(i,this.elapsed));
   this.lightning=this.lightning.filter(l=>pickupAlive(l,this.elapsed));
   for(const p of this.players){
    const previousMoveCd=p.moveCd;
    p.moveCd=Math.max(0,previousMoveCd-t);
    p.moveCarry=previousMoveCd>0&&previousMoveCd<=t?previousMoveCd-t:0;
    p.throwCd=Math.max(0,p.throwCd-t);
    if(p.hp<=0)continue;
    this.collect(p);
    if(control.multiplayer){
     const input=control.players[p.id];
     if(input&&Number.isInteger(input.dir))this.move(p.id,input.dir);
     if(control.bots.includes(p.id))this.ai(p);
    }else if(p.id===this.selected){
     if(Number.isInteger(control.dir))this.move(p.id,control.dir);
     if(control.throw||control.kick)this.throwBall(p.id,control.power??.5);
    }else this.ai(p);
   }
   if(this.map==='glacier'||isVillageMap(this.map)){
    if(this.elapsed+1e-8>=this.nextMonster&&this.nextMonster<this.duration){
     this.monster={start:this.nextMonster,kind:hasCenterSupplier(this.map)?(this.monsterOffset+this.monsterCount)%4:MONSTER_ORDER[(this.monsterOffset+this.monsterCount)%MONSTER_COUNT],dance:'zero-two',dropped:false,row:this.monsterRow};
     this.monsterCount++;this.nextMonster+=this.map==='desert'?15:hasCenterSupplier(this.map)?10:MONSTER_INTERVAL;
    }
    if(this.monster){
     const progress=this.elapsed-this.monster.start;
     const themed=hasCenterSupplier(this.map),timing=themed?centerTiming(this.map):null;
     const dropAt=themed?timing.entry:2;
     if(progress+1e-8>=dropAt&&!this.monster.dropped){this.dropItems({x:11.5,y:this.monster.row??this.monsterRow,z:1.2,...(['space','aqua','desert','sky','volcano'].includes(this.map)?{carrier:this.map==='sky'?'radiance':this.map==='volcano'?'meteor':'center'}:{})},3);this.monster.dropped=true;}
     if(progress+1e-8>=(themed?timing.entry+timing.hold+timing.exit:MONSTER_DURATION))this.monster=null;
    }
   }
   {
    while(this.elapsed+1e-8>=this.nextSanta){if(!hasCenterSupplier(this.map)||this.map==='candy')this.startSanta();this.nextSanta+=SANTA_INTERVAL;}
    if(this.flight){
     const progress=(this.elapsed-this.flight.start)/SANTA_DURATION;
     if(progress>=.5&&!this.flight.dropped){this.dropItems();this.flight.dropped=true;}
     if(progress>=1)this.flight=null;
    }
   }
   while(this.elapsed+1e-8>=this.nextCastleShot&&this.nextCastleShot<this.duration){
    for(const team of [0,1]){
     this.castleShots.push({team,start:this.nextCastleShot,target:castleTarget(team,this.random),landed:false});
    }
    this.nextCastleShot+=CASTLE_INTERVAL;
   }
   for(const shot of this.castleShots){
    if(!shot.landed&&this.elapsed+1e-8>=shot.start+CASTLE_FLIGHT){
     shot.landed=true;
     const {x,y,size}=shot.target;
     for(const p of this.players){
      if(p.hp>0&&p.team!==shot.team&&p.x>=x&&p.x<x+size&&p.y>=y&&p.y<y+size){
       this.damage(p,CASTLE_DAMAGE,null);this.event('cannonHit',p.x,p.y);
       if(!p.hp)this.event('down',p.x,p.y);
      }
     }
    }
   }
   this.castleShots=this.castleShots.filter(s=>this.elapsed-s.start<CASTLE_FLIGHT+.8);
   this.actions=this.actions.filter(a=>this.elapsed-a.at<.7);
   for(const p of this.players)if(p.doubleUntil<=this.elapsed&&p.ammo>1)p.ammo=1;
   for(let team=0;team<2;team++)while(this.elapsed+1e-8>=this.nextSupply[team]){this.spawnSupply(team);this.nextSupply[team]+=SUPPLY_INTERVAL/this.teamSize;}
   while(this.elapsed+1e-8>=this.nextLightning){this.spawnLightning();this.nextLightning+=6;}
   for(const s of this.shots){
    if(s.done)continue;s.clock+=t;
    while(s.clock>=.065&&!s.done){
     s.clock-=.065;s.x+=s.dx;s.y+=s.dy;s.steps++;
     // The balloon travels in the air and splashes only at its selected enemy-side landing tile.
     if(s.x===s.targetX&&s.y===s.targetY){this.impact(s,s.x,s.y);s.done=true;}
    }
   }
   this.shots=this.shots.filter(s=>!s.done);
   for(const [k,w] of this.water){
    if(w.expires<=this.elapsed)this.water.delete(k);
    else w.electric=(w.electricUntil??0)>this.elapsed;
   }
   for(const p of this.players){
    if(p.hp<=0)continue;
    if(this.water.get(key(p.x,p.y))?.electric){
     const before=p.hp;this.damage(p,ELECTRIC_DPS*t,this.water.get(key(p.x,p.y))?.electricOwner,true);
     if(before>0&&p.hp===0)this.event('down',p.x,p.y);
    }
   }
   this.events=this.events.filter(e=>this.elapsed-e.at<1);
   const alive=[0,1].map(team=>this.players.some(p=>p.team===team&&p.hp>0));
   if(!alive[0]||!alive[1]||this.elapsed>=this.duration-1e-8){
    if(this.elapsed>=this.duration-1e-8)this.elapsed=this.duration;
    this.state='ended';this.reason=(!alive[0]||!alive[1])?'elimination':'snowfall';
    const [a,b]=this.totals();this.winner=winnerForTotals(a,b);
   }
  }
 }
 damage(target,amount,owner=null,electric=false){
  if(!target?.active||!Number.isFinite(target.hp)||target.hp<=0||!Number.isFinite(amount)||amount<=0)return 0;
  const effective=abilityDamage(target,amount,this.elapsed,electric);
  if(!Number.isFinite(effective)||effective<=0)return 0;
  const before=target.hp;target.hp=Math.max(0,before-Math.min(before,effective));
  const actual=before-target.hp;
  const source=Number.isInteger(owner)?this.players[owner]:null;
  // Defeated participants can still own previously launched attacks;
  // inactive roster placeholders cannot earn damage credit.
  if(source?.active&&source.team!==target.team)source.damageDealt+=actual;
  return actual;
 }
 totals(){return [0,1].map(t=>this.players.filter(p=>p.team===t).reduce((s,p)=>s+p.hp,0));}
}

