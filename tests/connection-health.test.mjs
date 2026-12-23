import test from 'node:test';
import assert from 'node:assert/strict';
import { retryDelay,isStale,PONG_TIMEOUT_MS } from '../public/connection-health.mjs';
test('reconnect delay increases and remains bounded',()=>{
 assert.equal(retryDelay(0,()=>0),800);
 assert.equal(retryDelay(2,()=>1),4000);
 assert.equal(retryDelay(100,()=>1),15000);
});
test('heartbeat detects stale connections after timeout',()=>{
 assert.equal(isStale(100,100+PONG_TIMEOUT_MS),false);
 assert.equal(isStale(100,101+PONG_TIMEOUT_MS),true);
});
