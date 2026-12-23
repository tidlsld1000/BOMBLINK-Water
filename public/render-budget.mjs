// Dynamically protect the main thread from sustained canvas overload.
// Simulation/network/input continue at their original cadence.
export function createRenderBudget(){
 let low=false,active=false,slowFrame=0,slowPaint=0,lastRaf=null,nextDraw=-Infinity;
 return {
  get low(){return low;},
  begin(now,playing,visible=true){
   const gap=lastRaf===null?0:now-lastRaf;lastRaf=now;
   if(playing!==active){active=playing;slowFrame=0;slowPaint=0;low=false;nextDraw=-Infinity;}
   if(!visible){nextDraw=-Infinity;slowFrame=0;slowPaint=0;return false;}
   if(playing&&!low&&gap>0){
    slowFrame=gap>35?slowFrame+1:Math.max(0,slowFrame-1);
    if(slowFrame>=5){low=true;nextDraw=-Infinity;}
   }
   const interval=playing?(low?1000/30:0):1000/12;
   if(now+1<nextDraw)return false;
   nextDraw=Math.max(now,nextDraw+interval);
   if(interval>0)nextDraw=Math.max(nextDraw,now+interval-2);
   return true;
  },
  record(ms){
   if(!active||low)return;
   slowPaint=ms>24?slowPaint+1:Math.max(0,slowPaint-1);
   if(slowPaint>=3){low=true;nextDraw=-Infinity;}
  }
 };
}
export function renderDimensions(cssWidth,cssHeight,dpr,low=false){
 const w=Math.max(1,cssWidth),h=Math.max(1,cssHeight);
 const ratio=Math.min(Math.max(1,dpr||1),low?1:1.5,Math.sqrt((low?850000:1600000)/(w*h)));
 return {width:Math.max(1,Math.floor(w*ratio)),height:Math.max(1,Math.floor(h*ratio))};
}
