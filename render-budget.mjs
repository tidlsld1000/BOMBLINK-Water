// Preserve the presentation cadence: reduce decorative cost and resolution
// before sacrificing actor frame updates. Restore quality after stable frames.
export function createRenderBudget(){
 let lastPaint=-Infinity,low=false,active=false,slowFrame=0,slowPaint=0,lastRaf=null,nextDraw=-Infinity,stable=0,fastGap=1000/60;
 function degrade(){low=true;stable=0;nextDraw=-Infinity;}
 return {
  get low(){return low;},
  begin(now,playing,visible=true,touchSix=false){
   const gap=lastRaf===null?0:now-lastRaf;lastRaf=now;
   if(playing!==active){active=playing;slowFrame=0;slowPaint=0;stable=0;low=false;nextDraw=-Infinity;fastGap=1000/60;}
   if(!visible){lastPaint=-Infinity;nextDraw=-Infinity;slowFrame=0;slowPaint=0;stable=0;lastRaf=null;fastGap=1000/60;return false;}
   if(playing&&gap>=6&&gap<=20)fastGap=Math.min(fastGap,gap);
   if(playing&&gap>0){
    if(!low){slowFrame=gap>28?slowFrame+1:Math.max(0,slowFrame-1);if(slowFrame>=5)degrade();}
    else if(gap>24)stable=0;
   }
   // A busy 120 Hz touch display can paint every other refresh. Do not
   // halve a 60 or 90 Hz display, skip game steps or throttle the finale.
   if(touchSix&&playing&&low&&gap>0&&gap<10&&now-lastPaint<12)return false;
   const interval=playing?0:1000/12;
   if(now+1<nextDraw)return false;
   lastPaint=now;nextDraw=now+Math.max(0,interval-2);return true;
  },
  record(ms){
   if(!active)return;
   if(low){
    const recoveryCost=Math.min(11,Math.max(8,fastGap*.85));
    stable=ms<recoveryCost?stable+1:0;
    if(stable>=180){low=false;stable=0;slowPaint=0;slowFrame=0;}
   }else{
    const paintCost=Math.min(20,Math.max(10,fastGap*.95));
    slowPaint=ms>paintCost?slowPaint+1:Math.max(0,slowPaint-1);
    if(slowPaint>=3)degrade();
   }
  }
 };
}
export function renderDimensions(cssWidth,cssHeight,dpr,low=false){
 const w=Math.max(1,cssWidth),h=Math.max(1,cssHeight);
 const ratio=Math.min(Math.max(1,dpr||1),low?1:1.5,Math.sqrt((low?650000:1350000)/(w*h)));
 return {width:Math.max(1,Math.floor(w*ratio)),height:Math.max(1,Math.floor(h*ratio))};
}

// Match the raster to the projected area, retaining each layer's original cap.
export function layerSize(width,height,maxWidth,maxHeight){
 return {width:Math.max(1,Math.min(maxWidth,Math.ceil(width))),
         height:Math.max(1,Math.min(maxHeight,Math.ceil(height)))};
}

export function surfaceNeeded(shots,events){
 return shots.some(s=>!s.landed)||events.some(e=>e.type==='cannonHit'||e.type==='item');
}
export function overlayNeeded(water,surface,events){
 return water.size>0||surface||events.some(e=>e.type==='splash'||e.type==='shock');
}

// A second impact on already wet cells may leave the water key unchanged.
export function impactKey(events){
 let key='';
 for(const e of events)if(e.type==='splash'||e.type==='shock')
  key+=e.type+','+e.at+','+e.x+','+e.y+';';
 return key;
}

// A single reusable raster includes the base art, so screen blends, glows
// and masked foregrounds are composited against exactly the same backdrop.
// The caller paints all game objects, impacts and finale effects separately.
export function createCachedBackdrop(createCanvas=()=>document.createElement('canvas')){
 let layer=null,signature=null,lastTime=-Infinity;
 return {
  invalidate(){
   if(signature!==null){signature=null;lastTime=-Infinity;if(layer){layer.width=1;layer.height=1;}}
  },
  paint(target,base,{key,time,hz,width,height,refWidth,refHeight},draw){
   const next=JSON.stringify([key,width,height,refWidth,refHeight,Math.floor(time*hz+1e-8)]);
   const repaint=signature!==next||time<lastTime-1e-8;
   if(repaint){
    layer??=createCanvas();
    if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height;}
    const c=layer.getContext('2d');
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,height);
    c.setTransform(width/refWidth,0,0,height/refHeight,0,0);
    c.drawImage(base,0,0,refWidth,refHeight);
    draw(c);signature=next;
   }
   lastTime=time;
   target.drawImage(layer,0,0,refWidth,refHeight);
   return repaint;
  }
 };
}

// A quantized decoration clock must not mask a supplier arrival, map/state
// change or accessibility preference change during that same render bucket.
export function decorationFrameKey({map,state,time,width,height,hz,low,reduced,monster,assets=[]}){
 return JSON.stringify([map,state,width,height,Math.floor(time*hz+1e-8),!!low,!!reduced,
  monster?[monster.start,monster.kind,monster.row,monster.dropped]:null,...assets]);
}

// Shrinking a canvas drops its backing store without deleting its context.
// Idempotent: avoid resetting a context again on every frame.
export function releaseRaster(canvas){
 if(canvas.width===1&&canvas.height===1)return false;
 canvas.width=1;canvas.height=1;return true;
}
// Only the current reference arena needs its map-specific accumulation art.
// Return invalidations so the caller redraws the layer even at the same level.
export function pruneArenaRasters(map,{snow,sideSnow,sugar,themed}){
 let snowReleased=false;
 if(map!=='glacier'){const front=releaseRaster(snow),side=releaseRaster(sideSnow);snowReleased=front||side;}
 const sugarReleased=map!=='candy'&&releaseRaster(sugar);
 const themedReleased=map!=='blossom'&&releaseRaster(themed);
 return {snow:!!snowReleased,sugar:!!sugarReleased,themed:!!themedReleased};
}
