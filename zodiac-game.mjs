import {roundedPath} from './compat69.mjs?v=0969';
import {mountQaMetrics} from './qa-metrics.mjs?v=0969';
import {APP_VERSION} from './version.mjs?v=0969';
import {prepareResort,drawResort,discharge,startled,stormPhase} from './resort-finale.mjs?v=0969';
import {paintInferno,paintArrival,floorSpirit} from './realms.mjs?v=0969';
import {prepareWorld,paintWorld,paintTerrain,worldReady,worldCrew} from './arena-worlds.mjs?v=0969';
import {isNewArena} from './arena-tiles.mjs?v=0932';
import {guardianHeight,balloonRadius} from './balloon-contact.mjs?v=0969';
import {setupSolo} from './solo-mobile.mjs?v=0932';
import {drawGauge,drawLanding} from './charge-hud.mjs?v=hud2';
import {createChargeInput} from './charge-input.mjs?v=0969';
import {effectProgress,accumulationProgress,finaleDuration} from './effect-timing.mjs?v=0969';
import {createTouchKick} from './touch-anywhere-kick.mjs?v=0918';
import {arenaFit,soloArenaFit} from './mobile-arena-fit.mjs?v=0930';
import {joystickVector,tryLandscape} from './mobile-joystick.mjs?v=0941';
import {createTouchDirections} from './touch-controls.mjs?v=096';
import {ABILITIES,abilityReady} from './zodiac-abilities.mjs?v=093';
import {createHitFeedback,drawImpactFeedback} from './combat-feedback.mjs?v=092';
import {createCountdownCues} from './countdown-cues.mjs?v=081';
import {drawVillageAccumulation as drawThemedAccumulation,prepareVillageAccumulation} from './village-accumulation.mjs?v=088';
import {hasCenterSupplier,drawCenterEvent,prepareSupplierMap} from './center-suppliers.mjs?v=0969';
import {createRenderBudget,renderDimensions,layerSize,surfaceNeeded,overlayNeeded,impactKey,createCachedBackdrop,releaseRaster,pruneArenaRasters} from './render-budget.mjs?v=0969';
import {danceMotion,paintDanceFrame} from './arena-motion-v057.mjs?v=0926';
import {drawWaterCannon,drawCastleWarnings,drawCastleProjectiles,drawItemCannonProjectiles} from './castle-water-cannons.mjs?v=0969';
import {kickMotion,shotPresentation} from './guardian-rig.mjs?v=0926';
import {prepareMotionArt,paintCharacter,portrait as drawPortrait,prepareGuardianRigs} from './character-art.mjs?v=0969';
import {createCharacterPicker} from './character-picker.mjs?v=0969';
import {createMultiplayer} from './multiplayer.mjs?v=0969';
import {createResultsUI} from './results-ui.mjs?v=0929';
import {returnFromResults} from './results-navigation.mjs?v=0969';
import {drawReferenceSideSnow,selectedHealthState} from './arena-finish-v058.mjs';
import {guardianMotion,drawCrescent,createGaitPresenter} from './arena-motion-v057.mjs?v=0926';
import {PLAYER_ART_SCALE,PICKUP_ART_SCALE,SANTA_ART_SCALE,REFERENCE_SNOW_FINAL_SURFACE} from './water-visual-style.mjs?v=058';
import {REF_WIDTH,REF_HEIGHT,VILLAGE_ART_RECTS,referencePoint as arenaPoint,referenceFit,referenceCorners,projectReferenceSurface,softShadow,teamBalloon,drawReferenceMonster,drawReferenceWater,drawVillageImpacts,villageCastleLaunch} from './reference-arena.mjs?v=0969';
import {drawGlacierFrame} from './glacier-frame.mjs?v=054';
import {speakShock} from './shock-voice.mjs?v=069';
import {projectPoint,drawProjectedSurface,withProjectedAnchor} from './arena-perspective.mjs';
import {ZodiacGame,GUARDIANS,WIDTH,HEIGHT,MAX_HP,durationForMap,ELECTRIC_LIFE,flightPoint,SANTA_DURATION,wall,gardenTile,auroraTile,isVillageMap,castleArea,castleTile,teamThrowDirection,chargePower,targetForPower,key,visualPosition,supplyCarrierForMap} from './zodiac-engine.mjs?v=0969';
import {createWaterTexture,drawWaterSurface} from './water-surface.mjs?v=056';
import {drawArenaSanta,drawSupplyItem,drawBalloon,actionPhase} from './zodiac-animation.mjs?v=0969';
import {OBSTACLES,drawObstacle,drawGlacierRow,drawFieldDecoration} from './glacier-arena.mjs?v=0969';
import {drawVillageBackdrop,createVillageLayout} from './village-scene.mjs?v=044';
import {drawCastle3D} from './castle.mjs?v=052';
import {drawVillageAccumulation,drawSceneSnowfall,drawShootingStar,drawSantaSleigh} from './winter.mjs?v=0969';
import {drawGardenBlock,drawGardenTree,drawAuroraTree,drawAuroraCrystal} from './garden-arena.mjs?v=073';
import {drawVillageDivider,drawVillageMonster,drawVillageDrift,drawCandyBalloons,drawCandySugarAccumulation} from './village-arenas.mjs?v=0969';
import {CANDY_FOREST_ORIGIN,itemTravelTime,candySupplyPose,drawCandyForest,drawCandyLaunch} from './candy-supply.mjs?v=0932';
import {supplyProgress,pickupOpacity,carryBalloon} from './pickup-lifetime.mjs?v=091';
import {drawVillageCarrier} from './village-supply.mjs?v=078';
import {createGameAudio} from './game-audio.mjs?v=082';
import {createPointerSelect,pointerOnlyButton} from './pointer-settings.mjs?v=079';
import {drawMovementOverlay} from './movement-diagnostics.mjs?v=0969';
const $=id=>document.getElementById(id);
const game=new ZodiacGame(),field=$('field'),fieldContext=field.getContext('2d'),sky=$('villageSnow').getContext('2d');
const music=createGameAudio(game.map);
const countdownCues=createCountdownCues();
const online=createMultiplayer(game,{onAudioUnlock:enableMusic,getAudioStatus:()=>music.status,onRoomReset:()=>{resultsUI.dismiss();reset();},onControlReset:()=>{cancelCharge();clearSurface();keys.clear();touchDirections.clear();touch.clear();},onLobbyMap:map=>{music.setMap(map);warmMap(map);},onMapChange:()=>{music.setMap(game.map);warmMap(game.map);gardenRows=null;mapRowsMap=game.map;c=groundLayer.getContext('2d');ground(game.map);c=fieldContext;}});
function warmMap(map){loadMapArt(map);if(map==='beach')prepareResort();else prepareVillageAccumulation(map);prepareSupplierMap(map,()=>game.state!=='running'||(typeof requestIdleCallback==='function'&&!renderBudget.low));}
let c=fieldContext;
const villageImage=document.querySelector('.scene img'),skyImage=document.querySelector('.scene .sky');
let sceneUnits=1200,villageLayout=createVillageLayout();
const FIELD_PAD_X=105,FIELD_PAD_TOP=145,FIELD_PAD_BOTTOM=30;
const T=48,PLAYER_DISPLAY_SCALE=2*PLAYER_ART_SCALE;
// Explicit URL switch only; normal matches incur no overlay drawing.
const qa=new URLSearchParams(location.search).get('qa')==='1'?mountQaMetrics(APP_VERSION):null;
const showMovement=new URLSearchParams(location.search).get('movement')==='1';
const fallbackMovementPoint=(x,y,map)=>map==='glacier'?projectPoint(x*T,y*T,WIDTH*T,HEIGHT*T):{x:x*T,y:y*T};
const renderBudget=createRenderBudget();
const touchDisplay=matchMedia('(pointer:coarse)');
let appliedLow=false;
// Fetch art for the selected room only. Even a first-time visitor can
// choose a name and a character before any large map files have arrived.
function loadArt(image,src,priority='low'){
 if(image.src)return;
 image.decoding='async';image.fetchPriority=priority;image.src=src;
}
const referenceArena=new Image();
const villageSources={
 sky:'arena-sky.webp',volcano:'arena-volcano.webp',space:'arena-space.webp',aqua:'arena-aqua.webp',desert:'arena-desert.webp',
 blossom:'arena-blossom-original-v077.webp',candy:'arena-candy-original-v076.webp',beach:'arena-beach-original-v079.webp'
};
const villageArenas=Object.fromEntries(Object.keys(villageSources).map(map=>[map,new Image()]));
const candyForestImage=new Image(),supplyCarriers=new Image();
function loadMapArt(map){
 prepareWorld(map);
 prepareMotionArt();
 if(isVillageMap(map)){
  loadArt(villageArenas[map],villageSources[map],'high');
  if(map==='candy')loadArt(candyForestImage,'candy-forest-v079.png');
 }else if(map==='glacier'){
  loadArt(referenceArena,'winter-reference-arena-v057.webp','high');
  loadArt(frontWallDecor,'winter-front-wall-v058.webp');
  loadArt(referenceFloor,'winter-reference-floor.webp');
  loadArt(winterMonsters,'winter-monsters-v050.webp');
  loadArt(extraMonsters,'winter-monsters-extra-v057.webp');
  loadArt(referenceCrater,'winter-reference-crater.webp');
 }
}
function drawCarrier(...args){
 loadArt(supplyCarriers,'village-supply-carriers-v078.png');
 drawVillageCarrier(...args);
}
function referencePoint(x,y){return arenaPoint(x,y,game.map);}
function castleProjectPoint(x,y){
 if(isVillageMap(game.map)&&y===9&&[1,2,22,23].includes(x))return villageCastleLaunch(game.map,x>12?1:0);
 return referencePoint(x,y);
}
const staticReference=document.createElement('canvas');
const mobileBackdrop=createCachedBackdrop();
let staticReferenceKey='';
const candySugarLayer=document.createElement('canvas');releaseRaster(candySugarLayer);
let candySugarStep=-1;
const themedLayer=document.createElement('canvas');releaseRaster(themedLayer);
let themedKey='',themedAt=-Infinity;
const iceFloor=new Image();
const winterMonsters=new Image();
const extraMonsters=new Image();
const winterVillage=new Image();
const frontWallDecor=new Image();
const referenceFloor=new Image();
const referenceCrater=new Image();
const referenceSnow=document.createElement('canvas');releaseRaster(referenceSnow);
const referenceSideSnow=document.createElement('canvas');releaseRaster(referenceSideSnow);
let referenceSnowStep=-1,previousHealth=null;
const referenceEffectLayer=document.createElement('canvas');releaseRaster(referenceEffectLayer);

const referenceEffectCtx=referenceEffectLayer.getContext('2d');
let effectFrameTime=-1,effectState=null,effectMap=null,effectLow=null,effectPriority=null,effectWaterKey=null;
const centerEventLayer=document.createElement('canvas');releaseRaster(centerEventLayer);


