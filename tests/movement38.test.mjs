import test from 'node:test';
import assert from 'node:assert/strict';
import {movementBench} from '../movement-bench.mjs';
for(const [interval,loss,median,p95] of [[32,false,112,128],[96,false,136,184],[96,true,160,192]]){
 test('12 clients: confirmed movement starts at '+interval+'ms, loss='+loss,()=>{
  const s=movementBench(interval,loss);
  assert.equal(s.rounds,16);
  assert.equal(s.own.n,192);
  assert.equal(s.remote.n,2112);
  assert.ok(s.own.p95<=112);
  assert.ok(s.remote.median<=median&&s.remote.p95<=p95);
  assert.equal(s.wrong,0);
 });
}
