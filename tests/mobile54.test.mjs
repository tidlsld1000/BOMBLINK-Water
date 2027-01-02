import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderBudget,createCachedBackdrop,decorationFrameKey} from '../render-budget.mjs';

test('a high-refresh device lowers quality before the 20ms paint threshold',()=>{
 const budget=createRenderBudget();
 for(let i=0;i<12;i++){
  budget.begin(i*1000/120,true,true,true);
  budget.record(12);
 }
 assert.equal(budget.low,true);
});
test('healthy 60Hz rendering remains full quality under a 12ms paint workload',()=>{
 const budget=createRenderBudget();
 let paints=0;
 for(let i=0;i<240;i++)if(budget.begin(i*1000/60,true,true,true)){paints++;budget.record(12);}
 assert.equal(budget.low,false);assert.equal(paints,240);
});
function fakeCanvas(){
 const log=[];const c={width:1,height:1,getContext:()=>ctx};
 const ctx={canvas:c,setTransform(...arg){log.push(['transform',...arg])},clearRect(...arg){log.push(['clear',...arg])},drawImage(...arg){log.push(['draw',...arg])}};
 return {c,ctx,log};
}
test('low tier caches only decoration: 60 actors frames still drawn, 20 background repaints',()=>{
 const layer=fakeCanvas(),target=fakeCanvas(),base={width:844,height:390},cache=createCachedBackdrop(()=>layer.c);
 let paints=0;
 for(let i=0;i<60;i++){
  cache.paint(target.ctx,base,{key:'aqua:844x390',time:i/60,hz:20,width:844,height:390,refWidth:1672,refHeight:941},ctx=>{
   assert.equal(ctx,layer.ctx);paints++;
  });
 }
 assert.equal(paints,20);
 assert.equal(target.log.filter(x=>x[0]==='draw').length,60);
 assert.equal(layer.log.filter(x=>x[0]==='draw').length,20);
 assert.deepEqual(layer.log.find(x=>x[0]==='draw'),['draw',base,0,0,1672,941]);
});
test('decoration cache invalidates on resize, map change, rewind and explicit exit to finale',()=>{
 const layer=fakeCanvas(),target=fakeCanvas(),base={width:400,height:300},cache=createCachedBackdrop(()=>layer.c);
 const config={key:'space',time:2,hz:20,width:400,height:300,refWidth:1672,refHeight:941};
 let n=0;const draw=over=>cache.paint(target.ctx,base,{...config,...over},()=>n++);
 draw({});draw({time:2.01});assert.equal(n,1);
 draw({time:2.005});assert.equal(n,2);
 draw({time:2.005,width:300,height:400});assert.equal(n,3);
 draw({key:'aqua',time:2.005,width:300,height:400});assert.equal(n,4);
 cache.invalidate();draw({key:'aqua',time:2.005,width:300,height:400});assert.equal(n,5);
});
test('desert and realm cache keys distinguish same-tick supplier changes, reduced motion and match phase',()=>{
 const basic={map:'desert',state:'running',time:15.01,width:844,height:390,hz:12,low:true,reduced:false,monster:null};
 const key=decorationFrameKey(basic);
 assert.equal(key,decorationFrameKey({...basic,time:15.02}));
 for(const change of [{state:'ended'},{reduced:true},{monster:{start:15,kind:0,row:9,dropped:false}},{map:'sky'},{width:390}]){
  assert.notEqual(key,decorationFrameKey({...basic,...change}));
 }
 assert.notEqual(decorationFrameKey({...basic,monster:{start:15,kind:0,row:9,dropped:false}}),decorationFrameKey({...basic,monster:{start:15,kind:1,row:9,dropped:true}}));
});
