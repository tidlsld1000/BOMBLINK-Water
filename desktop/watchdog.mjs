import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const [stateFile,port,entry]=process.argv.slice(2);
const token=process.env.BOMBLINK_DESKTOP_TOKEN;
if(!token)throw Error('Missing desktop token');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function enabled(){
 try{const s=JSON.parse(await readFile(stateFile,'utf8'));return s.token===token&&s.enabled===true;}catch{return false;}
}
let backoff=500;
while(await enabled()){
 const started=Date.now();
 await new Promise(resolve=>{
  const child=spawn(process.execPath,[entry],{
   cwd:path.dirname(path.dirname(entry)),windowsHide:true,stdio:'inherit',
   env:{...process.env,PORT:port,BOMBLINK_DESKTOP_TOKEN:token}
  });
  child.once('error',e=>{console.error('Server launch failed:',e.message);resolve();});
  child.once('exit',(code,signal)=>{console.log('Server exited:',code,signal);resolve();});
 });
 if(!await enabled())break;
 if(Date.now()-started>30000)backoff=500;
 await delay(backoff);backoff=Math.min(30000,backoff*2);
}
