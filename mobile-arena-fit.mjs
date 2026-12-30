// Preserve every game coordinate while filling the landscape match canvas.
export function arenaFit(width,height,refWidth,refHeight,fill){
 if(fill)return {scaleX:width/refWidth,scaleY:height/refHeight,x:0,y:0};
 const scale=Math.min(width/refWidth,height/refHeight);
 return {scaleX:scale,scaleY:scale,x:(width-refWidth*scale)/2,y:(height-refHeight*scale)/2};
}

// Use the painted area, including on maps with a thin border in the atlas.
// Wide phones can lose a little sky and foreground, never a playable row.
export function soloArenaFit(width,height,art){
 const trim=Math.max(0,Math.min(art.h*.10,art.h-art.w*height/width));
 const scaleX=width/art.w,scaleY=height/(art.h-trim);
 return {scaleX,scaleY,x:-art.x*scaleX,y:-(art.y+trim*.70)*scaleY};
}
