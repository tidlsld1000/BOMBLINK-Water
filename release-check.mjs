// Read-only preflight. Does not publish, modify Git, connect to Supabase, or read secrets.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(here,'release-manifest.json'),'utf8'));
const digest=b=>createHash('sha256').update(b).digest('hex');
const read=(p)=>fs.readFileSync(p,'utf8');
const imports=s=>[...s.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)['"]([^'"]+\.mjs)(?:\?[^'"]*)?['"]/g)].map(m=>m[1]);
const exists=p=>{try{return fs.statSync(p).isFile()&&fs.statSync(p).size>0}catch{return false}};
const mode=process.argv[2]==='--patch'?'patch':process.argv[2]==='--local'?'local':'deploy';
const root=path.resolve(mode==='deploy'?(process.argv[2]??'.'):(process.argv[3]??here));
const errors=[],warnings=[];
const fail=(m)=>errors.push(m);
if(mode==='local'){
 try{
  const html=read(root),match=html.match(/<script type="importmap">(.*?)<\/script>/s);
  if(!match)throw Error('missing import map');
  const modules=JSON.parse(match[1]).imports;
  for(const name of manifest.localModules){
   const url=modules[name];if(!url?.startsWith('data:')||!url.includes(';base64,')){fail('Missing module: '+name);continue;}
   const source=Buffer.from(url.split(',')[1],'base64').toString('utf8');
   for(const ref of imports(source))if(ref.startsWith('bw/')&&!modules[ref])fail(name+' -> missing '+ref);
  }
  const version=Buffer.from(modules['bw/version.mjs'].split(',')[1],'base64').toString();
  if(!version.includes("'"+manifest.version+"'"))fail('Local HTML version mismatch');
  const i=html.indexOf('const assets='),j=html.indexOf(';globalThis.__bomblinkAsset',i);
  if(i<0||j<0)throw Error('missing embedded assets');
  const assets=JSON.parse(html.slice(i+13,j));
  for(const name of manifest.images)if(!assets[name]?.startsWith('data:image/')||Buffer.from(assets[name].split(',')[1]??'','base64').length<10)fail('Missing image: '+name);
  const bus=Buffer.from(modules['bw/cloud-bus.mjs'].split(',')[1],'base64').toString();
  if(!bus.includes('BroadcastChannel'))fail('Unexpected local transport');
  console.log('Local modules:',Object.keys(modules).length,'embedded images:',Object.keys(assets).length);
 }catch(e){fail(e.message)}
}else{
 for(const [name,hash] of Object.entries(manifest.patchSha256)){
  const file=path.join(root,name);
  if(!exists(file))fail('Missing patch file: '+name);
  else if(digest(fs.readFileSync(file))!==hash)fail('Patch file hash mismatch: '+name);
 }
 if(mode==='deploy'){
  for(const name of manifest.images.concat(manifest.baselineImages??[],['zodiac.css']))if(!exists(path.join(root,name)))fail('Missing baseline asset: '+name);
  const checked=new Set();
  function visit(p){
   if(checked.has(p))return;checked.add(p);
   if(!exists(p)){fail('Missing module: '+path.relative(root,p));return}
   for(const ref of imports(read(p)))if(ref.startsWith('./'))visit(path.resolve(path.dirname(p),ref));
  }
  for(const page of ['index.html','water.html','cloud-check.html']){
   const p=path.join(root,page);if(!exists(p))continue;
   const html=read(p);
   for(const m of html.matchAll(/(?:href|src)=['"]([^'"]+\.mjs)(?:\?[^'"]*)?['"]/g))visit(path.resolve(root,m[1]));
   for(const ref of imports(html))if(ref.startsWith('./'))visit(path.resolve(root,ref));
  }
  const bus=path.join(root,'cloud-bus.mjs');
  if(!exists(bus))fail('Missing baseline online transport: cloud-bus.mjs');
  else if(/bomblink-local-14|Same browser profile only/.test(read(bus)))fail('Local-only tab transport is not a production Supabase transport');
  for(const name of manifest.optionalAudio)if(!exists(path.join(root,name)))warnings.push('Optional background music missing: '+name);
  console.log('Static modules inspected:',checked.size);
 }
 console.log('Patch SHA-256 entries:',Object.keys(manifest.patchSha256).length);
}
console.log('BOMBLINK Water',manifest.version,'mode:',mode);
for(const msg of warnings)console.log('WARN:',msg);
for(const msg of errors)console.error('FAIL:',msg);
console.log(errors.length?'NOT READY: '+errors.length+' check(s) failed':'PASS: file checks only; real device/network test still required');
process.exitCode=errors.length?1:0;