const winterCastles=[new Image(),new Image()];
// The legacy floor/castles are needed only if the primary background fails.
referenceArena.onerror=()=>{
 loadArt(iceFloor,'ice-floor-v053.webp');
 loadArt(winterCastles[0],'castle-winter-blue.webp');
 loadArt(winterCastles[1],'castle-winter-green.webp');
};
if(!online)loadMapArt(game.map);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const keys=new Set(),touch=new Set();
const sizeButtons=[...document.querySelectorAll('[data-team-size]')];
const mapPointer=createPointerSelect($('arenaMap')),monsterPointer=createPointerSelect($('monsterPosition'));
sizeButtons.forEach(pointerOnlyButton);
let historyMatchId=globalThis.crypto?.randomUUID?.()??String(Date.now())+Math.random();
const resultsUI=createResultsUI({
 isSoundEnabled:()=>sound&&music.effectsVolume>0,effectsVolume:()=>music.effectsVolume,
 online:!!online,onReplay:online?null:()=>{reset();start();},
 closeLabel:online?'방 대기실로 돌아가기':typeof globalThis.__bomblinkAsset==='function'?'처음으로':'온라인 대기실로 돌아가기',
 onClose:()=>returnFromResults({online,reset,localPreview:typeof globalThis.__bomblinkAsset==='function',location:window.location,stop:()=>{
  cancelCharge();keys.clear();touch.clear();globalThis.speechSynthesis?.cancel();music.sync('ready',0,[]);
 }})
});
const soloView=online?null:setupSolo(game,durationForMap,reset,resultsUI);
let sound=music.enabled,last=0,anim=0,previousState='',uiClock=0,powerClock=0,lastShockSpeech=-10,shockedId=null;
let mobileKick=null;
let touchProbe=null;
if(new URLSearchParams(location.search).get('touchDebug')==='1'){
 import('./touch-diagnostics.mjs?v=split1').then(({mountProbe})=>{touchProbe=mountProbe(chargePower);})
  .catch(err=>console.warn('Touch diagnostics unavailable',err));
}
const chargeInput=createChargeInput({
 observe:qa?event=>qa.input(event):undefined,
 now:()=>performance.now(),
 eligible:()=>{
  if(game.spectating||game.state!=='running')return null;
  const p=localPlayer();
  if(!p||p.hp<=0||(!p.ammo&&!p.charged)||p.throwCd>0||!aimTargets(p.id).length)return null;
  return p.id;
 },
 fire:({id,owner},seconds)=>{
  if(game.state==='running'&&id===game.selected){
   const power=chargePower(seconds);
   const probe=touchProbe?.request(seconds,targetForPower(aimTargets(id),power),owner==='surface'&&touch.size>0);
   if(online)online.throw(power,probe);else game.throwBall(id,power,probe);
  }
 }
});
const waterTexture=createWaterTexture(),waterPattern=fieldContext.createPattern(waterTexture,'repeat');
let scaleX=1,scaleY=1;
const playerPosition=p=>game.renderPositions?.get(p.id)??visualPosition(p,game.elapsed);
const hitFeedback=createHitFeedback();
const gaitPresenter=createGaitPresenter();let gaitPositions=new Map();
const ownFeedback=p=>online?.active&&!game.spectating&&game.selected===p.id&&!reduced.matches?online.feedback:null;
const playerPose=(p,shocked)=>{
 const visual=gaitPositions.get(p.id),feedback=ownFeedback(p);
 return guardianMotion(p,game.renderPositions?.get(p.id)?.time??game.elapsed,!!shocked,reduced.matches,
  feedback?feedback.gait(p,visual):visual);
};
function visibleCarrier(p){
 if(online&&p.id===game.selected&&game.shots.some(s=>s.preview&&s.owner===p.id))return {...p,ammo:0};
 const local=game.localAuthoritative,pos=playerPosition(p),b=local?.balloonPickup;
 if(local?.id===p.id&&local.throwCd>p.throwCd&&local.ammo<p.ammo)
  return {...p,ammo:local.ammo,charged:local.charged,balloonPickup:b};
 if(online&&p.id===game.selected&&local?.id===p.id&&local.ammo&&b&&
    b.at>(p.balloonPickup?.at??-1)&&((pos.time??game.elapsed)>=b.at-1e-5))return {...p,ammo:local.ammo,balloonPickup:b};
 return p;
}
function carriedBalloon(p,held,project,radius){
 const b=p.balloonPickup,pos=playerPosition(p);
 const ground=b?project(b.x+.5,b.y+.5):held;
 const time=online&&p.id===game.selected?(pos.time??game.elapsed):Math.min(game.elapsed,pos.time??game.elapsed);
 // On a late snapshot, do not drag a ball across multiple tiles.
 if(b&&Math.hypot(pos.x-(b.px??b.x),pos.y-(b.py??b.y))>1.4)return held;
 return carryBalloon(p,time,{...ground,r:radius(ground)},held);
}
function locallyCollected(supply){
 const p=game.players[game.selected];if(!p||!online)return false;
 const v=visibleCarrier(p),b=v.balloonPickup;
 return v!==p&&b&&supply.x===b.x&&supply.y===b.y&&supply.team===v.team&&supply.at<=b.at;
}
const actionKick=p=>{
 const feedback=ownFeedback(p);
 const phase=feedback?feedback.phase(game.actions,p,game.elapsed):actionPhase(game.actions,p.id,game.elapsed);
 return kickMotion(phase,!!chargeInput.current&&chargeInput.current.id===p.id,reduced.matches);
};
const displayedShot=s=>shotPresentation(s,s.renderAge??(game.renderSnapshotTime==null?0:game.elapsed-game.renderSnapshotTime));

