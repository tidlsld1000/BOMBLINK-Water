import { spawnSync } from 'node:child_process';
import { mkdtemp, cp } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const remote='https://github.com/tidlsld1000/BOMBLINK-Water.git';
function git(args,cwd,quiet=false){
 const r=spawnSync('git',args,{cwd,stdio:quiet?'pipe':'inherit',encoding:'utf8',windowsHide:false});
 if(r.error||r.status!==0){if(quiet)return '';throw Error('Git failed: '+args[0]);}
 return (r.stdout||'').trim();
}
try{
 console.log('Uploading BOMBLINK V0.6.4 to '+remote+' main');
 const test=spawnSync(process.execPath,['--test','tests/multiplayer.test.mjs','tests/desktop.test.mjs','tests/connection-health.test.mjs','tests/characters.test.mjs','tests/castle-cannons.test.mjs'],{cwd:root,stdio:'inherit'});
 if(test.status!==0)throw Error('Tests failed. Upload cancelled.');
 const work=await mkdtemp(path.join(os.tmpdir(),'bomblink-github-'));
 const repo=path.join(work,'repo');
 git(['clone','--branch','main',remote,repo],root);
 await cp(root,repo,{recursive:true,force:true,filter:src=>{
  const rel=path.relative(root,src);
  return !rel.split(path.sep).some(p=>['.git','node_modules','.env','.codex'].includes(p))&&!rel.endsWith('.zip');
 }});
 const input=createInterface({input:process.stdin,output:process.stdout});
 try{
  for(const key of ['user.name','user.email']){
   if(!git(['config','--get',key],repo,true)){
    const value=(await input.question('Git '+key+' (required): ')).trim();
    if(!value)throw Error('Git identity is required');
    git(['config','--local',key,value],repo);
   }
  }
 }finally{input.close();}
 git(['add','--all'],repo);
 const diff=spawnSync('git',['diff','--cached','--quiet'],{cwd:repo});
 if(diff.status===0)console.log('No changes to upload.');
 else if(diff.status===1){
  git(['commit','-m','V0.6.4 Add unique zodiac selection and castle water cannons'],repo);
  git(['push','origin','HEAD:main'],repo);
  console.log('GitHub update completed.');
 }else throw Error('Could not inspect changes.');
 console.log('Working copy: '+repo);
}catch(e){console.error(e.message);process.exitCode=1;}

