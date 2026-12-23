import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
const run=promisify(execFile);
const manager=fileURLToPath(new URL('../desktop/manager.mjs',import.meta.url));
const watchdog=fileURLToPath(new URL('../desktop/watchdog.mjs',import.meta.url));
test('desktop manager starts once, protects control and stops',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'bomblink-test-'));
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));
 const port=listener.address().port;await new Promise(r=>listener.close(r));
 const env={...process.env,BOMBLINK_DESKTOP_HOME:dir,BOMBLINK_PORT:String(port)};
 const call=action=>run(process.execPath,[manager,action],{env,timeout:15000});
 try{
  await call('start');assert.match((await call('status')).stdout,/Running/);
  assert.match((await call('start')).stdout,/Already running/);
  assert.equal((await fetch('http://127.0.0.1:'+port+'/_desktop/status')).status,403);
  await call('stop');await assert.rejects(call('status'),e=>e.code===3);
 }finally{await call('stop').catch(()=>{});await rm(dir,{recursive:true,force:true});}
});
test('watchdog restarts an exited process and stops when disabled',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'bomblink-watch-'));
 const state=path.join(dir,'state.json'),counter=path.join(dir,'count'),entry=path.join(dir,'fake.mjs');
 await writeFile(state,JSON.stringify({token:'test',enabled:true}));
 await writeFile(entry,`import {readFile,writeFile} from 'node:fs/promises';
 const c=process.env.TEST_COUNTER,s=process.env.TEST_STATE;
 let n=0;try{n=Number(await readFile(c,'utf8'));}catch{}
 await writeFile(c,String(++n));if(n>=2)await writeFile(s,JSON.stringify({token:'test',enabled:false}));`);
 try{
  const child=spawn(process.execPath,[watchdog,state,'3000',entry],{env:{...process.env,BOMBLINK_DESKTOP_TOKEN:'test',TEST_COUNTER:counter,TEST_STATE:state},stdio:'ignore'});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(Error('watchdog timeout'));},10000);child.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(Error('watchdog failed'));});child.once('error',reject);});
  assert.equal(await readFile(counter,'utf8'),'2');
 }finally{await rm(dir,{recursive:true,force:true});}
});
