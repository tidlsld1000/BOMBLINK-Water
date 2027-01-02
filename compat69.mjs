// Avoid requiring recent Canvas and Array methods on older mobile browsers.
// All callers use nonnegative dimensions and one scalar corner radius.
export function roundedPath(ctx,x,y,w,h,r){
 if(typeof ctx.roundRect==='function'){ctx.roundRect(x,y,w,h,r);return;}
 const radius=Math.max(0,Math.min(r,w/2,h/2));
 ctx.moveTo(x+radius,y);
 ctx.lineTo(x+w-radius,y);ctx.arcTo(x+w,y,x+w,y+radius,radius);
 ctx.lineTo(x+w,y+h-radius);ctx.arcTo(x+w,y+h,x+w-radius,y+h,radius);
 ctx.lineTo(x+radius,y+h);ctx.arcTo(x,y+h,x,y+h-radius,radius);
 ctx.lineTo(x,y+radius);ctx.arcTo(x,y,x+radius,y,radius);
 ctx.closePath();
}
export function lastMatching(list,predicate){
 for(let i=(list?.length??0)-1;i>=0;i--)if(predicate(list[i],i,list))return list[i];
 return undefined;
}