function ellipse(ctx,x,y,rx,ry,color){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
function polygon(ctx,points,color){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=color;ctx.fill();}
function rounded(ctx,x,y,w,h,r,color){ctx.beginPath();roundedPath(ctx,x,y,w,h,r);ctx.fillStyle=color;ctx.fill();}
function bolt(ctx,x,y,size,color){
 const s=size;polygon(ctx,[[x+s*.12,y-s],[x-s*.65,y+s*.12],[x-s*.08,y+s*.12],[x-s*.22,y+s],[x+s*.72,y-s*.18],[x+s*.12,y-s*.18]],color);
}
function ground(map='glacier'){
 const w=WIDTH*T,h=HEIGHT*T,g=c.createLinearGradient(0,0,w*.28,h);
 if(map==='blossom'){g.addColorStop(0,'#f9bdd5');g.addColorStop(1,'#d98da9');}
 else if(map==='candy'){g.addColorStop(0,'#ffdfb3');g.addColorStop(1,'#e79b78');}
 else if(map==='beach'){g.addColorStop(0,'#73e4e0');g.addColorStop(1,'#29a9c1');}
 else if(map==='garden'){g.addColorStop(0,'#e6c08a');g.addColorStop(1,'#d4aa72');}
 else if(map==='aurora'){g.addColorStop(0,'#183b58');g.addColorStop(.5,'#245b63');g.addColorStop(1,'#102842');}
 else {g.addColorStop(0,'#98d4ec');g.addColorStop(1,'#5ba7d5');}
 c.fillStyle=g;c.fillRect(0,0,w,h);
 if(map==='glacier'&&iceFloor.complete&&iceFloor.naturalWidth){
  c.drawImage(iceFloor,0,0,w,h);
  const light=c.createLinearGradient(0,0,0,h);light.addColorStop(0,'#e9faff29');light.addColorStop(1,'#226ba92a');
  c.fillStyle=light;c.fillRect(0,0,w,h);
 }
 // Scattered flecks have no tile edges or repeating rows.
 let seed=613;
 const random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
 for(let i=0;i<220;i++){
  const x=random()*w,y=random()*h,rx=1+random()*5,ry=.45+random()*1.1;
  ellipse(c,x,y,rx,ry,map==='garden'?'#ad83554a':map==='aurora'?'#a7fff44d':'#91b8c34d');
 }
 if(map==='aurora'){
  c.save();c.globalCompositeOperation='screen';
  for(let i=0;i<4;i++){
   const y=h*(.12+i*.19),glow=c.createLinearGradient(0,y-34,0,y+42);
   glow.addColorStop(0,'#27e8b000');glow.addColorStop(.5,i%2?'#54c9ff32':'#51ffb638');glow.addColorStop(1,'#4bd8ff00');
   c.fillStyle=glow;c.beginPath();c.moveTo(0,y+12);c.bezierCurveTo(w*.25,y-54,w*.58,y+54,w,y-18);c.lineTo(w,y+35);c.bezierCurveTo(w*.6,y+102,w*.3,y-3,0,y+66);c.closePath();c.fill();
  }
  c.restore();
 }
}
function water(){
 drawWaterSurface(c,game.water,anim,waterTexture,waterPattern,T,reduced.matches);
}
function chargeAmount(){
 return chargeInput.current?chargePower(chargeInput.displayed()):0;
}
const localPlayer=()=>game.localAuthoritative??game.players[game.selected];
const aimTargets=id=>game.throwTargets(id,id===game.selected?localPlayer():game.players[id]);
function updatePower(){
 const power=chargeAmount(),targets=aimTargets(game.selected);
 const target=targetForPower(targets,power);
 $('powerFill').style.width=power*100+'%';$('powerNeedle').style.left=power*100+'%';
 $('powerTrack').setAttribute('aria-valuenow',String(Math.round(power*100)));
 $('powerText').textContent=chargeInput.current&&target?'놓으면 '+target.distance+'칸':targets.length?'누르고 원하는 거리에 떼기':'발차기 가능한 상대 진영 없음';
}
function aimPreview(){
 if(!chargeInput.current||game.state!=='running')return;
 const targets=aimTargets(chargeInput.current.id),target=targetForPower(targets,chargeAmount());
 if(!target)return;
 let x=(target.x+.5)*T,y=(target.y+.5)*T;
 if(game.map==='glacier')({x,y}=projectPoint(x,y,WIDTH*T,HEIGHT*T));
 drawLanding(c,x,y);
}

function playerLabel(p,x,y){
 const name=game.networkNames?.[p.id];if(!online||!name)return;
 c.save();c.font='bold 13px sans-serif';c.textAlign='center';c.textBaseline='middle';
 c.lineWidth=3;c.strokeStyle='#142238';c.strokeText(name,x,y,125);
 c.fillStyle=p.id===game.selected?'#ffe077':'#ffffff';c.fillText(name,x,y,125);c.restore();
}
function guardian(p,t){
 const pos=playerPosition(p);
 const x=(pos.x+.5)*T,y=(pos.y+.68)*T;
 c.save();c.translate(x,y);c.scale(scaleY/scaleX,1);c.translate(-x,-y);
 // Enlarge the artwork around the feet while retaining the grid collision size.
 c.save();c.translate(x,y);c.scale(PLAYER_DISPLAY_SCALE,PLAYER_DISPLAY_SCALE);c.translate(-x,-y);
 ellipse(c,x,y+8,23,7,'#283f6070');
 c.strokeStyle=p.team?'#148a54':'#1686d0';c.lineWidth=3;c.beginPath();c.ellipse(x,y+7,22,7,0,0,Math.PI*2);c.stroke();
 if(!game.spectating&&p.id===game.selected){c.strokeStyle='#f5a92a';c.lineWidth=3;c.beginPath();c.ellipse(x,y+7,25,9,0,0,Math.PI*2);c.stroke();}
 const shocked=game.water.get(key(p.x,p.y))?.electric;
 const pose=playerPose(p,shocked),kick=actionKick(p);
 if(!paintCharacter(c,p,x,y+5,70,{...pose,bob:pose.bob*.43,shake:pose.shake*.6},kick))
  ellipse(c,x,y-10,16,16,p.team?'#26996a':'#297dbf');
 if(shocked){
  c.save();c.shadowColor='#62e7ff';c.shadowBlur=12;
  const phase=reduced.matches?0:Math.floor(anim*12);
  for(let i=0;i<4;i++){
   const sx=x-21+i*13,sy=y-12-((phase+i*7)%19);
   c.strokeStyle='#d3fbff';c.lineWidth=2;c.beginPath();c.moveTo(sx,sy);c.lineTo(sx+5,sy-6);c.lineTo(sx+2,sy-9);c.lineTo(sx+9,sy-14);c.stroke();
  }c.restore();
 }
 if(visibleCarrier(p).ammo){const b=carriedBalloon(visibleCarrier(p),{x:x+(p.team?-1:1)*36,y:y-10-pose.bob*.3,r:.48},(x,y)=>({x:x*T,y:y*T}),()=>PICKUP_ART_SCALE);drawBalloon(c,b.x,b.y,false,b.r);}
 if(p.charged){c.save();c.shadowColor='#fff28b';c.shadowBlur=9;bolt(c,x+(p.team?-1:1)*38,y-13,10,'#ffdc52');c.restore();}
 c.restore();
 // Keep the bar visible above the enlarged sprite, including at the top edge.
 const barY=y-69*PLAYER_DISPLAY_SCALE;
 rounded(c,x-40,barY,80,10,4,'#48252c');
 if(p.hp>0)rounded(c,x-38,barY+2,76*Math.min(1,p.hp/MAX_HP),6,3,'#f04444');
 // Six dividers produce seven equal 100-HP segments.
 c.strokeStyle='#361d2a';c.lineWidth=1;
 for(let i=1;i<7;i++){const tick=x-38+76*i/7;c.beginPath();c.moveTo(tick,barY+1);c.lineTo(tick,barY+9);c.stroke();}

 if(game.state==='running'&&!game.spectating&&chargeInput.current?.id===p.id)drawGauge(c,x,barY,chargeAmount(),WIDTH*T);
 else playerLabel(p,x,barY-36);
 if(!game.spectating&&p.id===game.selected){
  polygon(c,[[x-10,barY-27],[x+10,barY-27],[x,barY-11]],'#ffdc4e');
  c.strokeStyle='#754414';c.lineWidth=2;c.stroke();
 }
 if(shocked){
  rounded(c,x+26,y-106,106,28,9,'#fffdf5ee');
  c.fillStyle='#9c251e';c.font='bold 13px sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText('앗따거!',x+79,y-92);
 }
 c.restore();
}
function objects(){
 for(const item of game.items){
  c.save();c.globalAlpha*=pickupOpacity(item,game.elapsed);
  const f=Math.min(1,Math.max(0,(game.elapsed-item.at)/itemTravelTime(item)));
  const x=(item.x+.5)*T,y=(item.y+.5)*T;
  if(item.from?.carrier==='candy-forest'&&f<1){
   const pose=candySupplyPose(item,game.elapsed,{x,y},{x:CANDY_FOREST_ORIGIN.x/1672*WIDTH*T,y:0});
   c.save();c.translate(pose.x,pose.y);c.scale(pose.scale,pose.scale);drawSupplyItem(c,item,0,0,anim);c.restore();
  }else if(item.from&&f<1){
   const sx=item.from.x*T,sy=(item.from.y-item.from.z)*T;
   drawSupplyItem(c,item,sx+(x-sx)*f,sy+(y-sy)*f*f,anim);
  }else drawSupplyItem(c,item,x,y,anim);
  c.restore();
 }
 for(const supply of game.supplies){
  if(locallyCollected(supply))continue;
  c.save();c.globalAlpha*=pickupOpacity(supply,game.elapsed);
  const targetX=(supply.x+.5)*T,targetY=(supply.y+.5)*T;
  const progress=supplyProgress(supply,game.elapsed),originX=supply.team?22.5*T:1.5*T;
  const x=originX+(targetX-originX)*progress,y=9*T+(targetY-9*T)*progress-Math.sin(progress*Math.PI)*48;
  // Team rings remain visible underneath the enlarged balloon.
  c.strokeStyle=supply.team?'#2f9164':'#2379af';c.lineWidth=3;
  c.beginPath();c.ellipse(targetX,targetY+16,21*PICKUP_ART_SCALE,7*PICKUP_ART_SCALE,0,0,Math.PI*2);c.stroke();
  drawBalloon(c,x,y,false,PICKUP_ART_SCALE);
  c.restore();
 }
 for(const l of game.lightning){
  c.save();c.globalAlpha*=pickupOpacity(l,game.elapsed);
  const x=(l.x+.5)*T,y=(l.y+.5)*T;
  c.save();c.translate(x,y);c.scale(2*PICKUP_ART_SCALE,2*PICKUP_ART_SCALE);c.shadowBlur=6;c.shadowColor='#ffe55a';ellipse(c,0,0,17,17,'#e8ad37');bolt(c,0,0,13,'#fff8ad');c.restore();
  c.restore();
 }
 for(const s of game.shots){
  const q=displayedShot(s);
  const x=q.x*T,y=q.y*T-6-q.arc*32;
  if(s.lightningOnly){c.save();c.shadowColor='#fff176';c.shadowBlur=12;bolt(c,x,y,16,'#ffeb66');c.restore();}
  else drawBalloon(c,x,y,s.charge);
 }
}
function effects(skipSplashes=false){
 for(const e of game.events){
  if(e.type==='cannon')continue;
  if(e.type==='cannonHit'||e.type==='item'){
   const f=effectProgress(game.elapsed,e.at,.8);if(f===null)continue;
   c.save();c.globalAlpha=1-f;c.strokeStyle=e.type==='cannonHit'?'#ff8856':'#ffe091';c.lineWidth=3;
   c.beginPath();c.ellipse((e.x+.5)*T,(e.y+.5)*T,8+f*26,4+f*14,0,0,Math.PI*2);c.stroke();c.restore();continue;
  }
  if(skipSplashes||!['splash','shock'].includes(e.type))continue;
  const f=effectProgress(game.elapsed,e.at,.75);if(f===null)continue;
  const x=(e.x+.5)*T,y=(e.y+.5)*T;
  c.save();c.globalAlpha=1-f;c.strokeStyle=e.type==='shock'?'#fff38c':'#b8f4ff';c.lineWidth=3*(1-f)+1;
  c.beginPath();c.ellipse(x,y,8+f*35,4+f*17,0,0,Math.PI*2);c.stroke();
  if(e.cells?.length){
   const xs=e.cells.map(v=>v[0]),ys=e.cells.map(v=>v[1]),left=Math.min(...xs)*T,top=Math.min(...ys)*T;
   const w=e.size*T,h=(e.height??e.size)*T;c.strokeStyle=e.type==='shock'?'#ffe55a':'#c8f5ff';c.lineWidth=2*(1-f)+1;
   c.strokeRect(left+w*f*.12,top+h*f*.12,w*(1-f*.24),h*(1-f*.24));
  }
  for(let i=0;i<10;i++){
   const a=i*Math.PI*2/10,r=7+f*(22+(i%3)*7),px=x+Math.cos(a)*r,py=y+Math.sin(a)*r*.65-Math.sin(f*Math.PI)*15;
   ellipse(c,px,py,3*(1-f)+1,4*(1-f)+1,e.type==='shock'?(i%2?'#ffc82e':'#fff7ad'):(i%2?'#6cdbff':'#d4faff'));
  }
  c.restore();
 }
}
const groundLayer=document.createElement('canvas');groundLayer.width=WIDTH*T;groundLayer.height=HEIGHT*T;
c=groundLayer.getContext('2d');ground();c=fieldContext;
iceFloor.onload=()=>{if(game.map==='glacier'){c=groundLayer.getContext('2d');ground('glacier');c=fieldContext;}};
const sceneSnowLayer=document.createElement('canvas');sceneSnowLayer.width=1200;sceneSnowLayer.height=440;const sceneSnowCtx=sceneSnowLayer.getContext('2d');
const snowLayer=document.createElement('canvas');snowLayer.width=1200;snowLayer.height=440;const snowCtx=snowLayer.getContext('2d');let snowStep=-1;
const surfaceLayer=document.createElement('canvas');surfaceLayer.width=WIDTH*T;surfaceLayer.height=HEIGHT*T;
const surfaceCtx=surfaceLayer.getContext('2d');
let gardenRows=null,mapRowsMap=game.map;
function mapLayers(){
 if(isVillageMap(game.map))return Array.from({length:HEIGHT},(_,y)=>({depth:y+1,draw:()=>drawVillageDivider(c,{x:11.5*T,y:(y+.78)*T,scale:1},game.map,Math.max(0,1-game.elapsed/durationForMap(game.map)))}));
 if(mapRowsMap!==game.map){gardenRows=null;mapRowsMap=game.map;}
 if(!gardenRows){
  gardenRows=[];
  for(let y=0;y<HEIGHT;y++){
   const row=document.createElement('canvas');row.width=WIDTH*T;row.height=T;
   const ctx=row.getContext('2d');
   for(let x=0;x<WIDTH;x++){
    const tile=game.map==='garden'?gardenTile(x,y):auroraTile(x,y);
    if(game.map==='garden'&&tile==='tree')drawGardenTree(ctx,x,0,T);
    else if(game.map==='garden'&&tile==='block')drawGardenBlock(ctx,x,0,T);
    else if(game.map==='garden'&&(tile==='christmas'||tile==='santa'))drawFieldDecoration(ctx,tile,x,0,T);
    else if(game.map==='aurora'&&tile==='tree')drawAuroraTree(ctx,x,0,T);
    else if(game.map==='aurora'&&tile==='crystal')drawAuroraCrystal(ctx,x,0,T);
   }
   gardenRows.push(row);
  }
 }
 return gardenRows.map((row,y)=>({depth:y+1,draw:()=>c.drawImage(row,0,y*T)}));
}
function castleEquipment(project,scale=1){
 for(const team of [0,1]){
  const p=project(team?23:1,9);
  drawWaterCannon(c,p.x,p.y-90*scale,scale,team);
 }
}
function winterCastle(team){
 const image=winterCastles[team],area=castleArea(team),x=area.x*T,y=area.y*T;
 if(!image.complete||!image.naturalWidth){drawCastle3D(c,area,team,T,0,0);return;}
 const w=5*T,h=5.1*T,center=(area.x+area.w/2)*T;
 c.drawImage(image,center-w/2,y+area.h*T-h,w,h);
}
function drawMonster(){
 const m=game.monster;if(!m)return;
 const age=game.elapsed-m.start,{x,y}=projectPoint(11.5*T,9*T,WIDTH*T,HEIGHT*T);
 const grow=Math.max(0,Math.min(1,age/2)),burst=age>=4;
 c.save();c.translate(x,y);c.scale(scaleY/scaleX,1);
 if(!burst&&winterMonsters.complete&&winterMonsters.naturalWidth){
  const sheet=m.kind>=5&&extraMonsters.complete&&extraMonsters.naturalWidth?extraMonsters:winterMonsters;
  const id=sheet===extraMonsters?m.kind-5:m.kind%5,cw=sheet.naturalWidth/(sheet===extraMonsters?4:5),ch=sheet.naturalHeight;
  const dance=danceMotion(age,'zero-two',reduced.matches);
  c.save();c.scale(grow,grow);
  // Five times the original sprite: 5/6 of its previous size.
  c.shadowColor='#294f7899';c.shadowBlur=22;c.shadowOffsetY=12;
  paintDanceFrame(c,{sheet,sx:id*cw,sy:0,sw:cw,sh:ch},0,320,640,dance);c.restore();
 }
 if(burst){
  const f=Math.min(1,(age-4)/.7);c.globalAlpha=1-f;
  for(let i=0;i<12;i++){
   const angle=i*Math.PI/6,r=40+f*230;
   ellipse(c,Math.cos(angle)*r,Math.sin(angle)*r,12*(1-f)+3,12*(1-f)+3,i%2?'#fff3aa':'#d6f7ff');
  }
  rounded(c,-62,-72,124,65,20,'#fffdf8');c.fillStyle='#d62f3d';c.font='bold 36px sans-serif';
  c.textAlign='center';c.textBaseline='middle';c.fillText('펑!',0,-40);
 }
 const [blue,green]=game.totals();
 rounded(c,-112,-340,224,36,9,'#122d4aee');
 c.fillStyle='#d6f6ff';c.font='bold 16px sans-serif';c.textAlign='center';c.textBaseline='middle';
 c.fillText('중간 체력  '+Math.ceil(blue)+' : '+Math.ceil(green),0,-322);
 c.restore();
}

function referencePlayer(p,dt,resortAge=-1){
 const pos=playerPosition(p),q=referencePoint(pos.x+.5,pos.y+.75);
 const x=q.x,y=q.y,h=guardianHeight(game.teamSize,q);
 const shocked=game.water.get(key(p.x,p.y))?.electric;
 const pose=playerPose(p,shocked),kick=actionKick(p);
 softShadow(c,x,y+2,h*.43,h*.10,.45);
 // A team ring remains readable even when both players pick the same animal.
 c.save();c.strokeStyle=p.team?'#38d56a':'#40a9ff';c.lineWidth=3*q.scale;c.beginPath();c.ellipse(x,y+2,h*.31,h*.085,0,0,Math.PI*2);c.stroke();c.restore();
 if(resortAge>=0&&startled(c,p,x,y,h,resortAge,reduced.matches))return;
 const hit=hitFeedback.pose(p.id,game.elapsed,reduced.matches);
 if(!paintCharacter(c,p,x+hit.x,y+hit.y,h,pose,kick))
  ellipse(c,x,y-h*.35,h*.31,h*.35,p.team?'#4aaf55':'#287bda');
 if(visibleCarrier(p).ammo){
  const b=carriedBalloon(visibleCarrier(p),{x:x+(p.team?-1:1)*h*.40,y:y-h*.12-pose.bob*.45,r:13*q.scale},referencePoint,balloonRadius);
  teamBalloon(c,b.x,b.y,b.r,p.team,false);
 }
 if(p.charged){c.save();c.shadowColor='#fff5a0';c.shadowBlur=10;bolt(c,x+(p.team?-1:1)*h*.44,y-h*.13,13,'#ffde59');c.restore();}
 const barW=61*q.scale,barY=y-h-10-pose.bob;
 rounded(c,x-barW/2,barY,barW,9,4,'#362433');rounded(c,x-barW/2+1.5,barY+1.5,(barW-3)*Math.max(0,p.hp/MAX_HP),6,2,p.team?'#e95360':'#ee515b');
 c.strokeStyle='#412b35';c.lineWidth=1.2;
 for(let i=1;i<7;i++){const tx=x-barW/2+barW*i/7;c.beginPath();c.moveTo(tx,barY);c.lineTo(tx,barY+9);c.stroke();}
 if(game.state==='running'&&!game.spectating&&chargeInput.current?.id===p.id)drawGauge(c,x,barY,chargeAmount(),REF_WIDTH);
 else playerLabel(p,x,barY-34);
 if(!game.spectating&&p.id===game.selected){
  c.save();c.shadowColor='#f6b53c';c.shadowBlur=7;polygon(c,[[x-12,barY-25],[x+12,barY-25],[x,barY-7]],'#ffe171');c.strokeStyle='#8f5219';c.lineWidth=2;c.stroke();c.restore();
 }
 if(shocked){
  const sx0=x+pose.shake,sy0=y-pose.bob;
  c.save();c.beginPath();
  for(let k=0;k<5;k++){
   const sx=sx0+h*(k/4-.5),sy=sy0-h*.18-((game.elapsed*55+k*19)%Math.max(1,h*.61));
   c.moveTo(sx,sy);c.lineTo(sx+8,sy-10);c.lineTo(sx+2,sy-14);c.lineTo(sx+12,sy-24);
  }
  if(renderBudget.low){
   c.lineJoin='round';c.strokeStyle='#ffca1888';c.lineWidth=6;c.stroke();
  }else{c.shadowColor='#ffca18';c.shadowBlur=13;}
  c.strokeStyle='#fff9c5';c.lineWidth=3;c.stroke();c.restore();
  const bx=Math.max(5,Math.min(REF_WIDTH-114,x+15)),by=y-h*.82-pose.bob;
  rounded(c,bx,by,108,29,10,'#fffdf4f6');c.strokeStyle='#f2ba31';c.lineWidth=2;c.stroke();
  polygon(c,[[bx+10,by+26],[bx+2,by+36],[bx+25,by+28]],'#fffdf4');
  c.fillStyle='#9c251e';c.font='bold 16px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText('앗따거!',bx+54,by+15);
 }
}
function referenceObjects(){
 for(const item of game.items){
  c.save();c.globalAlpha*=pickupOpacity(item,game.elapsed);
  const f=Math.min(1,Math.max(0,(game.elapsed-item.at)/itemTravelTime(item))),target=referencePoint(item.x+.5,item.y+.5);
  let x=target.x,y=target.y,scale=.75;
  if(paintArrival(c,item,target,f>1-1e-8?1:f,game.elapsed)){c.restore();continue;}
  if(item.from?.carrier==='candy-forest'){
   const pose=candySupplyPose(item,game.elapsed,target,item.from);
   ({x,y,scale}=pose);
  }else if(item.from&&f<1){
   const special=['monkey','sage'].includes(item.from.carrier);
   const origin=item.from.carrier==='center'?{x:836,y:game.map==='desert'?550:305}:referencePoint(item.from.x,item.from.y+(special?0:.5)),sy=origin.y-item.from.z*(special?80:70);
   x=origin.x+(x-origin.x)*f;y=sy+(y-sy)*f*f-Math.sin(f*Math.PI)*45;
  }
  softShadow(c,target.x,target.y+8,19*PICKUP_ART_SCALE,5*PICKUP_ART_SCALE,item.from?.carrier==='candy-forest'? .32*Math.max(.1,f):.32);
  c.save();c.translate(x,y);c.scale(scale,scale);drawSupplyItem(c,item,0,0,anim);c.restore();
  c.restore();
 }
 for(const supply of game.supplies){
  if(locallyCollected(supply))continue;
  c.save();c.globalAlpha*=pickupOpacity(supply,game.elapsed);
  const target=referencePoint(supply.x+.5,supply.y+.5),f=supplyProgress(supply,game.elapsed);
  if(game.map==='sky'&&f<1-1e-8){floorSpirit(c,target,f,game.elapsed);c.restore();continue}
  const origin=isVillageMap(game.map)?villageCastleLaunch(game.map,supply.team):referencePoint(supply.team?22.5:1.5,9.5);
  const x=origin.x+(target.x-origin.x)*f,y=origin.y+(target.y-origin.y)*f-Math.sin(f*Math.PI)*48;
  softShadow(c,target.x,target.y+8,25*target.scale*PICKUP_ART_SCALE,7*target.scale*PICKUP_ART_SCALE,.40);
  const colors=supply.team?[1,3,1,2,0]:[0,3,0,0,3];
  const color=isNewArena(game.map)?colors[(supply.x+supply.y*3)%colors.length]:supply.team;
  teamBalloon(c,x,y,balloonRadius(target),supply.team,false,f>=1,color);
  c.restore();
 }
 for(const l of game.lightning){
  c.save();c.globalAlpha*=pickupOpacity(l,game.elapsed);
  const q=referencePoint(l.x+.5,l.y+.5);
  if(game.map==='sky'&&game.elapsed+1e-8<l.landAt){floorSpirit(c,q,game.elapsed-l.at,game.elapsed);c.restore();continue}
  softShadow(c,q.x,q.y+5,18*PICKUP_ART_SCALE,5*PICKUP_ART_SCALE,.35);c.save();c.shadowColor='#ffeb70';c.shadowBlur=11;ellipse(c,q.x,q.y,16*q.scale*PICKUP_ART_SCALE,16*q.scale*PICKUP_ART_SCALE,'#efb732');bolt(c,q.x,q.y,14*q.scale*PICKUP_ART_SCALE,'#fff6ad');c.restore();
  c.restore();
 }
 for(const s of game.shots){
  const pos=displayedShot(s),q=referencePoint(pos.x,pos.y);
  const village=isVillageMap(game.map),radius=18*q.scale;
  // The bottom of the flying balloon reaches the exact floor point at
  // impact, while its shadow shows the ground position throughout flight.
  const y=q.y-(village?radius*.88:8)-pos.arc*44;
  if(village)softShadow(c,q.x,q.y,radius*.85,radius*.26,.34*(1-pos.arc*.55));
  if(s.lightningOnly){c.save();c.shadowColor='#fff176';c.shadowBlur=13;bolt(c,q.x,y,16,'#ffeb76');c.restore();}
  else teamBalloon(c,q.x,y,radius,s.team,s.charge);
 }
}
function renderReference(dt){
 const resortAge=game.map==='beach'?finaleAge():-1;
 const fill=(matchMedia('(pointer:fine)').matches||matchMedia('(pointer:coarse) and (orientation:landscape) and (max-height:600px)').matches)&&(['countdown','running','paused'].includes(game.state)||resortAge>=0);
 const fit=soloView?.wide&&!isNewArena(game.map)
  ?soloArenaFit(field.width,field.height,VILLAGE_ART_RECTS[game.map]??{x:0,y:0,w:REF_WIDTH,h:REF_HEIGHT})
  :arenaFit(field.width,field.height,REF_WIDTH,REF_HEIGHT,fill||isNewArena(game.map));
 c=fieldContext;c.setTransform(fit.scaleX,0,0,fit.scaleY,fit.x,fit.y);
 const village=isVillageMap(game.map);
 // Combine static artwork once instead of resampling both source images on every frame.
 const readyFront=!village&&frontWallDecor.complete&&frontWallDecor.naturalWidth;
 const raster=layerSize(fit.scaleX*REF_WIDTH,fit.scaleY*REF_HEIGHT,REF_WIDTH,REF_HEIGHT);
 const density=Math.max(raster.width/REF_WIDTH,raster.height/REF_HEIGHT);
 const bgKey=raster.width+'x'+raster.height+':'+game.map+':'+String(!!readyFront)+':'+worldReady(game.map);
 if(staticReferenceKey!==bgKey){
  staticReference.width=raster.width;staticReference.height=raster.height;
  const bg=staticReference.getContext('2d');
  bg.setTransform(raster.width/REF_WIDTH,0,0,raster.height/REF_HEIGHT,0,0);
  if(village){
   const {x,y,w,h}=VILLAGE_ART_RECTS[game.map];
   bg.fillStyle='#17263e';bg.fillRect(0,0,REF_WIDTH,REF_HEIGHT);
   bg.drawImage(villageArenas[game.map],x,y,w,h);
   if(isNewArena(game.map))paintTerrain(bg,game.map,villageArenas[game.map]);
  }else bg.drawImage(referenceArena,0,0,REF_WIDTH,REF_HEIGHT);
  if(readyFront){
   const cut=830,sy=frontWallDecor.naturalHeight*cut/REF_HEIGHT;
   bg.drawImage(frontWallDecor,0,sy,frontWallDecor.naturalWidth,frontWallDecor.naturalHeight-sy,0,cut,REF_WIDTH,REF_HEIGHT-cut);
  }
  if(!village)drawCrescent(bg,1075,41,26);staticReferenceKey=bgKey;
 }
 // In the low tier, expensive layered backdrops are composited at 20 Hz.
 // The source art, screen lighting and temple occlusion are baked together;
 // actors and all gameplay overlays are still drawn on every actor frame.
 const cachedWorld=renderBudget.low&&game.state==='running'&&['aqua','space','beach'].includes(game.map);
 if(cachedWorld){
  mobileBackdrop.paint(c,staticReference,{key:bgKey+':'+reduced.matches,time:game.elapsed,hz:20,
   width:raster.width,height:raster.height,refWidth:REF_WIDTH,refHeight:REF_HEIGHT},bg=>{
    if(game.map==='beach')drawResort(bg,VILLAGE_ART_RECTS.beach,villageArenas.beach,game.elapsed/durationForMap('beach'),-1,game.elapsed,reduced.matches);
    else paintWorld(bg,game.map,game,-1,reduced.matches,true);
   });
 }else{mobileBackdrop.invalidate();c.drawImage(staticReference,0,0,REF_WIDTH,REF_HEIGHT);}
 // The illustrated divider progressively melts into a matching clean ice lane.
 const strength=Math.max(0,1-game.elapsed/durationForMap(game.map));
 if(!village&&referenceFloor.complete&&referenceFloor.naturalWidth&&strength<1){
  c.save();c.beginPath();c.rect(775,302,126,545);c.clip();c.globalAlpha=1-strength;c.drawImage(referenceFloor,0,0,REF_WIDTH,REF_HEIGHT);c.restore();
 }
 const level=Math.max(0,Math.min(100,Math.floor(game.elapsed/durationForMap(game.map)*100)));
 if(!village&&level!==referenceSnowStep){
  if(referenceSnow.width!==REF_WIDTH){referenceSnow.width=REF_WIDTH;referenceSnow.height=310;}
  if(referenceSideSnow.width!==REF_WIDTH){referenceSideSnow.width=REF_WIDTH;referenceSideSnow.height=REF_HEIGHT;}
  const sc=referenceSnow.getContext('2d');sc.clearRect(0,0,REF_WIDTH,310);
  drawVillageAccumulation(sc,level/100,REF_WIDTH,310,REFERENCE_SNOW_FINAL_SURFACE,true);
  const side=referenceSideSnow.getContext('2d');side.clearRect(0,0,REF_WIDTH,REF_HEIGHT);
  drawReferenceSideSnow(side,level/100,REF_WIDTH,REF_HEIGHT);referenceSnowStep=level;
 }
 if(!village){
  c.save();c.globalAlpha=1;c.drawImage(referenceSnow,0,0);c.drawImage(referenceSideSnow,0,0);c.restore();
  drawShootingStar(c,anim,REF_WIDTH,reduced.matches);
 }else if(game.map==='beach'){
  if(!cachedWorld)drawResort(c,VILLAGE_ART_RECTS.beach,villageArenas.beach,game.elapsed/durationForMap('beach'),resortAge,game.elapsed+Math.max(0,resortAge),reduced.matches);
 }else if(isNewArena(game.map)){
  if(!cachedWorld)paintWorld(c,game.map,game,finaleAge(),reduced.matches,renderBudget.low);
 }else{
  // All three originals already contain the complete castles and divider.
  if(game.map==='candy'){
   drawCandyForest(c,candyForestImage);
   if(candySugarStep!==level){
    if(candySugarLayer.width!==REF_WIDTH){candySugarLayer.width=REF_WIDTH;candySugarLayer.height=REF_HEIGHT;}
    const sugar=candySugarLayer.getContext('2d');
    sugar.clearRect(0,0,REF_WIDTH,REF_HEIGHT);
    drawCandySugarAccumulation(sugar,level/100);candySugarStep=level;
   }
   c.drawImage(candySugarLayer,0,0);
   drawCandyBalloons(c,anim,reduced.matches,renderBudget.low);
   drawCandyLaunch(c,game.elapsed,game.flight);
  }
  else {
   const key=density+':'+game.map+':'+level+':'+renderBudget.low+':'+reduced.matches;
   // Hundreds of background petals/wave highlights need not be rasterized
   // each actor frame. The transparent overlay retains the same artwork.
   if(themedKey!==key){
    const ratio=Math.min(density,renderBudget.low?.65:1),w=Math.round(REF_WIDTH*ratio),h=Math.round(310*ratio);
    if(themedLayer.width!==w||themedLayer.height!==h){themedLayer.width=w;themedLayer.height=h;}
    const tc=themedLayer.getContext('2d');tc.setTransform(1,0,0,1,0,0);tc.clearRect(0,0,w,h);
    tc.setTransform(w/REF_WIDTH,0,0,h/310,0,0);
    drawThemedAccumulation(tc,game.map,level/100,anim,reduced.matches);
    themedKey=key;themedAt=anim;
   }
   c.drawImage(themedLayer,0,0,REF_WIDTH,310);
   drawVillageDrift(c,game.map,anim,reduced.matches||renderBudget.low);
  }
 }
 const low=renderBudget.low;
 c=fieldContext;
 const allShocked=stormPhase(1,resortAge).shock;
 const actors=game.players.filter(p=>p.hp>0||(allShocked&&p.active)).sort((a,b)=>playerPosition(a).y-playerPosition(b).y);
 const visibleWater=game.water; // Engine only records legal cells; avoid rebuilding the map every frame.
 const priority=!!game.monster;
 // Decorative suppliers, terrain and carriers are behind all match objects.
 if(game.monster&&!['sky','volcano','desert'].includes(game.map)){
  const row=game.monster.row??game.monsterRow??9;
  if(hasCenterSupplier(game.map)){
   const combatRects=[];
   for(const w of visibleWater.values()){
    const q=referenceCorners(w.x,w.y,game.map);
    combatRects.push({kind:'water',corners:q,left:Math.min(...q.map(p=>p.x)),right:Math.max(...q.map(p=>p.x)),top:Math.min(...q.map(p=>p.y)),bottom:Math.max(...q.map(p=>p.y))});
   }
   if(game.map!=='beach')for(const p of actors){
    const pos=playerPosition(p),q=referencePoint(pos.x+.5,pos.y+.75);
    const h=guardianHeight(game.teamSize,q);
    combatRects.push({left:q.x-h*.75-10,right:q.x+h*.75+10,top:q.y-h-48,bottom:q.y+14});
   }
   if(game.map!=='beach')for(const shot of game.shots){
    const pos=displayedShot(shot),q=referencePoint(pos.x,pos.y),y=q.y-pos.arc*44-18*q.scale;
    combatRects.push({left:q.x-28,right:q.x+28,top:y-28,bottom:y+28});
   }
   const ratio=Math.min(density,low?.62:.92),width=Math.round(REF_WIDTH*ratio),height=Math.round(REF_HEIGHT*ratio);
   if(centerEventLayer.width!==width||centerEventLayer.height!==height){centerEventLayer.width=width;centerEventLayer.height=height;}
   drawCenterEvent(c,{layer:centerEventLayer,map:game.map,monster:game.monster,elapsed:game.elapsed,row,project:referencePoint,
    images:worldCrew(game.map),art:villageArenas[game.map],rect:VILLAGE_ART_RECTS[game.map],reduced:reduced.matches,combatRects});
  }else if(village)drawVillageMonster(c,referencePoint(11.5,row+.5),game.map,game.elapsed-game.monster.start,reduced.matches||low);
  else drawReferenceMonster(c,{monster:game.monster,elapsed:game.elapsed,atlas:winterMonsters,extraAtlas:extraMonsters,crater:referenceCrater,totals:game.totals(),row,reduced:reduced.matches||low});
 }
 const surface=surfaceNeeded(game.castleShots,game.events);
 if(overlayNeeded(visibleWater,surface,game.events)){
  const ratio=Math.min(density,low?.65:1);
  if(effectLow!==low||referenceEffectLayer.width!==Math.round(REF_WIDTH*ratio)||referenceEffectLayer.height!==Math.round(REF_HEIGHT*ratio)){
   referenceEffectLayer.width=Math.round(REF_WIDTH*ratio);
   referenceEffectLayer.height=Math.round(REF_HEIGHT*ratio);
   effectLow=low;effectFrameTime=-1;
  }
  const waterKey=impactKey(game.events)+'|'+[...visibleWater].map(([k,w])=>k+':'+Number(!!w.electric)).join(';');
  if(effectFrameTime<0||anim<effectFrameTime||anim-effectFrameTime>=1/(low?15:24)||effectState!==game.state||effectMap!==game.map||effectPriority!==priority||effectWaterKey!==waterKey){
   effectWaterKey=waterKey;
   effectFrameTime=anim;effectState=game.state;effectMap=game.map;effectPriority=priority;
   referenceEffectCtx.setTransform(1,0,0,1,0,0);
   referenceEffectCtx.clearRect(0,0,referenceEffectLayer.width,referenceEffectLayer.height);
   referenceEffectCtx.setTransform(referenceEffectLayer.width/REF_WIDTH,0,0,referenceEffectLayer.height/REF_HEIGHT,0,0);
   c=referenceEffectCtx;
   drawReferenceWater(c,visibleWater,anim,reduced.matches,low,game.map,priority);
   if(surface){
    c=surfaceCtx;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,WIDTH*T,HEIGHT*T);
    drawCastleWarnings(c,game.castleShots,T,(x,y)=>game.isWall(x,y));effects(true);
    c=referenceEffectCtx;projectReferenceSurface(c,surfaceLayer,T,low?24:12,game.map);
   }
   drawVillageImpacts(referenceEffectCtx,game.events,game.elapsed,game.map,(x,y)=>game.isWall(x,y),low);
  }
  c=fieldContext;c.drawImage(referenceEffectLayer,0,0,REF_WIDTH,REF_HEIGHT);
 }else effectFrameTime=-1;
 referenceObjects();
 const scanner=localPlayer();
 if(scanner?.scanUntil>game.elapsed){
  c.save();c.strokeStyle='#fff08b';c.lineWidth=3;
  for(const s of [...game.supplies,...game.items])if(s.team===scanner.team){
   const q=referencePoint(s.x+.5,s.y+.5);c.beginPath();c.ellipse(q.x,q.y+8,25*q.scale,9*q.scale,0,0,Math.PI*2);c.stroke();
  }c.restore();
 }
 for(const e of game.events)if(e.type==='ability'&&game.elapsed-e.at>=0&&game.elapsed-e.at<.7){
  const q=referencePoint(e.x+.5,e.y+.75),f=(game.elapsed-e.at)/.7;
  c.save();c.globalAlpha=1-f;c.strokeStyle='#ffe883';c.lineWidth=4;
  c.beginPath();c.ellipse(q.x,q.y,14+f*38,5+f*12,0,0,Math.PI*2);c.stroke();c.restore();
 }
 if(!village)castleEquipment(referencePoint,.95);
 drawCastleProjectiles(c,game.castleShots,game.elapsed,castleProjectPoint);
 drawItemCannonProjectiles(c,game.events,game.elapsed,castleProjectPoint);
 drawImpactFeedback(c,game.events,game.elapsed,referencePoint,reduced.matches);
 if(resortAge>=0)discharge(c,VILLAGE_ART_RECTS.beach,resortAge,reduced.matches);
 actors.forEach(p=>referencePlayer(p,dt,resortAge));
 if(chargeInput.current&&game.state==='running'){
  const target=targetForPower(aimTargets(chargeInput.current.id),chargeAmount());
  if(target){const q=referencePoint(target.x+.5,target.y+.5);drawLanding(c,q.x,q.y);}
 }
 if(game.flight&&supplyCarrierForMap(game.map)!=='candy-forest'){
  const f=Math.min(1,Math.max(0,(game.elapsed-game.flight.start)/SANTA_DURATION)),p=flightPoint(game.flight,f),q=referencePoint(p.x,p.y);
  const kind=supplyCarrierForMap(game.map);
  if(kind==='santa'){c.save();c.translate(q.x,q.y-p.z*80);c.scale(game.flight.direction*q.scale*SANTA_ART_SCALE,q.scale*SANTA_ART_SCALE);drawSantaSleigh(c,reduced.matches?0:game.elapsed*9);c.restore();}
  else drawCarrier(c,supplyCarriers,kind,{x:q.x,y:q.y-p.z*80,scale:q.scale,direction:game.flight.direction,progress:f,time:game.elapsed,reduced:reduced.matches});
 }
 if(game.map==='blossom')drawVillageDrift(c,game.map,anim,reduced.matches||low,'foreground');
 if(!village){c.save();c.scale(REF_WIDTH/1200,REF_HEIGHT/1112);drawSceneSnowfall(c,anim,reduced.matches,1200,1112,'sky',low);c.translate(0,-440);drawSceneSnowfall(c,anim,reduced.matches,1200,1112,'field',low);c.restore();}
 if(showMovement)drawMovementOverlay(c,game.map,arenaPoint);
 if(game.map==='volcano'&&game.state==='ended'&&game.elapsed>=60)
  paintInferno(c,Math.max(0,finaleAge()),reduced.matches);
}

