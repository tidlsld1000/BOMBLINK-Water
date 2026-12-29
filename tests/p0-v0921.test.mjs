import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createServer} from '../server/index.mjs';
import {APP_VERSION} from '../public/version.mjs';
import {armConnectionDeadline,createRttTracker,CONNECT_TIMEOUT_MS,CONNECT_SLOW_MS} from '../public/connection-health.mjs';
import {lobbyUrl,probeReady,mountLauncher,HEALTH_URL} from '../launcher/launcher.mjs';

test('static launcher keeps room code, rejects arbitrary redirects and malformed codes',()=>{
 assert.equal(lobbyUrl('https://tidlsld1000.github.io/BOMBLINK-Water/?room=ab23cd&next=https://evil.test'),'https://bomblink-water.onrender.com/?online=1&room=AB23CD');
 assert.equal(lobbyUrl('https://tidlsld1000.github.io/BOMBLINK-Water/?room=bad&redirect=evil'),'https://bomblink-water.onrender.com/?online=1');
});
test('launcher has immediate non-JavaScript direct entry and no meta redirect',async()=>{
 const html=await readFile(new URL('../launcher/index.html',import.meta.url),'utf8');
 assert.match(html,/id="direct" href="https:\/\/bomblink-water\.onrender\.com\/\?online=1"/);
 assert.match(html,/role="status"/);
 assert.doesNotMatch(html,/http-equiv=["']refresh/i);
});
test('readiness probe handles failed/CORS startup, non-JSON interstitial and then readiness',async()=>{
 const calls=[],attempts=[];
 const responses=[()=>{throw Error('offline')},()=>({ok:true,json:async()=>{throw Error('HTML startup')}}),()=>({ok:true,json:async()=>({ok:true,version:'0.9.22'})})];
 const t=await probeReady({fetchFn:async(url,options)=>{calls.push({url,options});return responses.shift()();},wait:async()=>{},onAttempt:n=>attempts.push(n)});
 assert.deepEqual(t,{status:'ready',version:'0.9.22'});assert.deepEqual(attempts,[1,2,3]);
 assert.ok(calls.every(c=>c.url===HEALTH_URL&&c.options.cache==='no-store'&&c.options.credentials==='omit'&&c.options.mode==='cors'));
});
test('readiness probe stops on bounded failure and supports explicit cancellation',async()=>{
 let count=0;
 const t=await probeReady({attempts:3,wait:async()=>{},fetchFn:async()=>{count++;return {ok:false}}});
 assert.deepEqual(t,{status:'timeout'});assert.equal(count,3);
 const c=new AbortController();
 const q=await probeReady({signal:c.signal,fetchFn:async()=>{c.abort();throw Error('cancel')},wait:async()=>assert.fail('cancel must not wait')});
 assert.deepEqual(q,{status:'cancelled'});
});
test('readiness probe aborts hung fetch and does not loop forever',async()=>{
 let requests=0;
 const r=await probeReady({attempts:2,timeoutMs:5,wait:async()=>{},fetchFn:async(url,{signal})=>new Promise((_,reject)=>{requests++;signal.addEventListener('abort',()=>reject(Error('abort')),{once:true});})});
 assert.equal(r.status,'timeout');assert.equal(requests,2);
});
test('launcher UI preserves invite and allows retry after failure; redirects only after readiness',async()=>{
 const elements=Object.fromEntries(['direct','retry','status','detail','spinner'].map(id=>[id,{addEventListener(k,f){this[k]=f}}]));
 const calls=[],loc={href:'https://tidlsld1000.github.io/BOMBLINK-Water/?room=AB23CD',replace:u=>calls.push(u)};
 let n=0;
 mountLauncher({document:{getElementById:id=>elements[id]},location:loc,probe:async()=>++n===1?{status:'timeout'}:{status:'ready',version:'0.9.22'}});
 await new Promise(r=>setImmediate(r));
 assert.equal(elements.retry.disabled,false);assert.equal(calls.length,0);
 assert.equal(elements.direct.href,'https://bomblink-water.onrender.com/?online=1&room=AB23CD');
 await elements.retry.click();assert.deepEqual(calls,[elements.direct.href]);
});
test('connection deadline warns once, closes stalled socket exactly once, ignores stale/cancelled timers',()=>{
 const timers=new Map(),calls=[];let connecting=true;
 const options={isConnecting:()=>connecting,onSlow:()=>calls.push('slow'),onTimeout:()=>calls.push('timeout'),setTimer:(fn,ms)=>{timers.set(ms,fn);return ms;},clearTimer:id=>timers.delete(id)};
 const cancel=armConnectionDeadline(options),slow=timers.get(CONNECT_SLOW_MS),hard=timers.get(CONNECT_TIMEOUT_MS);
 slow();hard();hard();slow();assert.deepEqual(calls,['slow','timeout']);assert.equal(timers.size,0);cancel();
 const cancel2=armConnectionDeadline(options),late=timers.get(CONNECT_TIMEOUT_MS);connecting=false;late();cancel2();assert.deepEqual(calls,['slow','timeout']);
});
test('RTT tracker reports latest and real percentile; ignores duplicate, forged and old pongs',()=>{
 const r=createRttTracker({limit:5});
 for(const delay of [100,120,80,400,110]){const id=r.start(1000);assert.equal(r.accept(id,1000+delay).latest,delay);assert.equal(r.accept(id,1200),null);}
 const id=r.start(1000);assert.deepEqual(r.accept(id,1238),{latest:238,p50:120,p95:400,count:5});
 assert.equal(r.accept(99999,2000),null);const old=r.start(1000);r.reset();assert.equal(r.accept(old,1238),null);
 const one=r.start(1000);assert.deepEqual(r.accept(one,1080),{latest:80,p50:80,p95:80,count:1});
});
test('health readiness CORS restricted to GitHub Pages origin and no caching; version is current',async()=>{
 const app=createServer();try{
  app.server.listen(0,'127.0.0.1');await once(app.server,'listening');const url='http://127.0.0.1:'+app.server.address().port;
  const allow=await fetch(url+'/health',{headers:{Origin:'https://tidlsld1000.github.io'}});
  assert.equal(allow.status,200);assert.equal(allow.headers.get('access-control-allow-origin'),'https://tidlsld1000.github.io');
  assert.equal(allow.headers.get('vary'),'Origin');assert.equal(allow.headers.get('cache-control'),'no-store');
  assert.equal((await allow.json()).version,APP_VERSION);assert.equal(APP_VERSION,'0.9.22');
  const deny=await fetch(url+'/health',{headers:{Origin:'https://evil.test'}});assert.equal(deny.headers.get('access-control-allow-origin'),null);
  const plain=await fetch(url+'/health');assert.equal(plain.headers.get('access-control-allow-origin'),null);
  const root=await fetch(url+'/',{headers:{Origin:'https://tidlsld1000.github.io'}});assert.equal(root.headers.get('access-control-allow-origin'),null);
 }finally{app.close();}
});
