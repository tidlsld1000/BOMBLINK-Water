import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, rm, open } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const home=process.env.BOMBLINK_DESKTOP_HOME||path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'.local','share'),'BOMBLINK','multiplayer');
const stateFile=path.join(home,'server.json'),lock=path.join(home,'manager.lock');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function readState(){try{return JSON.parse(await readFile(stateFile,'utf8'));}catch{return null;}}
async function probe(s,action='status'){
 if(!s||!Number.isInteger(s.port)||!s.token)return false;
 try{
  const res=await fetch('http://127.0.0.1:'+s.port+'/_desktop/'+action,{
   method:action==='stop'?'POST':'GET',headers:{authorization:'Bearer '+s.token},signal:AbortSignal.timeout(1000)
  });
  return res.ok;
 }catch{return false;}
}
async function log(message){
 await mkdir(home,{recursive:true});
 await writeFile(path.join(home,'launcher.log'),new Date().toISOString()+' '+message+'\n',{flag:'a'});
}
async function locked(fn){
 await mkdir(home,{recursive:true,mode:0o700});
 for(let i=0;i<60;i++){
  try{await mkdir(lock);try{return await fn();}finally{await rm(lock,{recursive:true,force:true});}}
  catch(e){if(e.code!=='EEXIST')throw e;await delay(100);}
 }
 throw Error('Launcher is busy. If no launcher is running, remove '+lock);
}
function openBrowser(port){
 const url='http://localhost:'+port+'/?online=1';
 if(process.platform==='win32'){
  const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{detached:true,stdio:'ignore',windowsHide:true});child.on('error',()=>{});child.unref();
 }
}
async function start(openPage){
 return locked(async()=>{
  let s=await readState();
  if(await probe(s)){if(openPage)openBrowser(s.port);console.log('Already running on '+s.port);return;}
  const port=Number(process.env.BOMBLINK_PORT||3000);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
  s={port,token:randomBytes(32).toString('hex'),enabled:true};
  const tmp=stateFile+'.tmp';await writeFile(tmp,JSON.stringify(s),{mode:0o600});await rename(tmp,stateFile);
  const out=await open(path.join(home,'server.log'),'a');
  try{
   const child=spawn(process.execPath,[path.join(root,'desktop','watchdog.mjs'),stateFile,String(port),path.join(root,'server','index.mjs')],{
    cwd:root,detached:true,windowsHide:true,stdio:['ignore',out.fd,out.fd],
    env:{...process.env,PORT:String(port),BOMBLINK_DESKTOP_TOKEN:s.token}
   });
   let spawnError=null;child.on('error',e=>{spawnError=e;});child.unref();
   for(let i=0;i<50;i++){
    if(spawnError)throw spawnError;
    if(await probe(s)){await log('Server started on '+port);if(openPage)openBrowser(port);console.log('Running on '+port);return;}
    await delay(100);
   }
   await rm(stateFile,{force:true});throw Error('Server did not start. Check server.log; port '+port+' may be in use.');
  }finally{await out.close();}
 });
}
async function stop(){
 return locked(async()=>{
  const s=await readState();
  if(!s){console.log('Not running');return;}
  // Disable supervision first so an intentional stop never restarts the server.
  const tmp=stateFile+'.tmp';await writeFile(tmp,JSON.stringify({...s,enabled:false}),{mode:0o600});await rename(tmp,stateFile);
  if(!await probe(s)){await rm(stateFile,{force:true});console.log('Not running');return;}
  if(!await probe(s,'stop'))throw Error('Stop request failed');
  for(let i=0;i<40;i++){if(!await probe(s)){await rm(stateFile,{force:true});await log('Server stopped');console.log('Stopped');return;}await delay(100);}
  throw Error('Server is still running');
 });
}
const action=process.argv[2]||'status';
try{
 if(action==='start')await start(process.argv.includes('--open'));
 else if(action==='stop')await stop();
 else if(action==='status'){const s=await readState();if(await probe(s))console.log('Running on '+s.port);else{console.log('Not running');process.exitCode=3;}}
 else throw Error('Use start, stop or status');
}catch(e){console.error(e.message);await log('ERROR '+e.message).catch(()=>{});process.exitCode=1;}
