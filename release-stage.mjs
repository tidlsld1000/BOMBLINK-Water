// Create a separate, verified backup and candidate. Never writes to the base,
// pushes Git, contacts Supabase, or replaces an existing restoration target.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url));
const excluded=name=>['.git','node_modules','.DS_Store'].includes(name)||/^\.env(?:\.|$)/.test(name);
const inside=(child,parent)=>{const rel=path.relative(parent,child);return rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel));};
function sha(file){const h=createHash('sha256'),fd=fs.openSync(file,'r'),buf=Buffer.alloc(1024*1024);try{let n;while((n=fs.readSync(fd,buf,0,buf.length,null)))h.update(buf.subarray(0,n));}finally{fs.closeSync(fd);}return h.digest('hex');}
export function inventory(root){
 const entries={};
 function scan(dir,rel=''){
  for(const d of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   if(excluded(d.name))continue;
   const name=rel?rel+'/'+d.name:d.name,p=path.join(dir,d.name);
   if(d.isSymbolicLink())throw Error('Symbolic link rejected: '+name);
   if(d.isDirectory())scan(p,name);else if(d.isFile())entries[name]=sha(p);else throw Error('Unsupported entry: '+name);
  }
 }
 scan(root);return entries;
}
function equal(a,b){const x=Object.keys(a).sort(),y=Object.keys(b).sort();return x.length===y.length&&x.every((v,i)=>v===y[i]&&a[v]===b[v]);}
function checkedPath(root,rel){const p=path.resolve(root,rel);if(!inside(p,root)||p===root)throw Error('Invalid relative path: '+rel);return p;}
function copyEntries(from,to,entries){
 for(const name of Object.keys(entries)){
  const src=checkedPath(from,name),dest=checkedPath(to,name);
  fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);
 }
}
function newDirectory(p){if(fs.existsSync(p))throw Error('Destination already exists: '+p);const parent=fs.realpathSync(path.dirname(p));return path.join(parent,path.basename(p));}
export function stageRelease(base,workspace,patch=here,{preflight=true}={}){
 base=fs.realpathSync(base);patch=fs.realpathSync(patch);
 workspace=newDirectory(path.resolve(workspace));
 if(inside(workspace,base)||inside(workspace,patch))throw Error('Workspace must be outside base and patch folders');
 if(inside(patch,base))throw Error('Extract the patch outside the base folder first');
 const raw=JSON.parse(fs.readFileSync(path.join(patch,'release-manifest.json'),'utf8'));
 const patchFiles=raw.patchSha256;
 for(const [name,digest] of Object.entries(patchFiles)){
  const p=checkedPath(patch,name);
  if(!fs.lstatSync(p).isFile()||sha(p)!==digest)throw Error('Patch SHA-256 mismatch: '+name);
 }
 const original=inventory(base);
 if(!original['index.html']||!original['version.mjs'])throw Error('Base must be a complete static game directory');
 fs.mkdirSync(workspace);const backup=path.join(workspace,'backup'),candidate=path.join(workspace,'candidate');
 fs.mkdirSync(backup);fs.mkdirSync(candidate);
 copyEntries(base,backup,original);
 if(!equal(original,inventory(backup)))throw Error('Backup verification failed');
 copyEntries(backup,candidate,original);
 copyEntries(patch,candidate,patchFiles);
 fs.copyFileSync(path.join(patch,'release-manifest.json'),path.join(candidate,'release-manifest.json'));
 if(!equal(original,inventory(base)))throw Error('Base changed during staging; stop and investigate');
 const final=inventory(candidate),expected={...original,...patchFiles,'release-manifest.json':sha(path.join(patch,'release-manifest.json'))};
 if(!equal(final,expected))throw Error('Candidate verification failed');
 const report={version:raw.version,base,original,candidate:final,preflight:'not-run'};
 if(preflight){
  const result=spawnSync(process.execPath,[path.join(candidate,'release-check.mjs'),candidate],{encoding:'utf8'});
  report.preflight=result.status===0?'passed':'failed';
  fs.writeFileSync(path.join(workspace,'preflight.txt'),(result.stdout??'')+(result.stderr??''));
 }
 fs.writeFileSync(path.join(workspace,'stage-manifest.json'),JSON.stringify(report,null,2)+'\n');
 return report;
}
export function restoreBackup(workspace,target){
 workspace=fs.realpathSync(workspace);target=newDirectory(path.resolve(target));
 const report=JSON.parse(fs.readFileSync(path.join(workspace,'stage-manifest.json'),'utf8'));
 const backup=path.join(workspace,'backup');
 if(inside(target,workspace)||inside(target,report.base))throw Error('Restore to a new directory outside workspace and original base');
 if(!equal(report.original,inventory(backup)))throw Error('Backup no longer matches its manifest');
 fs.mkdirSync(target);copyEntries(backup,target,report.original);
 if(!equal(report.original,inventory(target)))throw Error('Restoration verification failed');
 return Object.keys(report.original).length;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const [action,a,b]=process.argv.slice(2);
  if(!a||!b||!['stage','restore'].includes(action))throw Error('Usage: node release-stage.mjs stage <base-folder> <new-workspace> | restore <workspace> <new-directory>');
  if(action==='stage'){const r=stageRelease(a,b);console.log('Backup files:',Object.keys(r.original).length,'Candidate files:',Object.keys(r.candidate).length,'Preflight:',r.preflight);if(r.preflight!=='passed')process.exitCode=1;}
  else console.log('Restored and verified files:',restoreBackup(a,b));
 }catch(e){console.error('STOP:',e.message);process.exitCode=1;}
}