let rasterMap=null;
function recycleArenaRasters(map){
 const dropped=pruneArenaRasters(map,{snow:referenceSnow,sideSnow:referenceSideSnow,sugar:candySugarLayer,themed:themedLayer});
 if(dropped.snow)referenceSnowStep=-1;
 if(dropped.sugar)candySugarStep=-1;
 if(dropped.themed)themedKey='';
 releaseRaster(centerEventLayer);releaseRaster(referenceEffectLayer);effectFrameTime=-1;
 rasterMap=map;
}
function render(dt){
 if(rasterMap!==game.map)recycleArenaRasters(game.map);
 if(game.map==='glacier'&&referenceArena.complete&&referenceArena.naturalWidth){renderReference(dt);return;}
 if(isVillageMap(game.map)&&villageArenas[game.map].complete&&villageArenas[game.map].naturalWidth){renderReference(dt);return;}
 mobileBackdrop.invalidate();
 const w=WIDTH*T,h=HEIGHT*T;
 if(game.map==='glacier'){
  // Render floor-level effects together, then project them as one surface.
  c=surfaceCtx;c.clearRect(0,0,w,h);c.drawImage(groundLayer,0,0);water();objects();effects();
  c=fieldContext;drawProjectedSurface(c,surfaceLayer,w,h);
  drawGlacierFrame(c,w,h,T);
  const sceneryLayers=[
   ...[0,1].map(team=>({depth:castleArea(team).y+castleArea(team).h, x:(castleArea(team).x+1)*T,draw:()=>winterCastle(team)})),
   ...OBSTACLES.map(o=>({depth:o.y+o.h,x:(o.x+o.w/2)*T,draw:()=>drawObstacle(c,o,T)})),
   ...Array.from({length:HEIGHT},(_,row)=>({depth:row+1,x:11.5*T,draw:()=>drawGlacierRow(c,row,game.state==='ended'?durationForMap(game.map):game.elapsed,T,reduced.matches)}))
  ];
  sceneryLayers.sort((a,b)=>a.depth-b.depth).forEach(layer=>withProjectedAnchor(c,layer.x,layer.depth*T,w,h,layer.draw));
  // The monster is an independent visual effect, in front of the wall and behind players.
  if(game.monster){
   const p=projectPoint(11.5*T,9*T,w,h);c.save();c.globalAlpha=.3;
   ellipse(c,p.x,p.y+75,100,28,'#204e7a');c.restore();drawMonster();
  }
  const players=game.players.filter(p=>p.hp>0).map(p=>{const pos=playerPosition(p);return {depth:pos.y+.68,x:(pos.x+.5)*T,draw:()=>guardian(p,dt)};});
  players.sort((a,b)=>a.depth-b.depth).forEach(layer=>withProjectedAnchor(c,layer.x,layer.depth*T,w,h,layer.draw));
 }else{
  c.drawImage(groundLayer,0,0);
  for(const team of [0,1])drawCastle3D(c,castleArea(team),team,T,0,0);
  water();objects();drawCastleWarnings(c,game.castleShots,T,(x,y)=>game.isWall(x,y));
 const layers=[...mapLayers(),...game.players.filter(p=>p.hp>0).map(p=>({depth:playerPosition(p).y+.68,draw:()=>guardian(p,dt)}))];
  layers.sort((a,b)=>a.depth-b.depth).forEach(layer=>layer.draw());effects();
 }
 if(game.map!=='glacier'){
  const project=(x,y)=>({x:x*T,y:y*T});
  castleEquipment(project,.75);drawCastleProjectiles(c,game.castleShots,game.elapsed,project);drawItemCannonProjectiles(c,game.events,game.elapsed,project);
 }else{
  const project=(x,y)=>projectPoint(x*T,y*T,w,h);
  castleEquipment(project,scaleY||1);drawCastleProjectiles(c,game.castleShots,game.elapsed,project);drawItemCannonProjectiles(c,game.events,game.elapsed,project);
 }
 aimPreview();
 if(supplyCarrierForMap(game.map)==='santa')drawArenaSanta(c,game.flight,game.elapsed,w,h,reduced.matches);
 else if(game.flight&&supplyCarrierForMap(game.map)!=='candy-forest'){
  const f=Math.max(0,Math.min(1,(game.elapsed-game.flight.start)/SANTA_DURATION)),p=flightPoint(game.flight,f);
  drawCarrier(c,supplyCarriers,supplyCarrierForMap(game.map),{x:p.x*T,y:(p.y-p.z)*T,scale:.75,direction:game.flight.direction,progress:f,time:game.elapsed,reduced:reduced.matches});
 }
 if(!isVillageMap(game.map)){c.save();c.translate(0,-440);drawSceneSnowfall(c,anim,reduced.matches,1152,1112,'field');c.restore();}
 if(showMovement)drawMovementOverlay(c,game.map,fallbackMovementPoint);
}
function scenery(){
 loadArt(winterVillage,'winter-village-v049.webp');
 loadArt(villageImage,villageImage.dataset.src);
 loadArt(skyImage,'winter-sky.svg?v=039');
 const canvas=sky.canvas;
 sky.setTransform(1,0,0,1,0,0);sky.clearRect(0,0,canvas.width,canvas.height);
 sky.setTransform(canvas.width/sceneUnits,0,0,canvas.height/440,0,0);
 const level=Math.floor(game.elapsed/durationForMap(game.map)*100);
 if(level!==snowStep){snowCtx.clearRect(0,0,1200,440);drawVillageAccumulation(snowCtx,level/100,1200,440,175);snowStep=level;}
 // Draw the two-house village once. Snowfall alone repeats across wide screens.
 const origin=(sceneUnits-1200)/2,first=Math.floor(-origin/1200),last=Math.ceil((sceneUnits-origin)/1200);
 if(game.map==='glacier'&&winterVillage.complete&&winterVillage.naturalWidth){
  sky.drawImage(winterVillage,0,0,winterVillage.naturalWidth,winterVillage.naturalHeight,0,0,sceneUnits,440);
 }else drawVillageBackdrop(sky,villageImage,sceneUnits,anim,reduced.matches,villageLayout);
 if(game.map==='glacier')drawShootingStar(sky,anim,sceneUnits,reduced.matches);
 // Snow advances over the village from the foreground to the mountain foot.
 sky.drawImage(snowLayer,0,0,sceneUnits,440);
 const ornamentWidth=Math.min(sceneUnits,1200);
 if(skyImage.complete&&skyImage.naturalWidth)sky.drawImage(skyImage,(sceneUnits-ornamentWidth)/2,0,ornamentWidth,ornamentWidth/10);
 sceneSnowCtx.clearRect(0,0,1200,440);drawSceneSnowfall(sceneSnowCtx,anim,reduced.matches,1200,1112,'sky');
 for(let i=first;i<last;i++){
  sky.save();sky.translate(origin+i*1200,0);
  if(Math.abs(i)%2){sky.translate(1200,0);sky.scale(-1,1);}
  sky.drawImage(sceneSnowLayer,0,0);sky.restore();
 }
}
const roster=[];
for(const [id,[name,english]] of GUARDIANS.entries()){
 const button=document.createElement('button');button.className='member'+(id>=6?' green':'');button.type='button';
 const portrait=document.createElement('canvas');portrait.className='portrait character-portrait';portrait.width=96;portrait.height=96;
 const data=document.createElement('span');data.className='member-data';
 const title=document.createElement('b');title.textContent=name+' · '+english;
 const value=document.createElement('small');const bar=document.createElement('span');bar.className='health';const fill=document.createElement('i');bar.append(fill);
 data.append(title,value,bar);button.append(portrait,data);$(id<6?'blueRoster':'greenRoster').append(button);
 if(id<6&&!online)button.addEventListener('click',()=>{cancelCharge();game.select(id);});else button.disabled=true;
 roster.push({button,value,fill,title,portrait});
}
let endAt=null;
function finaleAge(){
 return game.state==='ended'&&endAt!==null?(performance.now()-endAt)/1000:-1;
}
function updateUI(){
 if(!['running','countdown'].includes(game.state)||game.spectating)clearSurface();
 if(game.state!=='running'&&chargeInput.current)cancelCharge();
 // HUD displays the latest host-confirmed time, not the delayed art timeline.
 const hudElapsed=online?.confirmedElapsed??game.elapsed;
 const seconds=Math.ceil(Math.max(0,durationForMap(game.map)-hudElapsed));
 $('timer').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 const pct=Math.floor(accumulationProgress(game.map,hudElapsed,game.duration)*100);
 $('snowPercent').textContent=pct+'%';$('snowBar').style.width=pct+'%';$('hudSnow').textContent=pct+'%';
 const hold=game.state==='ended'?finaleDuration(game.map,game.elapsed,game.duration,reduced.matches):0;
 if(hold>0&&finaleAge()<hold){
  $('overlay').hidden=true;
  return;
 }
 soloView?.sync();
 document.body.classList.toggle('match-playing',['countdown','running','paused'].includes(game.state));
 const [a,b]=game.totals();$('blueTotal').textContent=Math.ceil(a);$('greenTotal').textContent=Math.ceil(b);
 $('status').textContent=({ready:'대기 중',countdown:'경기 시작 준비',running:'경기 중',paused:'일시 정지',ended:'경기 종료'})[game.state];
 $('pause').disabled=!['running','paused'].includes(game.state);$('pause').textContent=game.state==='paused'?'▶ 계속하기':'Ⅱ 일시 정지';
 document.body.classList.toggle('spectator-mode',!!game.spectating);
 const chosen=game.players[game.selected];$('selectedInfo').textContent='선택 · '+chosen.name+(chosen.ammo?' · 물풍선 보유':'')+(chosen.charged?' · 번개 발사 가능 ⚡':chosen.ammo?'':' · 발사체 없음');
 const health=selectedHealthState(chosen,game.state,previousHealth);previousHealth=health;
 $('myHpName').textContent=chosen.name;
 $('myHpValue').textContent=health.display+' / '+MAX_HP;
 $('myHpTrack').setAttribute('aria-valuenow',String(health.display));
 $('myHpFill').style.width=health.percent+'%';
 $('myHpPanel').classList.toggle('critical',health.critical);
 $('myHpWarning').hidden=!health.critical;
 $('arenaField').classList.toggle('hp-critical',health.critical);
 if(health.trigger)$('arenaField').classList.toggle('hp-shake',true);
 if(!health.critical||game.state!=='running')$('arenaField').classList.toggle('hp-shake',false);
 const buffs=[];
 if(chosen.speedUntil>game.elapsed)buffs.push('속도 +30%');
 if(chosen.fistUntil>game.elapsed)buffs.push(Math.min(7,3+chosen.fistStacks)+'×'+(Math.min(7,3+chosen.fistStacks)+1));
 if(chosen.doubleUntil>game.elapsed)buffs.push('3회 발차기');
 if(chosen.reverseUntil>game.elapsed)buffs.push('방향 반전');
 if(chosen.slowUntil>game.elapsed)buffs.push('속도 -40%');
 if(buffs.length)$('selectedInfo').textContent+=' · '+buffs.join(' / ');
 if(game.spectating){$('selectedInfo').textContent='관전 중';$('arenaField').classList.remove('hp-critical','hp-shake');}
 const canChoose=['ready','ended'].includes(game.state);
 $('chooseCharacter').hidden=!!online||!canChoose;
 $('chooseCharacter').textContent='캐릭터 · '+game.players[0].name;
 characterPicker?.setSelected(game.players[0].character);
 document.body.classList.toggle('reference-glacier',game.map==='glacier'||isVillageMap(game.map));
 $('monsterPosition').disabled=!canChoose||['desert','sky','volcano'].includes(game.map)||!(game.map==='glacier'||isVillageMap(game.map));$('monsterPosition').value=String(game.monsterRow);
 $('weatherTitle').textContent=game.map==='sky'?'신전의 빛':game.map==='volcano'?'화염 누적':game.map==='space'?'행성 팽창':game.map==='aqua'?'빛의 세기':game.map==='desert'?'피라미드 모래 누적':'마을 적설';
 $('hudWeatherLabel').textContent=game.map==='sky'?'신전의 빛':game.map==='volcano'?'화염 누적':game.map==='space'?'행성 팽창':game.map==='aqua'?'빛의 세기':game.map==='desert'?'피라미드 모래 누적':game.map==='candy'?'사탕가루 적설':game.map==='glacier'?'적설':'경기 진행';

 $('arenaMap').disabled=!canChoose;$('arenaMap').value=game.map;
 mapPointer.sync();monsterPointer.sync();
 for(const button of sizeButtons){
  button.disabled=!canChoose;button.setAttribute('aria-pressed',String(Number(button.dataset.teamSize)===game.teamSize));
 }
 $('sizeStatus').textContent='현재 '+game.teamSize+' vs '+game.teamSize+(canChoose?' · 시작 전에 선택하세요':' · 경기 중에는 변경할 수 없습니다');
 for(const team of [0,1]){
  const count=game.supplies.filter(s=>s.team===team).length;
  const seconds=Math.max(0,Math.ceil(game.nextSupply[team]-game.elapsed));
  $(team?'greenSupply':'blueSupply').textContent=(team?'그린 성 ←':'블루 성 →')+' · 물풍선 '+count+'개 · '+(count>=8*game.teamSize?'오래된 물풍선 교체':seconds+'초 후 보급');
 }
 for(const p of game.players){
  const r=roster[p.id];r.title.textContent=p.name+' · '+p.english;
  drawPortrait(r.portrait,p.character);
  r.button.hidden=!p.active;r.value.textContent=Math.ceil(p.hp)+' / '+MAX_HP+(p.ammo?' ●':'')+(p.charged?' ⚡':'');r.fill.style.width=p.hp/MAX_HP*100+'%';
  r.button.classList.toggle('selected',p.id===game.selected);r.button.classList.toggle('dead',p.hp<=0);
  if(p.id<6)r.button.disabled=!!online||p.hp<=0;
 }
 if(previousState!==game.state){
  previousState=game.state;
  $('overlay').dataset.state=game.state;
  $('overlay').hidden=['running','countdown'].includes(game.state);
  if(game.state==='ready'){$('overlayTitle').textContent='경기 준비';$('overlayText').textContent='블루 팀의 십이지 캐릭터를 선택하고 물폭탄 경기를 시작하세요.';$('start').textContent='경기 시작';}
  if(game.state==='paused'){$('overlayTitle').textContent='일시 정지';$('overlayText').textContent='준비되면 경기를 계속하세요.';$('start').textContent='계속하기';}
  if(game.state==='ended'){
   document.body.classList.remove('arena-finale');
   resultsUI.show(game,online?.matchId??historyMatchId);
   $('overlayTitle').textContent=game.winner===null?'무승부':game.winner===0?'블루 팀 승리':'그린 팀 승리';
   $('overlayText').textContent=game.reason==='snowfall'?'경기 시간이 종료되었습니다.':'상대 팀의 모든 수호자가 쓰러졌습니다.';
   $('start').textContent='다시 경기';
  }
 }
}
const characterPicker=online?null:createCharacterPicker($('localCharacters'),character=>{
 if(!online&&game.setCharacter(character)){resetPresentation();updateUI();$('characterDialog').close();}
});
$('chooseCharacter').onclick=()=>{if(!online&&['ready','ended'].includes(game.state))$('characterDialog').showModal();};
$('characterClose').onclick=()=>$('characterDialog').close();
function resetPresentation(){
 endAt=null;document.body.classList.remove('arena-finale');resultsUI.dismiss();
 countdownCues.stop();lastShockSpeech=-10;shockedId=null;globalThis.speechSynthesis?.cancel();
 clearSurface();cancelCharge();keys.clear();touch.clear();touchDirections.clear();
 gaitPresenter.clear();gaitPositions=new Map();hitFeedback.update([],0,false);previousHealth=null;
 mobileBackdrop.invalidate();recycleArenaRasters(null);game.renderPositions=null;game.renderSnapshotTime=null;game.localAuthoritative=null;
}
function reset(){resetPresentation();villageLayout=createVillageLayout();game.reset();music.sync('ready',0,[]);updateUI();}
function start(){
 if(online)return;
 if(game.state==='ready'&&!soloView.prepareStart())return;
 if(sound)music.unlock();
 if(game.state==='ended')reset();
 if(game.state==='ready'){historyMatchId=globalThis.crypto?.randomUUID?.()??String(Date.now())+Math.random();game.startCountdown();}
 else if(game.state==='paused')game.pause();
 music.sync(game.state,game.elapsed,game.events);updateUI();
}
$('arenaMap').addEventListener('change',()=>{
 if(!game.setMap($('arenaMap').value))return;
 resetPresentation();music.setMap(game.map);warmMap(game.map);
 gardenRows=null;mapRowsMap=game.map;
 c=groundLayer.getContext('2d');ground(game.map);c=fieldContext;updateUI();
});
$('monsterPosition').addEventListener('change',()=>{game.setMonsterRow(Number($('monsterPosition').value));updateUI();});
for(const button of sizeButtons)button.addEventListener('click',()=>{
 if(game.setTeamSize(Number(button.dataset.teamSize))){resetPresentation();updateUI();}
});
$('field').addEventListener('animationend',e=>{if(e.animationName==='low-hp-shake')$('arenaField').classList.toggle('hp-shake',false);});
$('start').onclick=start;$('reset').onclick=reset;$('pause').onclick=()=>{cancelCharge();game.pause();keys.clear();touch.clear();updateUI();};
$('sound').onclick=()=>{
 sound=!sound;if(!sound)countdownCues.stop();resultsUI.syncSound();music.setEnabled(sound);if(sound)music.unlock();else globalThis.speechSynthesis?.cancel();music.sync(game.state,game.elapsed,game.events);
 $('sound').textContent=sound?'♪ 사운드 끄기':'♪ 사운드 켜기';$('sound').setAttribute('aria-pressed',String(sound));
};
function enableMusic(){
 sound=true;music.setEnabled(true);
 if(music.musicVolume===0){music.setVolumes(.65,music.effectsVolume);$('musicVolume').value=65;$('musicLevel').textContent='65%';}
 music.unlock();music.sync(game.state,game.elapsed,game.events);
 $('sound').textContent='♪ 사운드 끄기';$('sound').setAttribute('aria-pressed','true');updateAudioStatus();
}
function updateAudioStatus(){
 $('audioStatus').textContent=music.status;
 $('musicUnlock').hidden=!(game.state==='running'&&music.needsGesture);
 online?.updateAudioStatus?.();
}
$('musicUnlock').onclick=enableMusic;
$('musicPrepare').onclick=enableMusic;
function updateVolumes(){
 const m=Number($('musicVolume').value),e=Number($('effectsVolume').value);
 music.setVolumes(m/100,e/100);resultsUI.syncSound();$('musicLevel').textContent=m+'%';$('effectsLevel').textContent=e+'%';updateAudioStatus();
}
$('musicVolume').value=Math.round(music.musicVolume*100);$('effectsVolume').value=Math.round(music.effectsVolume*100);
$('musicVolume').addEventListener('input',updateVolumes);$('effectsVolume').addEventListener('input',updateVolumes);updateVolumes();
$('sound').textContent=sound?'♪ 사운드 끄기':'♪ 사운드 켜기';$('sound').setAttribute('aria-pressed',String(sound));
const dirs={ArrowUp:0,ArrowRight:1,ArrowDown:2,ArrowLeft:3};
function currentDirection(){let dir;for(const k of keys)if(k in dirs)dir=dirs[k];if(dir===undefined)for(const d of touch)dir=d;return dir;}
$('aiDifficulty').onchange=()=>{if(!game.setDifficulty($('aiDifficulty').value))$('aiDifficulty').value=game.difficulty;};
function sendDirection(){if(online&&game.state==='running')online.input(currentDirection());}
function beginCharge(owner){return chargeInput.begin(owner);}
function cancelCharge(){chargeInput.cancel();mobileKick?.clear();}
function releaseCharge(owner){return chargeInput.release(owner,owner==='surface'||owner.startsWith('button:'));}
function useSelectedAbility(){
 if(game.spectating||game.state!=='running')return;
 const p=localPlayer();
 if(!abilityReady(p,game.elapsed))return;
 if(online)online.ability();else game.useAbility(p.id);
}
$('abilityButton').onclick=useSelectedAbility;
window.addEventListener('keydown',e=>{
 if(e.target instanceof HTMLElement&&['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
 if(e.code==='KeyE'&&!e.repeat&&game.state==='running'){e.preventDefault();useSelectedAbility();}
 if(e.code in dirs&&game.state==='running'){e.preventDefault();if(!keys.has(e.code))qa?.input('keyboardMove');keys.add(e.code);sendDirection();}
 if(e.code==='Space'&&game.state==='running'){e.preventDefault();if(!e.repeat)beginCharge('keyboard');}
 if(!online&&!e.repeat&&/^Digit[1-6]$/.test(e.code)){cancelCharge();game.select(Number(e.code.slice(-1))-1);}
 if(!online&&!e.repeat&&e.code==='KeyP'&&['running','paused'].includes(game.state)){cancelCharge();game.pause();keys.clear();updateUI();}
});
window.addEventListener('keyup',e=>{keys.delete(e.code);sendDirection();if(e.code==='Space'&&chargeInput.current?.owner==='keyboard'){e.preventDefault();releaseCharge('keyboard');}});
window.addEventListener('blur',()=>{cancelCharge();joystickPointer=null;stick.style.transform='translate(0px,0px)';keys.clear();touchDirections.clear();touch.clear();sendDirection();if(!online&&game.state==='running'){game.pause();updateUI();}});
const touchDirections=createTouchDirections(dir=>{touch.clear();if(dir!==undefined)touch.add(dir);sendDirection();});
const joystick=$('mobileJoystick'),stick=$('joystickStick');let joystickPointer=null;
// One movement owner. Re-anchor at each accepted drag, so reversing never
// requires travelling back to the initial contact point.
let lastJoystickEvent=null,padRect=null,dragX=0,dragY=0,dragDir,dragRadius=0;
function applyDirection(id,v){
 stick.style.transform='translate('+v.x+'px,'+v.y+'px)';
 if(v.direction===dragDir)return;
 dragDir=v.direction;
 if(dragDir===undefined)touchDirections.up(id);else{qa?.input('touchMove');touchDirections.down(id,dragDir);}
}
function startMove(e,onPad){
 if(joystickPointer!==null||game.spectating||!['running','countdown'].includes(game.state))return;
 e.preventDefault();
 const rect=joystick.getBoundingClientRect();
 padRect=onPad?rect:null;
 joystickPointer=e.pointerId;dragX=e.clientX;dragY=e.clientY;dragDir=undefined;
 dragRadius=rect.width*.36||26;
 const surface=onPad?joystick:e.target;
 try{surface.setPointerCapture?.(e.pointerId);}catch{}
 if(onPad)applyDirection(e.pointerId,joystickVector(dragX-rect.left-rect.width/2,dragY-rect.top-rect.height/2,dragRadius,dragDir));
}
function updateJoystick(e){
 if(e.pointerId!==joystickPointer)return;
 // A pad event bubbles to document. Process it once, including the frame
 // that hands ownership from the absolute pad to relative dragging.
 if(lastJoystickEvent===e)return;
 lastJoystickEvent=e;
 e.preventDefault();
 // Coalesced samples can contain a reversal even when the final point
 // is almost identical to the original anchor. Publish only the last turn.
 const samples=e.getCoalescedEvents?.();
 let latest,axis=dragDir;
 function read(point){
  if(point.pointerId!==joystickPointer)return;
  const {clientX:x,clientY:y}=point;
  if(padRect){
   const px=x-padRect.left-padRect.width/2,py=y-padRect.top-padRect.height/2;
   latest=joystickVector(px,py,dragRadius,axis);
   if(Math.hypot(px,py)>padRect.width/2){padRect=null;dragX=x;dragY=y;}
  }else{
   const dx=x-dragX,dy=y-dragY,d=Math.hypot(dx,dy);
   if(d<5)return;
   dragX=x;dragY=y;
   latest=joystickVector(dx/d*dragRadius,dy/d*dragRadius,dragRadius,axis);
  }
  axis=latest.direction;
 }
 if(samples?.length)for(const point of samples)read(point);
 if(!latest||samples?.at(-1)?.clientX!==e.clientX||samples?.at(-1)?.clientY!==e.clientY)read(e);
 if(latest)applyDirection(e.pointerId,latest);
}
function releaseJoystick(e){
 if(e.pointerId!==joystickPointer)return;
 qa?.input('touchEnd');touchDirections.up(e.pointerId);joystickPointer=null;dragDir=undefined;lastJoystickEvent=null;padRect=null;
 stick.style.transform='translate(0px,0px)';
}
joystick.onpointerdown=e=>startMove(e,true);
joystick.onpointermove=updateJoystick;
joystick.onpointerup=joystick.onpointercancel=joystick.onlostpointercapture=releaseJoystick;
$('landscapeButton').onclick=()=>tryLandscape(document,screen.orientation);
mobileKick=createTouchKick({
 canStart:()=>game.state==='running'&&!game.spectating&&!chargeInput.current,
 begin:()=>beginCharge('surface'),
 release:()=>releaseCharge('surface'),cancel:()=>chargeInput.cancel('surface')
});
// Decide the role on pointerdown only. Never transfer ownership at mid-screen.
document.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'||e.pointerId===joystickPointer||game.spectating)return;
 if(e.target.closest?.('#mobileJoystick,button,input,select,textarea,a,dialog,.online-panel,.landscape-prompt,.roster-panel,summary,details,[contenteditable]'))return;
 if(e.clientX<window.innerWidth/2){startMove(e,false);return;}
 if(mobileKick.down(e)){
  e.preventDefault();
  try{e.target.setPointerCapture?.(e.pointerId);}catch{}
 }
},{passive:false});
document.addEventListener('pointermove',updateJoystick,{passive:false});
document.addEventListener('pointerup',e=>{releaseJoystick(e);mobileKick.up(e);releaseCharge(buttonOwner(e.pointerId));});
for(const type of ['pointercancel','lostpointercapture']){
 document.addEventListener(type,e=>{releaseJoystick(e);mobileKick.cancel(e);chargeInput.cancel(buttonOwner(e.pointerId));});
}
function clearSurface(){
 if(joystickPointer!==null)releaseJoystick({pointerId:joystickPointer});
 mobileKick.clear();
 // A dedicated kick-button charge is independent of mobileKick.
 // Rotation, blur and visibility changes must cancel it too.
 if(chargeInput.current?.owner?.startsWith('button:'))chargeInput.cancel();
}
window.addEventListener('blur',clearSurface);
window.addEventListener('orientationchange',clearSurface);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearSurface();});
const touchThrow=$('touchKick');
const buttonOwner=id=>'button:'+id;
touchThrow.onpointerdown=e=>{
 if(e.pointerType==='touch'&&e.clientX<window.innerWidth/2){startMove(e,false);return;}
 e.preventDefault();
 if(beginCharge(buttonOwner(e.pointerId))){try{touchThrow.setPointerCapture(e.pointerId);}catch{}}
};
touchThrow.onpointerup=e=>{e.preventDefault();releaseCharge(buttonOwner(e.pointerId));};
touchThrow.onpointercancel=touchThrow.onlostpointercapture=e=>chargeInput.cancel(buttonOwner(e.pointerId));
$('rosterToggle').onclick=()=>{const panel=$('rosterPanel');panel.hidden=!panel.hidden;$('rosterToggle').setAttribute('aria-expanded',String(!panel.hidden));};
$('rosterClose').onclick=()=>{$('rosterPanel').hidden=true;$('rosterToggle').setAttribute('aria-expanded','false');};
$('helpOpen').onclick=()=>{cancelCharge();if(!online&&game.state==='running'){game.pause();keys.clear();updateUI();}$('helpDialog').showModal();};
$('helpClose').onclick=()=>$('helpDialog').close();
function resizeField(){
 const rect=field.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
 const {width:w,height:h}=renderDimensions(rect.width,rect.height,dpr,renderBudget.low);
 const sceneCanvas=sky.canvas,sceneRect=sceneCanvas.getBoundingClientRect();
 const sw=Math.max(1,Math.round(sceneRect.width*dpr)),sh=Math.max(1,Math.round(sceneRect.height*dpr));
 if(sceneCanvas.width!==sw||sceneCanvas.height!==sh){sceneCanvas.width=sw;sceneCanvas.height=sh;}
 sceneUnits=sw/sh*440;
 if(field.width!==w||field.height!==h){field.width=w;field.height=h;}
 scaleX=field.width/(WIDTH*T+2*FIELD_PAD_X);scaleY=field.height/(HEIGHT*T+FIELD_PAD_TOP+FIELD_PAD_BOTTOM);
}
if(typeof ResizeObserver!=='undefined')new ResizeObserver(resizeField).observe(field);
window.addEventListener('resize',resizeField);
window.visualViewport?.addEventListener('resize',resizeField);
document.addEventListener('fullscreenchange',resizeField);
resizeField();
function frame(now){
 const dt=last?Math.min(.25,(now-last)/1000):0;last=now;
 // A hidden online tab still receives authoritative state, but does not
 // evaluate visual poses, effects, HUD or input on a throttled animation frame.
 // The host simulation and heartbeat are independent of requestAnimationFrame.
 if(online&&document.hidden){
  online.advance(now,false);
  renderBudget.begin(now,['running','countdown'].includes(game.state),false);
  qa?.sample({map:game.map,mode:'multi',state:game.state,now,elapsed:online.confirmedElapsed,duration:game.duration,visible:false});
  requestAnimationFrame(frame);return;
 }
 // Do not paint the covered arena while the lobby is open.
 if(online?.inLobby&&game.state==='ready'&&previousState==='ready'){
  qa?.sample({map:game.map,mode:'multi',state:game.state,now,elapsed:game.elapsed,duration:game.duration,visible:!document.hidden});
  uiClock+=dt;if(uiClock>=.5){updateAudioStatus();uiClock=0;}
  requestAnimationFrame(frame);return;
 }
 touchProbe?.draw(game,chargeInput.current,touch.size>0);anim+=Math.min(.10,dt);
 const wasCountdown=game.state==='countdown';
 if(online)online.advance(now);
 else if(wasCountdown)game.step(dt);
 const go=game.state==='running'&&(online?.confirmedElapsed??game.elapsed)<.75;
 const countdown=game.state==='countdown'?String(Math.max(1,Math.ceil(game.countdown-1e-8))):go?'START!!!':'';
 const countEl=$('matchCountdown');
 if(game.state==='countdown')$('overlay').hidden=true;
 if(countEl.textContent!==countdown){countEl.textContent=countdown;countEl.classList.toggle('go',go);}
 countEl.hidden=!countdown;
 countdownCues.sync(game.state,game.countdown,game.elapsed,sound,music.effectsVolume);
 music.sync(game.state,game.elapsed,game.events);
 if(game.state==='running'){
  const dir=currentDirection();
  if(online)online.input(dir);else if(!wasCountdown)game.step(dt,{dir});
  const player=localPlayer();
  const hit=!game.spectating&&player?.hp>0&&game.water.get(key(player.x,player.y))?.electric?player.id:null;
  // React to entering electrified water, not repeatedly while standing in it.
  if(hit!==null&&hit!==shockedId)lastShockSpeech=speakShock({synth:globalThis.speechSynthesis,Utterance:globalThis.SpeechSynthesisUtterance,
   enabled:sound&&music.effectsVolume>0,volume:music.effectsVolume,now:game.elapsed,last:lastShockSpeech,active:true});
  shockedId=hit;
  if(!online&&game.players[game.selected].hp<=0){const next=game.players.find(p=>p.team===0&&p.hp>0);if(next){cancelCharge();game.select(next.id);}}
 }
 const abilityPlayer=localPlayer(),abilityButton=$('abilityButton');
 if(abilityPlayer&&abilityButton){
  const a=ABILITIES[abilityPlayer.character],wait=Math.max(0,(abilityPlayer.abilityReadyAt??5)-game.elapsed);
  const label=a.name+' · E'+(wait>0?' ('+Math.ceil(wait)+'초)':'');
  if(abilityButton.textContent!==label)abilityButton.textContent=label;
  abilityButton.title=a.description;abilityButton.disabled=!!game.spectating||game.state!=='running'||!abilityReady(abilityPlayer,game.elapsed);
 }
 hitFeedback.update(game.players,game.elapsed,game.state==='running');
 gaitPositions=gaitPresenter.sample(game.players,playerPosition,game.elapsed,dt,game.map,game.state==='running');
 const artLoading=!worldReady(game.map)||(game.map==='glacier'?!referenceArena.complete:isVillageMap(game.map)&&!villageArenas[game.map].complete);
 $('assetStatus').hidden=!artLoading;
 if(game.state==='ended'&&finaleDuration(game.map,game.elapsed,game.duration,reduced.matches)>0){
  if(endAt===null){endAt=performance.now();document.body.classList.add('arena-finale');}
 }else if(endAt!==null){endAt=null;document.body.classList.remove('arena-finale');}
 const active=['running','countdown'].includes(game.state)||document.body.classList.contains('arena-finale');
 const draw=renderBudget.begin(now,active,!document.hidden,touchDisplay.matches&&game.state==='running');
 if(appliedLow!==renderBudget.low){appliedLow=renderBudget.low;resizeField();}
 powerClock+=dt;
 let paintMs=0;const lowForFrame=renderBudget.low;
 if(draw){
  chargeInput.present();
  if(chargeInput.current||powerClock>=.20){updatePower();powerClock=0;}
  const paintStart=performance.now();
  c=fieldContext;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,field.width,field.height);
  c.setTransform(scaleX,0,0,scaleY,scaleX*FIELD_PAD_X,scaleY*FIELD_PAD_TOP);
  render(dt);
  if(game.map!=='glacier'&&!isVillageMap(game.map))scenery();
  paintMs=performance.now()-paintStart;renderBudget.record(paintMs);
 }
 qa?.sample({map:game.map,mode:online?'multi':'solo',state:game.state,now,elapsed:game.elapsed,duration:game.duration,visible:!document.hidden,drawn:draw,paintMs,low:lowForFrame,network:online?.qaNetwork(now)});
 uiClock+=dt;if(uiClock>=.15){updateUI();updateAudioStatus();uiClock=0;}requestAnimationFrame(frame);
}
document.addEventListener?.('visibilitychange',()=>{if(document.hidden){joystickPointer=null;stick.style.transform='translate(0px,0px)';keys.clear();touchDirections.clear();touch.clear();cancelCharge();sendDirection();}music.sync(game.state,game.elapsed,game.events);});
prepareGuardianRigs(()=>game.state!=='running');
if(!online)warmMap(game.map);
updateUI();requestAnimationFrame(frame);
document.getElementById("bootScreen")?.remove();

