import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from '../server/index.mjs';
import {WebSocket} from '../vendor/ws/wrapper.mjs';
test('spectator joins running room, receives state, cannot control player and does not occupy a team slot',async()=>{
 const app=createServer();await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+app.server.address().port,clients=[];
 const wait=async(f)=>{const start=Date.now();while(!f()){if(Date.now()-start>5000)throw Error('timeout');await new Promise(r=>setTimeout(r,10));}};
 async function connect(){
  const ws=new WebSocket(origin.replace('http','ws')+'/socket',{origin}),events=[];clients.push(ws);
  ws.on('message',data=>events.push(JSON.parse(data)));await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j);});return {ws,events,send:x=>ws.send(JSON.stringify(x))};
 }
 try{
  const h=await connect();h.send({type:'create',name:'host',size:1});
  await wait(()=>h.events.some(x=>x.type==='welcome'));const code=h.events.find(x=>x.type==='welcome').code;
  h.send({type:'fillBots',value:true});h.send({type:'ready',value:true});h.send({type:'start'});
  await wait(()=>h.events.some(x=>x.type==='state'));
  const o=await connect();o.send({type:'spectate',code,name:'viewer'});
  await wait(()=>o.events.some(x=>x.type==='state'));
  assert.equal(o.events.find(x=>x.type==='welcome').role,'spectator');
  assert.equal(o.events.find(x=>x.type==='lobby').members.length,1);
  o.send({type:'ability'});o.send({type:'input',dir:1});
  await wait(()=>o.events.filter(x=>x.type==='error').length>=2);
  assert.match(o.events.find(x=>x.type==='error').message,/관전자/);
  o.send({type:'leave'});await wait(()=>o.events.some(x=>x.type==='left'));
  assert.equal(app.rooms.rooms.get(code).members.length,1);
 }finally{for(const ws of clients)ws.terminate();await new Promise(r=>app.server.close(r));}
});
