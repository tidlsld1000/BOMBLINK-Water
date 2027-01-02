import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createQaMetrics} from '../qa-metrics.mjs';
import {inventory,stageRelease,restoreBackup} from '../release-stage.mjs';
const baseSample={map:'glacier',mode:'solo',state:'running',elapsed:0,duration:116,drawn:true,paintMs:4,low:false};
test('QA metrics distinguish painted FPS from refreshes and exclude pauses/hidden time',()=>{
 const q=createQaMetrics();
 for(let i=0;i<=60;i++)q.sample({...baseSample,now:i*1000/60,elapsed:i/60,drawn:i%2===0,low:i%2===0});
 q.sample({...baseSample,state:'paused',now:1000,elapsed:1});q.suspend();
 q.sample({...baseSample,now:8000,elapsed:1});
 for(let i=1;i<=60;i++)q.sample({...baseSample,now:8000+i*1000/60,elapsed:1+i/60});
 q.sample({...baseSample,state:'ended',now:9001,elapsed:2});
 q.sample({...baseSample,state:'ended',now:9017,elapsed:2});
 const r=q.report().rounds;assert.equal(r.length,1);assert.equal(r[0].visibleSeconds,2);assert.equal(r[0].paintedFps,45);assert.equal(r[0].frameP95Ms,17);assert.equal(r[0].paintP95Ms,4);assert.equal(r[0].lowQualityPct,33.3);
 assert.equal(q.report().current,null);
});
test('QA reports are bounded, record aborted matches, and export no room/private input',()=>{
 const q=createQaMetrics();
 for(let i=0;i<30;i++){
  q.sample({...baseSample,now:0,room:'secret',name:'person',token:'xxx'});
  q.sample({...baseSample,now:33,elapsed:.03});
  q.sample({...baseSample,state:i===29?'ready':'ended',now:50,elapsed:.05});
 }
 const r=q.report();assert.equal(r.rounds.length,18);assert.equal(r.rounds.at(-1).status,'aborted');assert.ok(!JSON.stringify(r).includes('secret'));assert.ok(!JSON.stringify(r).includes('person'));assert.ok(!JSON.stringify(r).includes('xxx'));
});
test('staging and rollback preserve original bytes, exclude secrets, reject overwrite and tampered backup',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bw-stage58-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const base=path.join(root,'base'),patch=path.join(root,'patch'),workspace=path.join(root,'stage'),restore=path.join(root,'restored');
 fs.mkdirSync(base);fs.mkdirSync(patch);
 fs.writeFileSync(path.join(base,'index.html'),'old');fs.writeFileSync(path.join(base,'version.mjs'),'old-version');
 fs.writeFileSync(path.join(base,'original.webp'),Buffer.from([1,2,3]));fs.writeFileSync(path.join(base,'.env'),'secret');
 fs.mkdirSync(path.join(base,'.git'));fs.writeFileSync(path.join(base,'.git','config'),'metadata');
 fs.writeFileSync(path.join(patch,'index.html'),'new');fs.writeFileSync(path.join(patch,'extra.mjs'),'new-module');
 const hash=name=>createHash('sha256').update(fs.readFileSync(path.join(patch,name))).digest('hex');
 fs.writeFileSync(path.join(patch,'release-manifest.json'),JSON.stringify({version:'test',patchSha256:{'index.html':hash('index.html'),'extra.mjs':hash('extra.mjs')}}));
 const original=inventory(base),r=stageRelease(base,workspace,patch,{preflight:false});
 assert.deepEqual(inventory(base),original);assert.deepEqual(inventory(path.join(workspace,'backup')),original);
 assert.equal(fs.readFileSync(path.join(workspace,'candidate','index.html'),'utf8'),'new');assert.equal(fs.readFileSync(path.join(base,'index.html'),'utf8'),'old');
 assert.ok(!fs.existsSync(path.join(workspace,'candidate','.env')));assert.ok(!fs.existsSync(path.join(workspace,'candidate','.git')));
 assert.equal(r.preflight,'not-run');assert.equal(restoreBackup(workspace,restore),3);assert.deepEqual(inventory(restore),original);
 assert.throws(()=>stageRelease(base,workspace,patch,{preflight:false}),/exists/);assert.throws(()=>restoreBackup(workspace,restore),/exists/);
 fs.writeFileSync(path.join(workspace,'backup','index.html'),'tamper');assert.throws(()=>restoreBackup(workspace,path.join(root,'bad-restore')),/no longer matches/);
 assert.ok(!fs.existsSync(path.join(root,'bad-restore')));
 fs.writeFileSync(path.join(patch,'extra.mjs'),'tamper');assert.throws(()=>stageRelease(base,path.join(root,'bad-stage'),patch,{preflight:false}),/SHA-256 mismatch/);
 assert.ok(!fs.existsSync(path.join(root,'bad-stage')));
});
