// Preserve every game coordinate while filling the landscape match canvas.
export function arenaFit(width,height,refWidth,refHeight,fill){
 if(fill)return {scaleX:width/refWidth,scaleY:height/refHeight,x:0,y:0};
 const scale=Math.min(width/refWidth,height/refHeight);
 return {scaleX:scale,scaleY:scale,x:(width-refWidth*scale)/2,y:(height-refHeight*scale)/2};
}
