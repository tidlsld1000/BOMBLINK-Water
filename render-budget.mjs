// Preserve the presentation cadence: reduce decorative cost and resolution
// before sacrificing actor frame updates. Restore quality after stable frames.
export function createRenderBudget(){
 let low=false,active=false,slowFrame=0,slowPaint=0,lastRaf=null,nextDraw=-Infinity,stable=0;
 function degrade(){low=true;stable=0;nextDraw=-Infinity;}
 return {
  get low(){return low;},
  begin(now,playing,visible=true){
   const gap=lastRaf===null?0:now-lastRaf;lastRaf=now;
   if(playing!==active){active=playing;slowFrame=0;slowPaint=0;stable=0;low=false;nextDraw=-Infinity;}
   if(!visible){nextDraw=-Infinity;slowFrame=0;slowPaint=0;stable=0;lastRaf=null;return false;}
   if(playing&&gap>0){
    if(!low){slowFrame=gap>28?slowFrame+1:Math.max(0,slowFrame-1);if(slowFrame>=5)degrade();}
    else if(gap>24)stable=0;
   }
   const interval=playing?0:1000/12;
   if(now+1<nextDraw)return false;
   nextDraw=now+Math.max(0,interval-2);return true;
  },
  record(ms){
   if(!active)return;
   if(low){
    stable=ms<11?stable+1:0;
    if(stable>=180){low=false;stable=0;slowPaint=0;slowFrame=0;}
   }else{
    slowPaint=ms>20?slowPaint+1:Math.max(0,slowPaint-1);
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
