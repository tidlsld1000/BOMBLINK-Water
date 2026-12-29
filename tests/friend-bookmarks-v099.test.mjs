import test from 'node:test';
import assert from 'node:assert/strict';
import {listFriends,addFriend,removeFriend} from '../public/friend-bookmarks.mjs';
test('friend labels are stored locally, validated and removed',()=>{
 let value;const storage={getItem(){return value},setItem(k,v){value=v}};
 assert.deepEqual(addFriend(storage,' 친구 '),['친구']);
 assert.throws(()=>addFriend(storage,'친구'));assert.throws(()=>addFriend(storage,'  '));
 assert.deepEqual(listFriends(storage),['친구']);
 assert.deepEqual(removeFriend(storage,'친구'),[]);
});
