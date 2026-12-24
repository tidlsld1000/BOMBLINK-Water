// Precompute the original artwork's deformation in an isolated raster worker.
import {clearSupplierFrame,danceFrame} from './supplier-dance.mjs?v=090';
self.onmessage=async({data:{urls,order}})=>{
 try{
  const sources=await Promise.all(urls.map(async url=>{
   const response=await fetch(url);if(!response.ok)throw Error('supplier asset');
   return createImageBitmap(await response.blob());
  }));
  const clear=sources.map(im=>clearSupplierFrame(im));
  for(let id=0;id<clear.length;id++){
   const bitmap=await createImageBitmap(clear[id]);
   self.postMessage({type:'clear',id,bitmap},[bitmap]);
  }
  // The first four equally spaced phases of every character arrive first.
  for(const index of order)for(let id=0;id<clear.length;id++){
   const bitmap=await createImageBitmap(danceFrame(clear[id],(index+.01)/14));
   self.postMessage({type:'frame',id,index,bitmap},[bitmap]);
  }
  sources.forEach(im=>im.close());
  self.postMessage({type:'done'});
 }catch{self.postMessage({type:'error'});}
};
