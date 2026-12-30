import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {drawGauge,drawLanding,meter} from '../charge-hud.mjs';
import {chargePower} from '../zodiac-engine.mjs';
function brush(){
 const calls=[];
 const c=new Proxy({},{get:(o,k)=>(...args)=>calls.push([k,...args])});
 return {c,calls};
}
test('meter follows engine cycle, yellow when displayed as 100%',()=>{
 assert.deepEqual([0,.5,1.15,1.7,2.3].map(s=>meter(chargePower(s)).percent),[0,43,100,52,0]);
 assert.notEqual(meter(1).color,meter(.99).color);
});
test('gauge stays in horizontal bounds and restores both canvas paths',()=>{
 for(const width of [1152,1672])for(const x of [0,width/2,width]){
  const {c,calls}=brush();drawGauge(c,x,120,1,width);
  const [,left,,w]=calls[1];assert.ok(left>=0&&left+w<=width);
  assert.equal(calls.at(-2)[1],'100%');assert.equal(calls.at(-1)[0],'restore');
 }
});
test('ring center and triangle tip coincide with projected tile',()=>{
 const {c,calls}=brush();drawLanding(c,318.25,734);
 assert.deepEqual(calls[2].slice(1,3),[318.25,734]);
 assert.deepEqual(calls.filter(a=>a[0]==='lineTo').at(-1).slice(1),[318.25,734]);
});
test('network panel follows changing header and keeps exit interactive',()=>{
 const src=readFileSync(new URL('../multiplayer.mjs',import.meta.url),'utf8');
 const strip={style:{},append(){}},exit={style:{}},badge={style:{}};
 let bottom=28,onResize;
 const document={createElement:()=>strip,body:{append(){}},querySelector:()=>({getBoundingClientRect:()=>({bottom})})};
 vm.runInNewContext(src.slice(src.indexOf('const strip=document'),src.indexOf('const $=id=>panel')),{document,exit,badge,window:{addEventListener:(k,f)=>onResize=f}});
 for(bottom of [28,32.5,46,24]){onResize();assert.ok(parseInt(strip.style.top)>=bottom+4);}
 assert.match(exit.style.cssText,/pointer-events:auto/);
});
