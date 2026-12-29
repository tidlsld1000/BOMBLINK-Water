import test from 'node:test';
import assert from 'node:assert/strict';
import { GUARDIANS, ZODIAC_SIGNS, assignCharacters, validCharacter } from '../public/characters.mjs';
import { ZodiacGame, MAX_HP } from '../public/zodiac-engine.mjs';
import { Rooms } from '../server/rooms.mjs';
const fake=()=>({readyState:1,bufferedAmount:0,messages:[],send(data){this.messages.push(JSON.parse(data));}});
test('twelve zodiac identities appear in traditional order, with equal gameplay attributes',()=>{
 assert.deepEqual(GUARDIANS.map(c=>c[0]),['쥐','소','호랑이','토끼','용','뱀','말','양','원숭이','닭','개','돼지']);
 assert.equal(ZODIAC_SIGNS.join(''),'자축인묘진사오미신유술해');
 for(let i=0;i<12;i++){
  const game=new ZodiacGame({teamSize:6,characterChoices:{0:i}});
  assert.equal(game.players[0].character,i);assert.equal(game.players[0].name,GUARDIANS[i][0]);
  assert.equal(game.players[0].hp,MAX_HP);assert.equal(game.players[0].team,0);
  assert.equal(new Set(game.players.map(p=>p.character)).size,12);
 }
 for(const v of [-1,12,1.1,'3',null])assert.equal(validCharacter(v),false);
});
test('local choice survives map, team size and match reset; no change mid-match',()=>{
 const game=new ZodiacGame();
 assert.equal(game.setCharacter(11),true);
 assert.equal(game.setMap('garden'),true);assert.equal(game.players[0].character,11);
 assert.equal(game.setTeamSize(6),true);assert.equal(game.players[0].character,11);
 game.start();assert.equal(game.setCharacter(5),false);
 game.reset();assert.equal(game.players[0].character,11);
 assert.equal(game.setCharacter(-1),false);
});
test('online participants cannot duplicate characters; AI uses remaining characters',()=>{
 const rooms=new Rooms(),hostSocket=fake(),guestSocket=fake();
 const room=rooms.create(hostSocket,{name:'Host',size:6,character:4});
 assert.throws(()=>rooms.join(guestSocket,{code:room.code,name:'Guest',character:4}),/이미 선택/);
 rooms.join(guestSocket,{code:room.code,name:'Guest',character:5});
 const [host,guest]=room.members;
 assert.equal(host.character,4);assert.equal(guest.character,5);
 rooms.ready(room,host,true);rooms.ready(room,guest,true);
 assert.throws(()=>rooms.chooseCharacter(room,guest,4),/이미 선택/);
 rooms.chooseCharacter(room,guest,11);assert.equal(guest.ready,false);assert.equal(host.ready,true);
 rooms.chooseCharacter(room,guest,5);rooms.ready(room,guest,true);
 rooms.start(room,host,true);
 assert.equal(room.game.players[0].character,4);assert.equal(room.game.players[6].character,5);
 assert.equal(room.bots.length,10);assert.equal(new Set(room.bots.map(id=>room.game.players[id].character)).size,10);
 assert.ok(room.bots.every(id=>![4,5].includes(room.game.players[id].character)));
 assert.throws(()=>rooms.chooseCharacter(room,guest,7));
 rooms.disconnect(room,guest);rooms.resume(fake(),{code:room.code,token:guest.token});
 assert.equal(guest.character,5);assert.equal(room.game.players[6].character,5);
 room.phase='ended';rooms.rematch(room,host,room.matchId);assert.equal(guest.character,5);assert.equal(guest.ready,false);
});
test('invalid create and join character input is rejected; default roster supports all sizes',()=>{
 const rooms=new Rooms();assert.throws(()=>rooms.create(fake(),{name:'a',character:'1'}));
 const room=rooms.create(fake(),{name:'a'});assert.throws(()=>rooms.join(fake(),{name:'b',code:room.code,character:-1}));
 assert.equal(room.members.length,1);
 for(let size=1;size<=6;size++){const ids=assignCharacters(size,{0:11});assert.equal(ids[0],11);assert.equal(new Set(ids).size,12);}
});
