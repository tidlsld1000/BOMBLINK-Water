import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameAudio} from '../public/game-audio.mjs';
test('music plays once per match and resumes without restarting',async()=>{
 const previous={Audio:globalThis.Audio,document:globalThis.document,localStorage:globalThis.localStorage};
 let audio;
 class FakeAudio{
  constructor(){audio=this;this.paused=true;this.ended=false;this.currentTime=0;this.plays=0;}
  play(){this.plays++;this.paused=false;return Promise.resolve();}
  pause(){this.paused=true;}
 }
 globalThis.Audio=FakeAudio;globalThis.document={hidden:false,addEventListener(){}};
 globalThis.localStorage={getItem(){return null;},setItem(){}};
 try{
  const music=createGameAudio();assert.equal(audio.loop,false);
  music.sync('ready',0);music.sync('running',0);await new Promise(resolve=>setImmediate(resolve));
  audio.currentTime=30;music.sync('paused',30);assert.equal(audio.paused,true);
  music.sync('running',30);await new Promise(resolve=>setImmediate(resolve));assert.equal(audio.currentTime,30);
  audio.ended=true;audio.paused=true;const plays=audio.plays;
  music.sync('running',115.99);assert.equal(audio.plays,plays);
  music.sync('ended',116);audio.ended=false;
  music.sync('running',0);assert.equal(audio.currentTime,0);assert.equal(audio.plays,plays+1);
 }finally{Object.assign(globalThis,previous);}
});
